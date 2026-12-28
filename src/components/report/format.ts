/** Date and label formatting shared by the Checkup, Report and Review screens. */
import { daysBetween, parseLocalDate } from '../../coach/dates';
import type { CheckupKind, CheckupScope, LocalDate } from '../../coach/types';
import type { Depth } from '../../poker/sizes';
import type { Tone } from '../theme';

const asDate = (date: LocalDate) => {
  const { year, month, day } = parseLocalDate(date);
  return new Date(year, month - 1, day);
};

/** "Tue 24 Dec" */
export const formatDay = (date: LocalDate): string =>
  asDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "24 Dec 2026" (year omitted when it is the current year and `short`). */
export function formatDate(date: LocalDate, today?: LocalDate): string {
  const sameYear = today !== undefined && today.slice(0, 4) === date.slice(0, 4);
  return asDate(date).toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "today" · "yesterday" · "3 days ago" · "2 weeks ago" · "on 3 Oct" */
export function agoText(date: LocalDate, today: LocalDate): string {
  const d = daysBetween(date, today);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `on ${formatDate(date, today)}`;
}

/** "today" · "tomorrow" · "in 3 days" · "on Tue 24 Dec" */
export function untilText(date: LocalDate, today: LocalDate): string {
  const d = daysBetween(today, date);
  if (d <= 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d < 7) return `in ${d} days`;
  return `on ${formatDay(date)}`;
}

export const KIND_LABEL: Record<CheckupKind, string> = { full: 'Full checkup', quick: 'Quick checkup' };
export const SCOPE_LABEL: Record<CheckupScope, string> = { core: 'Core spots', all: 'All spot types' };

/** " · 25bb" for a checkup or report with a short stack; nothing for 100bb, the usual one. */
export const depthText = ({ stack }: { stack?: Depth }): string => (stack ? ` · ${stack}bb` : '');

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Below this checkup score a report with no leaks is not praised ("No leaks found"), just neutral. */
export const CLEAN_SCORE = 70;

export type LeakState = 'notEnoughData' | 'leaks' | 'clean' | 'spread';

/** leaks · notEnoughData · clean (no leaks, good score) · spread (no leaks, but the score is poor — misses spread out). */
export function leakState(report: { leaks: unknown[]; notEnoughData: boolean; score: number }): LeakState {
  if (report.notEnoughData) return 'notEnoughData';
  if (report.leaks.length) return 'leaks';
  return report.score >= CLEAN_SCORE ? 'clean' : 'spread';
}

/** Short status for lists: "2 leaks" · "No leaks" · "No single leak" · "Not enough data". */
export function leakSummary(report: { leaks: unknown[]; notEnoughData: boolean; score: number }): string {
  const st = leakState(report);
  return st === 'leaks' ? plural(report.leaks.length, 'leak') : st === 'clean' ? 'No leaks' : st === 'spread' ? 'No single leak' : 'Not enough data';
}

export const SPREAD_TEXT = 'No single leak stands out — your misses are spread across spots.';

/** Badge tone for leakSummary(): only a genuinely clean report is green. */
export const LEAK_STATE_TONE: Record<LeakState, Tone> = { leaks: 'warning', clean: 'success', spread: 'neutral', notEnoughData: 'neutral' };
