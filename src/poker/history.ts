import type { HandClass } from './cards';
import type { Result } from './grading';
import type { Position } from './positions';
import { DEFAULT_DEPTH, type Depth } from './sizes';
import type { ActionKind, SpotType } from './spots';

export const HISTORY_SOURCES = ['lesson', 'checkup', 'review', 'daily', 'play'] as const;
export type HistorySource = (typeof HISTORY_SOURCES)[number];

/** One answered hand. This is the raw data for stats, the future leak finder and daily drills. */
export interface HistoryRecord {
  id: string;
  /** Unix ms */
  ts: number;
  spotId: string;
  spotType: SpotType;
  /** Stack depth in bb. Answers from before short stacks existed don't have one: they were all 100bb. */
  stack?: Depth;
  hero: Position;
  villain?: Position;
  hand: HandClass;
  action: ActionKind;
  result: Result;
  /** Rating change caused by this answer. */
  ratingDelta: number;
  /**
   * Where the answer came from (stats include every source). Unset = the trainer.
   *  - lesson:  a lesson quiz (lessonId set)
   *  - checkup: a blind checkup (checkupId set)
   *  - review:  a review-deck card (in a Review session or the Daily Drill)
   *  - daily:   a leak / weak-spot hand in the Daily Drill
   *  - play:    a decision in a hand against bots that matches this spot
   */
  source?: HistorySource;
  lessonId?: string;
  checkupId?: string;
}

/** The stack depth an answer, a checkup or a report belongs to. */
export const depthOf = (item: { stack?: Depth }): Depth => item.stack ?? DEFAULT_DEPTH;
