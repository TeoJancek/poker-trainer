/**
 * Daily Drill: 10 hands a day — up to 5 due review cards, the rest from the latest report's top
 * leaks (or your weakest spots when there's no report yet). Streak = consecutive local days with a
 * completed drill. OWNER: Agent B. Pure functions. STUB bodies.
 */
import type { RandomFn } from '../poker/cards';
import type { HistoryRecord } from '../poker/history';
import type { DailyDayResult, DeckRun, LeakReport, LocalDate, ReviewDeck } from './types';

export interface DailyInput {
  deck: ReviewDeck;
  /** The latest leak report, if any. */
  report?: LeakReport;
  history: readonly HistoryRecord[];
  today: LocalDate;
  random?: RandomFn;
  now?: number;
}

/** Build today's 10 hands. STUB. */
export function buildDailyRun({ today, now = Date.now() }: DailyInput): DeckRun {
  return { id: `daily-${today}`, kind: 'daily', date: today, items: [], answers: [], position: 0, finished: false, startedAt: now, updatedAt: now };
}

/** True when the saved run belongs to another day (rebuild it). */
export const isDailyStale = (run: DeckRun | undefined, today: LocalDate): boolean => !run || run.date !== today;

export interface DailyStreak {
  /** Consecutive completed days ending today — or yesterday, if today isn't done yet (still alive). */
  current: number;
  best: number;
  doneToday: boolean;
}

/** STUB. */
export function dailyStreak(days: Record<LocalDate, DailyDayResult>, today: LocalDate): DailyStreak {
  return { current: 0, best: 0, doneToday: today in days };
}

/** The end-of-drill line, e.g. "8/10 — BB defense improving". STUB. */
export function dailySummary(run: DeckRun, _history: readonly HistoryRecord[]): string {
  return `${run.answers.length}/${run.items.length}`;
}
