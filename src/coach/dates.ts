/**
 * Local-date helpers. A LocalDate is "YYYY-MM-DD" in the device's time zone (the user's is
 * Europe/Bratislava, but nothing here hard-codes it): the day flips at local midnight, and DST
 * changes don't break day arithmetic because it is done on calendar dates, not on 24h steps.
 */
import type { LocalDate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date of a timestamp / Date. */
export function toLocalDate(when: number | Date = Date.now()): LocalDate {
  const d = typeof when === 'number' ? new Date(when) : when;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseLocalDate(date: LocalDate): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

export const isLocalDate = (v: unknown): v is LocalDate => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Calendar arithmetic (UTC under the hood, so DST can't shift the result). */
export function addDays(date: LocalDate, days: number): LocalDate {
  const { year, month, day } = parseLocalDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Whole days from a to b (b later → positive). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const pa = parseLocalDate(a);
  const pb = parseLocalDate(b);
  return Math.round((Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86_400_000);
}

/** Milliseconds from `now` until the next local midnight (for re-rendering when the day changes). */
export function msUntilNextMidnight(now: number = Date.now()): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, next.getTime() - now);
}
