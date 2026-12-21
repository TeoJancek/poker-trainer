// Run these in the user's time zone. Node picks up a TZ change at runtime (checked by the first test),
// and dates.ts reads nothing at import time, so the hoisted imports below don't matter.
// (The app tsconfig has no Node types, hence the cast.)
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const ORIGINAL_TZ = env.TZ;
env.TZ = 'Europe/Bratislava';

import { afterAll, describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  daysInMonth,
  isLocalDate,
  monthCalendar,
  msUntilNextMidnight,
  parseLocalDate,
  shiftMonth,
  startOfMonth,
  startOfWeek,
  toLocalDate,
  weekdayIndex,
} from './dates';

afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete env.TZ;
  else env.TZ = ORIGINAL_TZ;
});

describe('time zone setup', () => {
  it('really runs in Europe/Bratislava (CET in winter, CEST in summer)', () => {
    expect(new Date(2026, 0, 15, 12).getTimezoneOffset()).toBe(-60);
    expect(new Date(2026, 6, 15, 12).getTimezoneOffset()).toBe(-120);
  });
});

describe('toLocalDate', () => {
  it('flips exactly at local midnight', () => {
    expect(toLocalDate(new Date(2026, 2, 28, 23, 59, 59, 999))).toBe('2026-03-28');
    expect(toLocalDate(new Date(2026, 2, 29, 0, 0, 0, 0))).toBe('2026-03-29');
    expect(toLocalDate(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026-12-31');
    expect(toLocalDate(new Date(2027, 0, 1, 0, 0).getTime())).toBe('2027-01-01');
  });

  it('uses the local day, not the UTC day', () => {
    // 23:30 UTC on Jan 1 is 00:30 on Jan 2 in Bratislava (UTC+1).
    expect(toLocalDate(Date.UTC(2026, 0, 1, 23, 30))).toBe('2026-01-02');
    // 22:30 UTC on Jul 1 is 00:30 on Jul 2 (UTC+2 in summer).
    expect(toLocalDate(Date.UTC(2026, 6, 1, 22, 30))).toBe('2026-07-02');
    expect(toLocalDate(Date.UTC(2026, 6, 1, 21, 59))).toBe('2026-07-01');
  });

  it('pads and validates', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 9))).toBe('2026-01-05');
    expect(isLocalDate('2026-01-05')).toBe(true);
    expect(isLocalDate('2026-1-5')).toBe(false);
    expect(isLocalDate(20260105)).toBe(false);
    expect(parseLocalDate('2026-03-09')).toEqual({ year: 2026, month: 3, day: 9 });
  });
});

describe('calendar arithmetic', () => {
  it('rolls over months, years and leap days', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-05-10', 0)).toBe('2026-05-10');
    expect(addDays('2026-01-01', 365)).toBe('2027-01-01');
    expect(addDays('2028-01-01', 366)).toBe('2029-01-01');
  });

  it('is not shifted by the DST changes (last Sunday of March / October)', () => {
    // 2026-03-29 has 23 hours, 2026-10-25 has 25 hours in Europe/Bratislava.
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-03-30', -2)).toBe('2026-03-28');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-10-26', -2)).toBe('2026-10-24');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-03-01', '2026-11-01')).toBe(245);
    expect(daysBetween('2026-03-30', '2026-03-28')).toBe(-2);
    // Local timestamps across the change still land on consecutive dates.
    expect(toLocalDate(new Date(2026, 2, 29, 1, 59))).toBe('2026-03-29');
    expect(toLocalDate(new Date(2026, 2, 29, 3, 0))).toBe('2026-03-29');
    expect(toLocalDate(new Date(2026, 9, 25, 2, 30))).toBe('2026-10-25');
    expect(toLocalDate(new Date(2026, 9, 25, 23, 59))).toBe('2026-10-25');
  });

  it('daysBetween counts whole days, including leap years', () => {
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-01', '2028-03-01')).toBe(29);
    expect(daysBetween('2026-02-01', '2026-03-01')).toBe(28);
  });
});

describe('msUntilNextMidnight', () => {
  it('counts to the next local midnight', () => {
    expect(msUntilNextMidnight(new Date(2026, 5, 10, 23, 0).getTime())).toBe(3_600_000);
    expect(msUntilNextMidnight(new Date(2026, 5, 10, 0, 0).getTime())).toBe(24 * 3_600_000);
  });

  it('handles the short and long DST days', () => {
    // Midnight → midnight on 29 March 2026 is only 23 hours; on 25 October it's 25.
    expect(msUntilNextMidnight(new Date(2026, 2, 29, 0, 0).getTime())).toBe(23 * 3_600_000);
    expect(msUntilNextMidnight(new Date(2026, 9, 25, 0, 0).getTime())).toBe(25 * 3_600_000);
  });

  it('never returns less than a second (no busy loop right at midnight)', () => {
    expect(msUntilNextMidnight(new Date(2026, 5, 10, 23, 59, 59, 900).getTime())).toBe(1000);
  });
});

describe('weeks and months', () => {
  it('weeks start on Monday', () => {
    expect(weekdayIndex('2026-12-21')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-27')).toBe(6); // Sunday
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21');
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21');
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28'); // across the year
    expect(startOfWeek('2026-03-29')).toBe('2026-03-23'); // DST Sunday
    expect(startOfWeek('2026-03-01')).toBe('2026-02-23'); // across the month
  });

  it('month helpers', () => {
    expect(startOfMonth('2026-12-21')).toBe('2026-12-01');
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 3, -14)).toEqual({ year: 2025, month: 1 });
  });

  it('monthCalendar lays out Monday-first weeks with padding', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const dec = monthCalendar(2026, 12);
    expect(dec).toHaveLength(5);
    expect(dec.every((w) => w.length === 7)).toBe(true);
    expect(dec[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(dec[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    expect(dec.flat().filter(Boolean)).toHaveLength(31);
    // February 2027 starts on a Monday and is exactly four weeks.
    const feb = monthCalendar(2027, 2);
    expect(feb).toHaveLength(4);
    expect(feb[0][0]).toBe('2027-02-01');
    expect(feb[3][6]).toBe('2027-02-28');
    expect(monthCalendar(2028, 2).flat().filter(Boolean)).toHaveLength(29);
  });
});
