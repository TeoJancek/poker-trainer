import type { HandClass } from '../cards';
import type { ActionKind } from '../spots';

/** Frequencies (0–100) for one hand in one spot. Missing actions = 0. */
export type ActionFrequencies = Record<ActionKind, number>;

/** A fully expanded range for one spot: all 169 hands. */
export type SpotRange = Record<HandClass, ActionFrequencies>;

/**
 * How ranges are written in rangeData.ts: one notation string per non-fold action.
 * Fold is always the remainder (100 - raise - call - allin).
 */
export interface RangeSource {
  raise?: string;
  call?: string;
  allin?: string;
}
