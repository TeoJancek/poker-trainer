import type { HandClass } from './cards';
import type { Result } from './grading';
import type { Position } from './positions';
import type { ActionKind, SpotType } from './spots';

/** One answered hand. This is the raw data for stats, the future leak finder and daily drills. */
export interface HistoryRecord {
  id: string;
  /** Unix ms */
  ts: number;
  spotId: string;
  spotType: SpotType;
  hero: Position;
  villain?: Position;
  hand: HandClass;
  action: ActionKind;
  result: Result;
  /** Rating change caused by this answer. */
  ratingDelta: number;
  /** Set when the answer came from a lesson quiz (stats include it like any other answer). */
  source?: 'lesson';
  lessonId?: string;
}
