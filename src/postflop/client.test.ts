import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from './analyze';
import type { WorkerRequest, WorkerResponse } from './worker';

const ID = 'pf1:river:BTNvBB:caller:9s8s:Qs9d4h2cKd:x-b33-c/x-x/x-b33';
const OTHER = 'pf1:river:BTNvBB:pfr:QsJs:Ts9h4c2dKc:x-b33-c/x-b75-c/x';

/** Stands in for the browser's Worker; each test decides what it does with a message. */
class FakeWorker {
  static made: FakeWorker[] = [];
  static onPost: (worker: FakeWorker, request: WorkerRequest) => void = () => {};
  onmessage: ((event: { data: WorkerResponse }) => void) | null = null;
  onerror: ((event: object) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  posted: string[] = [];
  terminated = false;
  constructor() {
    FakeWorker.made.push(this);
  }
  postMessage(request: WorkerRequest) {
    this.posted.push(request.scenarioId);
    FakeWorker.onPost(this, request);
  }
  terminate() {
    this.terminated = true;
  }
}
const answer = (worker: FakeWorker, { scenarioId }: WorkerRequest) => void setTimeout(() => worker.onmessage?.({ data: { scenarioId, analysis: analyze(scenarioId) } }));
const crash = (worker: FakeWorker) => void setTimeout(() => worker.onerror?.({}));

const load = () => import('./client');

beforeEach(() => {
  vi.resetModules();
  FakeWorker.made = [];
  FakeWorker.onPost = answer;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('analyzeScenario', () => {
  it('works without workers, and caches', async () => {
    vi.stubGlobal('Worker', undefined);
    const { analyzeScenario, cachedAnalysis } = await load();
    expect(cachedAnalysis(ID)).toBeUndefined();
    const result = await analyzeScenario(ID);
    expect(result).toEqual(analyze(ID));
    expect(cachedAnalysis(ID)).toBe(result);
    expect(await analyzeScenario(ID)).toBe(result);
  });

  it('rejects an invalid id', async () => {
    const { analyzeScenario } = await load();
    await expect(analyzeScenario('pf1:nope')).rejects.toThrow('Invalid scenario');
  });

  it('asks the worker once for the same question', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { analyzeScenario } = await load();
    const [a, b, c] = await Promise.all([analyzeScenario(ID), analyzeScenario(ID), analyzeScenario(OTHER)]);
    expect(a).toBe(b);
    expect(c.scenarioId).toBe(OTHER);
    expect(FakeWorker.made).toHaveLength(1);
    expect(FakeWorker.made[0].posted).toEqual([ID, OTHER]);
  });

  it('answers on the main thread when the worker crashes, then starts a new one', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    FakeWorker.onPost = crash;
    const { analyzeScenario } = await load();
    expect((await analyzeScenario(ID)).scenarioId).toBe(ID);
    expect(FakeWorker.made[0].terminated).toBe(true);
    FakeWorker.onPost = answer;
    expect((await analyzeScenario(OTHER)).scenarioId).toBe(OTHER);
    expect(FakeWorker.made).toHaveLength(2);
    expect(FakeWorker.made[1].posted).toEqual([OTHER]);
  });

  it('gives up on a worker that never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    FakeWorker.onPost = () => {};
    const { analyzeScenario } = await load();
    const result = analyzeScenario(ID);
    await vi.advanceTimersByTimeAsync(6000);
    expect((await result).scenarioId).toBe(ID);
  });

  it('survives a browser that refuses to create workers', async () => {
    vi.stubGlobal('Worker', class {
      constructor() {
        throw new Error('blocked');
      }
    });
    const { analyzeScenario } = await load();
    expect((await analyzeScenario(ID)).best).toBe('call');
  });
});
