/** Badges: definitions + evaluation. OWNER: Agent B. Pure functions. */
import { QUIZ_LENGTH, type LessonProgressMap } from '../learn/progress';
import { dailyStreak } from './daily';
import { depthOf } from '../poker/history';
import { fixedLeaks, previousReport } from './leaks';
import type { BadgeId, DailyDayResult, EarnedBadges, LeakReport, LocalDate } from './types';

export interface BadgeDef {
  id: BadgeId;
  title: string;
  /** How to earn it (shown on locked badges). */
  hint: string;
  /** Icon name from the design system's icon set. */
  icon: string;
}

export const BADGES: BadgeDef[] = [
  { id: 'firstCheckup', title: 'First checkup', hint: 'Finish your first checkup.', icon: 'target' },
  { id: 'hands100', title: '100 hands', hint: 'Answer 100 hands.', icon: 'cards' },
  { id: 'hands500', title: '500 hands', hint: 'Answer 500 hands.', icon: 'cards' },
  { id: 'hands1000', title: '1,000 hands', hint: 'Answer 1,000 hands.', icon: 'cards' },
  { id: 'streak7', title: '7-day streak', hint: 'Complete the Daily Drill 7 days in a row.', icon: 'flame' },
  { id: 'streak30', title: '30-day streak', hint: 'Complete the Daily Drill 30 days in a row.', icon: 'flame' },
  { id: 'perfectQuiz', title: 'Perfect quiz', hint: 'Score 5/5 on a lesson quiz.', icon: 'star' },
  { id: 'leakFixed', title: 'Leak fixed', hint: 'Fix a leak: it’s no longer flagged in your next checkup.', icon: 'check' },
];

export interface BadgeInput {
  totalHands: number;
  reports: readonly LeakReport[];
  lessons: LessonProgressMap;
  dailyDays: Record<LocalDate, DailyDayResult>;
  today: LocalDate;
}

/** Targets of the counting badges. */
const HAND_TARGETS: Partial<Record<BadgeId, number>> = { hands100: 100, hands500: 500, hands1000: 1000 };
const STREAK_TARGETS: Partial<Record<BadgeId, number>> = { streak7: 7, streak30: 30 };

/** The store re-checks badges on every change; the reports array only changes with a new checkup. */
const leakFixedCache = new WeakMap<readonly LeakReport[], boolean>();

function anyLeakFixed(reports: readonly LeakReport[]): boolean {
  let fixed = leakFixedCache.get(reports);
  if (fixed === undefined) {
    const sorted = [...reports].sort((a, b) => a.createdAt - b.createdAt);
    fixed = sorted.some((curr, i) => {
      const prev = previousReport(sorted, depthOf(curr), i);
      return prev !== undefined && fixedLeaks(prev, curr).length > 0;
    });
    leakFixedCache.set(reports, fixed);
  }
  return fixed;
}

/** Whether a badge's rule is met (cheap checks first; callers skip badges already earned). */
function isEarned(id: BadgeId, input: BadgeInput, streakBest: () => number): boolean {
  const hands = HAND_TARGETS[id];
  if (hands !== undefined) return input.totalHands >= hands;
  const streak = STREAK_TARGETS[id];
  if (streak !== undefined) return streakBest() >= streak;
  switch (id) {
    case 'firstCheckup':
      return input.reports.length > 0;
    case 'perfectQuiz':
      return Object.values(input.lessons).some((p) => p.bestScore >= QUIZ_LENGTH);
    case 'leakFixed':
      return anyLeakFixed(input.reports);
    default:
      return false;
  }
}

/**
 * Earned map after checking every badge; never removes an earned badge. Returns the SAME object when
 * nothing new is earned. The first checkup badge is dated by the first report; the rest by `now`.
 */
export function evaluateBadges(input: BadgeInput, earned: EarnedBadges, now: number): EarnedBadges {
  let best: number | undefined;
  const streakBest = () => (best ??= dailyStreak(input.dailyDays, input.today).best);
  let next: EarnedBadges | undefined;
  for (const { id } of BADGES) {
    if (earned[id] !== undefined || !isEarned(id, input, streakBest)) continue;
    const at = id === 'firstCheckup' ? Math.min(...input.reports.map((r) => r.createdAt)) : now;
    next = { ...(next ?? earned), [id]: at };
  }
  return next ?? earned;
}

/** Progress toward a counting badge (hands, streaks), e.g. { current: 340, target: 500 }; current ≤ target. */
export function badgeProgress(id: BadgeId, input: BadgeInput): { current: number; target: number } | undefined {
  const hands = HAND_TARGETS[id];
  if (hands !== undefined) return { current: Math.min(input.totalHands, hands), target: hands };
  const streak = STREAK_TARGETS[id];
  if (streak !== undefined) return { current: Math.min(dailyStreak(input.dailyDays, input.today).current, streak), target: streak };
  return undefined;
}
