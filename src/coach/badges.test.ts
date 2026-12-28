import { describe, expect, it, vi } from 'vitest';
import type { LessonProgressMap } from '../learn/progress';
import { BADGES, badgeProgress, evaluateBadges, type BadgeInput } from './badges';
import { addDays } from './dates';
import { BADGE_IDS, type DailyDayResult, type EarnedBadges, type Leak, type LeakReport } from './types';

// The real fixedLeaks (Agent A, leaks.ts) also checks the slice still has enough data; here a leak
// counts as fixed when the next report simply doesn't flag it any more.
vi.mock('./leaks', async (original) => ({
  ...(await original<typeof import('./leaks')>()),
  fixedLeaks: (prev: LeakReport, curr: LeakReport) => prev.leaks.filter((l) => !curr.leaks.some((c) => c.id === l.id)).map((l) => l.id),
}));

const TODAY = '2026-12-21';
const NOW = 1_800_000_000_000;

const report = (createdAt: number, leakIds: string[]): LeakReport =>
  ({ id: `r${createdAt}`, createdAt, leaks: leakIds.map((id) => ({ id }) as Leak) }) as LeakReport;

const days = (n: number, end = TODAY): Record<string, DailyDayResult> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(end, -i), { score: 8, total: 10, completedAt: 0, summary: '' }]));

const input = (patch: Partial<BadgeInput> = {}): BadgeInput => ({ totalHands: 0, reports: [], lessons: {}, dailyDays: {}, today: TODAY, ...patch });

describe('evaluateBadges', () => {
  it('returns the same object when nothing new is earned', () => {
    const none: EarnedBadges = {};
    expect(evaluateBadges(input(), none, NOW)).toBe(none);
    const some: EarnedBadges = { hands100: 1 };
    expect(evaluateBadges(input({ totalHands: 150 }), some, NOW)).toBe(some);
  });

  it('first checkup: dated by the first report', () => {
    const earned = evaluateBadges(input({ reports: [report(500, []), report(300, [])] }), {}, NOW);
    expect(earned).toEqual({ firstCheckup: 300 });
  });

  it('hand counts', () => {
    expect(evaluateBadges(input({ totalHands: 99 }), {}, NOW)).toEqual({});
    expect(evaluateBadges(input({ totalHands: 100 }), {}, NOW)).toEqual({ hands100: NOW });
    expect(evaluateBadges(input({ totalHands: 1000 }), {}, NOW)).toEqual({ hands100: NOW, hands500: NOW, hands1000: NOW });
  });

  it('streaks use the best Daily Drill streak ever', () => {
    expect(evaluateBadges(input({ dailyDays: days(6) }), {}, NOW)).toEqual({});
    expect(evaluateBadges(input({ dailyDays: days(7) }), {}, NOW)).toEqual({ streak7: NOW });
    // A 7-day run long ago still counts, even though the current streak is 0.
    expect(evaluateBadges(input({ dailyDays: days(7, '2026-01-10') }), {}, NOW)).toEqual({ streak7: NOW });
    expect(evaluateBadges(input({ dailyDays: days(30) }), {}, NOW)).toEqual({ streak7: NOW, streak30: NOW });
  });

  it('perfect quiz = a 5/5 best score', () => {
    const lessons = (bestScore: number): LessonProgressMap => ({ rfi: { bestScore, attempts: 1, lastPlayed: 0 } });
    expect(evaluateBadges(input({ lessons: lessons(4.5) }), {}, NOW)).toEqual({});
    expect(evaluateBadges(input({ lessons: lessons(5) }), {}, NOW)).toEqual({ perfectQuiz: NOW });
  });

  it('leak fixed = a leak from one checkup is gone in the next (reports sorted by date)', () => {
    const flagged = report(100, ['a', 'b']);
    const stillFlagged = report(200, ['a', 'b', 'c']);
    const fixed = report(300, ['c']);
    expect(evaluateBadges(input({ reports: [flagged, stillFlagged] }), {}, NOW)).toEqual({ firstCheckup: 100 });
    expect(evaluateBadges(input({ reports: [fixed, flagged, stillFlagged] }), {}, NOW)).toEqual({ firstCheckup: 100, leakFixed: NOW });
    // A leak that appears later (nothing flagged before it) isn't a fix.
    expect(evaluateBadges(input({ reports: [report(1, []), report(2, ['a'])] }), {}, NOW)).toEqual({ firstCheckup: 1 });
  });

  it('never removes an earned badge and keeps its original date', () => {
    const earned: EarnedBadges = { hands1000: 5, streak30: 6, leakFixed: 7 };
    const next = evaluateBadges(input({ totalHands: 120 }), earned, NOW);
    expect(next).toEqual({ hands1000: 5, streak30: 6, leakFixed: 7, hands100: NOW });
    expect(earned).toEqual({ hands1000: 5, streak30: 6, leakFixed: 7 }); // not mutated
  });

  it('every badge id has a definition', () => {
    expect(BADGES.map((b) => b.id).sort()).toEqual([...BADGE_IDS].sort());
  });
});

describe('badgeProgress', () => {
  it('counts toward hand and streak badges, capped at the target', () => {
    expect(badgeProgress('hands500', input({ totalHands: 340 }))).toEqual({ current: 340, target: 500 });
    expect(badgeProgress('hands100', input({ totalHands: 340 }))).toEqual({ current: 100, target: 100 });
    expect(badgeProgress('streak7', input({ dailyDays: days(3) }))).toEqual({ current: 3, target: 7 });
    expect(badgeProgress('streak30', input({ dailyDays: days(3, addDays(TODAY, -1)) }))).toEqual({ current: 3, target: 30 });
  });

  it('is undefined for one-off badges', () => {
    expect(badgeProgress('firstCheckup', input())).toBeUndefined();
    expect(badgeProgress('perfectQuiz', input())).toBeUndefined();
    expect(badgeProgress('leakFixed', input())).toBeUndefined();
  });
});
