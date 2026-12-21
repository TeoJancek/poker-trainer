import type { LessonProgressMap } from '../learn/progress';
import type { QuizRun } from '../learn/quiz';
import type { Card, HandClass } from '../poker/cards';
import type { DealingMode } from '../poker/dealer';
import type { HistoryRecord } from '../poker/history';
import type { TrainingMode } from '../poker/modes';
import type { Position } from '../poker/positions';
import type { ActionKind, SpotType } from '../poker/spots';

export interface Settings {
  /** Last chosen training mode (used by "Start training"). */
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
}

export const DATA_VERSION = 3;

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
}
