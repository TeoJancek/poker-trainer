/** Badges: definitions + evaluation. OWNER: Agent B. Pure functions. STUB evaluation. */
import type { LessonProgressMap } from '../learn/progress';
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

/** Earned map after checking every badge; never removes an earned badge. STUB. */
export function evaluateBadges(_input: BadgeInput, earned: EarnedBadges, _now: number): EarnedBadges {
  return earned;
}

/** Progress toward a locked badge, e.g. { current: 340, target: 500 }. STUB. */
export function badgeProgress(_id: BadgeId, _input: BadgeInput): { current: number; target: number } | undefined {
  return undefined;
}
