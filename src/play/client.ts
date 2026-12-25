/**
 * Asks the play worker. Without workers, or when one breaks, the same code runs here: slower, never stuck.
 */
import type { GameAction } from '../engine/types';
import { botMove, gradeMove } from './brain';
import { handState, viewOf } from './table';
import type { HandRecord, LiveGrade } from './types';
import type { PlayRequest, PlayResponse } from './worker';

const TIMEOUT_MS = 4000;
const MAX_FAILURES = 3;

interface Job {
  request: PlayRequest;
  resolve: (answer: GameAction | LiveGrade) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const jobs = new Map<number, Job>();
let nextId = 1;
let worker: Worker | null = null;
let failures = 0;

function runHere(job: Job): void {
  clearTimeout(job.timer);
  jobs.delete(job.request.id);
  setTimeout(() => {
    const { hand, grade } = job.request;
    try {
      job.resolve(grade === undefined ? botMove(hand) : gradeMove(hand, grade));
    } catch (error) {
      job.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function workerFailed(broken: Worker): void {
  if (worker !== broken) return;
  worker = null;
  failures++;
  broken.terminate();
  for (const job of [...jobs.values()]) runHere(job);
}

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined' || failures >= MAX_FAILURES) return null;
  try {
    const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    created.onmessage = ({ data }: MessageEvent<PlayResponse>) => {
      failures = 0;
      const job = jobs.get(data.id);
      if (!job) return;
      if (data.answer === undefined) return runHere(job); // gives the caller the real error
      clearTimeout(job.timer);
      jobs.delete(data.id);
      job.resolve(data.answer);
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

function ask(hand: HandRecord, grade?: number): Promise<GameAction | LiveGrade> {
  return new Promise((resolve, reject) => {
    const active = getWorker();
    const job: Job = { request: { id: nextId++, hand, grade }, resolve, reject, timer: setTimeout(() => active && workerFailed(active), TIMEOUT_MS) };
    jobs.set(job.request.id, job);
    if (!active) return runHere(job);
    try {
      active.postMessage(job.request);
    } catch {
      workerFailed(active);
    }
  });
}

/** What the bot to act does. Never rejects: a bot that can't think checks or folds. */
export async function askBot(hand: HandRecord): Promise<GameAction> {
  try {
    return (await ask(hand)) as GameAction;
  } catch {
    const { legal } = viewOf(hand, handState(hand));
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }
}

/** The coach's grade of the action at `index`, or null when it couldn't be judged. */
export async function askCoach(hand: HandRecord, index: number): Promise<LiveGrade | null> {
  try {
    return (await ask(hand, index)) as LiveGrade;
  } catch {
    return null;
  }
}
