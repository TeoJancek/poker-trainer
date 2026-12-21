import type { LessonProgressMap } from '../learn/progress';
import type { DealingMode } from '../poker/dealer';
import type { HistoryRecord } from '../poker/history';
import type { TrainingMode } from '../poker/modes';
import type { Position } from '../poker/positions';
import type { SpotType } from '../poker/spots';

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

export const DATA_VERSION = 2;

/** Everything saved on the device (and exported/imported as JSON). */
export interface AppData {
  version: typeof DATA_VERSION;
  settings: Settings;
  history: HistoryRecord[];
  rating: number;
  bestStreak: number;
  lessons: LessonProgressMap;
}
