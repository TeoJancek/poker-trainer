/** Pure aggregation helpers over the answer history. */
import { RESULT_SCORE } from './grading';
import type { HistoryRecord } from './history';

export interface Summary {
  total: number;
  correct: number;
  mixed: number;
  mistakes: number;
  /** 0..100, mixed counts as half credit */
  accuracy: number;
}

export function summarize(records: readonly HistoryRecord[]): Summary {
  let correct = 0;
  let mixed = 0;
  let mistakes = 0;
  let score = 0;
  for (const rec of records) {
    if (rec.result === 'correct') correct++;
    else if (rec.result === 'mixed') mixed++;
    else mistakes++;
    score += RESULT_SCORE[rec.result];
  }
  const total = records.length;
  return { total, correct, mixed, mistakes, accuracy: total ? (score / total) * 100 : 0 };
}

export function groupBy<K extends string>(
  records: readonly HistoryRecord[],
  key: (rec: HistoryRecord) => K,
): Map<K, Summary> {
  const groups = new Map<K, HistoryRecord[]>();
  for (const rec of records) {
    const k = key(rec);
    const list = groups.get(k);
    if (list) list.push(rec);
    else groups.set(k, [rec]);
  }
  return new Map([...groups].map(([k, list]) => [k, summarize(list)]));
}

/** Answers in a row without a mistake, counting back from the latest. */
export function currentStreak(records: readonly HistoryRecord[]): number {
  let streak = 0;
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].result === 'mistake') break;
    streak++;
  }
  return streak;
}

export function bestStreak(records: readonly HistoryRecord[]): number {
  let best = 0;
  let run = 0;
  for (const rec of records) {
    run = rec.result === 'mistake' ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}

export interface WeakSpot extends Summary {
  spotId: string;
}

/** Spots with the lowest accuracy, considering only spots with at least `minHands` answers. */
export function weakestSpots(records: readonly HistoryRecord[], minHands = 10, limit = 5): WeakSpot[] {
  return [...groupBy(records, (r) => r.spotId)]
    .filter(([, s]) => s.total >= minHands)
    .map(([spotId, s]) => ({ spotId, ...s }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)
    .slice(0, limit);
}
