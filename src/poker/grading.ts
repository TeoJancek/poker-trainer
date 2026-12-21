import type { ActionFrequencies } from './ranges';
import type { ActionKind, Spot } from './spots';

export const RESULTS = ['correct', 'mixed', 'mistake'] as const;
export type Result = (typeof RESULTS)[number];

/** Credit for accuracy: correct = 1, mixed = ½, mistake = 0. */
export const RESULT_SCORE: Record<Result, number> = { correct: 1, mixed: 0.5, mistake: 0 };

/**
 * Grading rules:
 *  - action played 0% of the time → Mistake
 *  - action is the highest-frequency action, or played ≥ 50% → Correct
 *  - otherwise (played sometimes, but not the main action) → Mixed
 */
export function grade(spot: Spot, freqs: ActionFrequencies, action: ActionKind): Result {
  const freq = freqs[action];
  if (!(freq > 0)) return 'mistake';
  const best = Math.max(...spot.actions.map((a) => freqs[a.kind]));
  if (freq >= best || freq >= 50) return 'correct';
  return 'mixed';
}

/** Human readable frequency summary, e.g. "Raise 70% / Fold 30%". Actions at 0% are omitted. */
export function frequencyText(spot: Spot, freqs: ActionFrequencies): string {
  return spot.actions
    .filter((a) => freqs[a.kind] > 0)
    .sort((a, b) => freqs[b.kind] - freqs[a.kind])
    .map((a) => `${a.label} ${Math.round(freqs[a.kind])}%`)
    .join(' / ');
}
