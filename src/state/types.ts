import type { CheckupRun, DailyState, DeckRun, EarnedBadges, LeakReport, ReviewDeck } from '../coach/types';
import type { LessonProgressMap } from '../learn/progress';
import type { QuizRun } from '../learn/quiz';
import type { Card, HandClass } from '../poker/cards';
import type { DealingMode } from '../poker/dealer';
import type { HistoryRecord } from '../poker/history';
import type { TrainingMode } from '../poker/modes';
import type { Position } from '../poker/positions';
import type { ActionKind, SpotType } from '../poker/spots';
import type { PlayData, PlaySettings } from '../play/types';
import type { PostflopData } from '../postflop/types';
import type { SoundSettings } from '../sound/types';
import type { TrainChoices } from '../train/train';

export interface Settings {
  /** Last chosen training mode. */
  mode: TrainingMode;
  /** Custom mode: spot types to deal. */
  spotTypes: SpotType[];
  /** Custom mode: hero positions to deal. */
  positions: Position[];
  /** Dealing preference for Standard and Custom. */
  dealing: DealingMode;
  fourColorDeck: boolean;
  /** Learn: open every lesson regardless of progress. */
  unlockAllLessons: boolean;
  sound: SoundSettings;
  /** What's picked on the Train screen. */
  train: TrainChoices;
  play: PlaySettings;
}

export const DATA_VERSION = 7;

/** A trainer session, saved so it survives visiting another tab or reloading. One per drill. */
export interface TrainerSnapshot {
  /** Which drill this session belongs to (JSON of the DrillConfig). */
  key: string;
  /** The hand on screen. */
  spotId: string;
  hand: HandClass;
  cards: [Card, Card];
  /** Set once the hand on screen was answered (its feedback is showing). */
  answer?: { action: ActionKind; ratingDelta: number };
  /** Session tally: hands answered and score (mixed = ½). */
  hands: number;
  score: number;
  /** Number of hands dealt (used for animation keys). */
  dealCount: number;
  updatedAt: number;
}

/** Everything saved on the device (and exported/imported as JSON). */
export interface AppData {
  version: typeof DATA_VERSION;
  settings: Settings;
  history: HistoryRecord[];
  rating: number;
  bestStreak: number;
  lessons: LessonProgressMap;
  /** Lesson quizzes in progress (or just finished), by lesson id. */
  quizzes: Record<string, QuizRun>;
  /** Trainer sessions by drill key (most recent few). */
  trainer: Record<string, TrainerSnapshot>;
  // ── v4: the coach ──
  /** The checkup in progress (saved after every answer; cleared once its report is generated). */
  checkup?: CheckupRun;
  /** Leak reports, oldest first (at most MAX_REPORTS). */
  reports: LeakReport[];
  /** Spaced-repetition deck of mistakes. */
  review: ReviewDeck;
  /** The Review session in progress (or just finished). */
  reviewRun?: DeckRun;
  /** Today's Daily Drill + completed days (streak, calendar). */
  daily: DailyState;
  /** Earned badges (id → unix ms). */
  badges: EarnedBadges;
  // ── v5: postflop ──
  /** Postflop answers and trainer sessions. Kept apart from history, rating and checkups. */
  postflop: PostflopData;
  // ── v6: lesson tracks ──
  /** Lessons that were already open before there were tracks; they stay open whatever their track needs. */
  openLessons: string[];
  // ── v7: play mode ──
  /** Sessions against bots, the last hands with their grades, and the results. */
  play: PlayData;
}
