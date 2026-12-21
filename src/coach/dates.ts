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

/** Day of the week of a calendar date, Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: LocalDate): number {
  const { year, month, day } = parseLocalDate(date);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** The Monday of the week containing `date` (weeks run Monday–Sunday). */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayIndex(date));
}

/** The first day of the month containing `date`. */
export const startOfMonth = (date: LocalDate): LocalDate => `${date.slice(0, 7)}-01`;

/** Number of days in a month (month is 1–12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * A month as calendar rows for a heatmap: weeks Monday-first, each 7 cells long, with `null`
 * padding before the 1st and after the last day. `month` is 1–12.
 */
export function monthCalendar(year: number, month: number): (LocalDate | null)[][] {
  const first = `${year}-${pad(month)}-01`;
  const cells: (LocalDate | null)[] = Array.from({ length: weekdayIndex(first) }, () => null);
  const n = daysInMonth(year, month);
  for (let d = 1; d <= n; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (LocalDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** The month before / after (`delta` months), as { year, month } with month 1–12. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}
