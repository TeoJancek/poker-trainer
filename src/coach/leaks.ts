/**
 * The leak finder: turns a checkup (+ some training history) into a LeakReport.
 * OWNER: Agent A. Pure functions. Thresholds and weights live in config.ts.
 *
 * STUB bodies below — Agent A implements them (see the doc comments for the rules).
 */
import type { HandClass } from '../poker/cards';
import type { DrillConfig } from '../poker/drill';
import type { HistoryRecord } from '../poker/history';
import type { ActionFrequencies } from '../poker/ranges';
import { SPOT_TYPES, type ActionKind, type Spot } from '../poker/spots';
import { summarize } from '../poker/stats';
import { toLocalDate } from './dates';
import type { CheckupRun, Direction, LeakReport, ReportComparison, SliceFilter } from './types';

/** undefined when `action` is the main (highest-frequency) play; otherwise which way it missed. */
export function mistakeDirection(_spot: Spot, _freqs: ActionFrequencies, _action: ActionKind): Direction | undefined {
  return undefined;
}

/**
 * How costly a miss is, ~0..1.5: larger when the chosen action is rarely/never played and the
 * missed action is a raise (folding a hand that should 3-bet costs more than a borderline call).
 */
export function mistakeCost(_spot: Spot, _freqs: ActionFrequencies, _action: ActionKind): number {
  return 0;
}

/**
 * Training answers for the leak finder: only the FIRST answer to each spot type in each session
 * (sessions split at gaps > SESSION_GAP_MINUTES), within TRAINING_WINDOW_DAYS before `now`,
 * excluding checkup and review answers.
 */
export function firstAnswersPerSession(history: readonly HistoryRecord[], _now: number): HistoryRecord[] {
  return history.filter((r) => r.source !== 'checkup' && r.source !== 'review');
}

export const sliceKey = (filter: SliceFilter): string =>
  Object.entries(filter)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('|');

/** Short human label, e.g. "Suited kings · BB defense vs late opens". */
export function sliceLabel(filter: SliceFilter): string {
  return sliceKey(filter);
}

/** The "Fix it" drill for a slice: its spots, restricted to its hand group. */
export function drillForSlice(filter: SliceFilter): DrillConfig {
  return { spotTypes: filter.spotType ? [filter.spotType] : [...SPOT_TYPES], positions: filter.hero ? [filter.hero] : [] };
}

export interface AnalyzeInput {
  /** The finished checkup (every hand answered). */
  run: CheckupRun;
  /** Full answer history (the checkup's own answers are recognised by source "checkup" and skipped). */
  history: readonly HistoryRecord[];
  now: number;
  /** Defaults to `checkup-report-${run.id}`. */
  id?: string;
}

export function analyzeLeaks({ run, now, id }: AnalyzeInput): LeakReport {
  const records = run.answers.map((a, i) => ({ result: a.result, hand: run.items[i].hand as HandClass })) as unknown as HistoryRecord[];
  const score = Math.round(summarize(records).accuracy);
  return {
    id: id ?? `report-${run.id}`,
    createdAt: now,
    date: toLocalDate(now),
    checkupId: run.id,
    kind: run.kind,
    scope: run.scope,
    reliability: run.kind === 'quick' ? 'low' : 'normal',
    checkupHands: run.answers.length,
    score,
    overallAccuracy: score,
    trainingHands: 0,
    verdict: 'Report coming soon.',
    leaks: [],
    strengths: [],
    notEnoughData: true,
    slices: [],
  };
}

/** Slices present in both reports with enough hands, biggest change first (spot types first). */
export function compareReports(_prev: LeakReport, _curr: LeakReport): ReportComparison[] {
  return [];
}

/** Leak ids flagged in `prev` that `curr` no longer flags although it has enough data for that slice. */
export function fixedLeaks(_prev: LeakReport, _curr: LeakReport): string[] {
  return [];
}
