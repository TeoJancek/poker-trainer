/**
 * Runs the coach analysis in a Web Worker, with results cached per scenario.
 * Without workers (old browser, tests) or when the worker breaks, the same code runs on the main thread:
 * it takes a few milliseconds, so nothing is lost but a frame.
 */
import { analyze } from './analyze';
import { isScenarioId } from './scenario';
import type { ScenarioAnalysis } from './types';
import type { WorkerRequest, WorkerResponse } from './worker';

const CACHE_SIZE = 200;
/** No answer after this long means the worker is stuck. */
const TIMEOUT_MS = 5000;
/** After this many failures in a row, stop starting workers. */
const MAX_FAILURES = 3;

/** Least recently used first. */
const cache = new Map<string, ScenarioAnalysis>();

interface Pending {
  promise: Promise<ScenarioAnalysis>;
  resolve: (analysis: ScenarioAnalysis) => void;
  reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}
const pending = new Map<string, Pending>();

let worker: Worker | null = null;
let failures = 0;

/** The analysis if it's already cached (so a revisited question renders without a loading state). */
export function cachedAnalysis(scenarioId: string): ScenarioAnalysis | undefined {
  const hit = cache.get(scenarioId);
  if (hit) {
    cache.delete(scenarioId);
    cache.set(scenarioId, hit);
  }
  return hit;
}

/** The coach's analysis of a scenario. Rejects only for an invalid id. */
export function analyzeScenario(scenarioId: string): Promise<ScenarioAnalysis> {
  const hit = cachedAnalysis(scenarioId);
  if (hit) return Promise.resolve(hit);
  const running = pending.get(scenarioId);
  if (running) return running.promise;
  if (!isScenarioId(scenarioId)) return Promise.reject(new Error(`Invalid scenario: ${scenarioId}`));

  let resolve!: Pending['resolve'];
  let reject!: Pending['reject'];
  const promise = new Promise<ScenarioAnalysis>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  const entry: Pending = { promise, resolve, reject };
  pending.set(scenarioId, entry);

  const active = getWorker();
  if (!active) runHere(scenarioId);
  else {
    entry.timer = setTimeout(() => workerFailed(active), TIMEOUT_MS);
    try {
      active.postMessage({ scenarioId } satisfies WorkerRequest);
    } catch {
      workerFailed(active);
    }
  }
  return promise;
}

function finish(scenarioId: string, analysis: ScenarioAnalysis): void {
  cache.delete(scenarioId);
  cache.set(scenarioId, analysis);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  const entry = pending.get(scenarioId);
  if (!entry) return;
  clearTimeout(entry.timer);
  pending.delete(scenarioId);
  entry.resolve(analysis);
}

function runHere(scenarioId: string): void {
  setTimeout(() => {
    const entry = pending.get(scenarioId);
    if (!entry) return;
    try {
      finish(scenarioId, analyze(scenarioId));
    } catch (error) {
      clearTimeout(entry.timer);
      pending.delete(scenarioId);
      entry.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined' || failures >= MAX_FAILURES) return null;
  try {
    const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    created.onmessage = (event: MessageEvent<WorkerResponse>) => {
      failures = 0;
      const response = event.data;
      // An error inside the analysis: try once more here, which also gives the caller the real error.
      if ('error' in response) runHere(response.scenarioId);
      else finish(response.scenarioId, response.analysis);
    };
    created.onerror = (event) => {
      event.preventDefault?.();
      workerFailed(created);
    };
    created.onmessageerror = () => workerFailed(created);
    worker = created;
  } catch {
    failures++;
  }
  return worker;
}

/** Drop a broken worker and finish its questions here. The next question starts a fresh one. */
function workerFailed(broken: Worker): void {
  if (worker !== broken) return;
  worker = null;
  failures++;
  broken.terminate();
  for (const [scenarioId, entry] of pending) {
    clearTimeout(entry.timer);
    runHere(scenarioId);
  }
}
