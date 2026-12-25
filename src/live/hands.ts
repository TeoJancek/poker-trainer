/** Starting hands as numbers: the 169 classes and 1326 combos, and how strong each class is before the flop. */
import type { CardId } from '../engine/types';
import { ALL_HANDS, RANKS, combos, parseHandClass, rankIndex, type HandClass } from '../poker/cards';
import { getRange } from '../poker/ranges';
import { combosOf } from '../postflop/ranges';
import { CALL_LIMITS } from './pushFoldData';
import { callLimits } from './pushFold';

export const CLASSES = ALL_HANDS.length;
export const COMBO_COUNT = 1326;

/** The two cards and the class of every combo. */
export const COMBO_A = new Uint8Array(COMBO_COUNT);
export const COMBO_B = new Uint8Array(COMBO_COUNT);
export const COMBO_CLASS = new Uint8Array(COMBO_COUNT);
/** Combos per class: 6, 4 or 12. */
export const CLASS_SIZE = Float64Array.from(ALL_HANDS, combos);
{
  let n = 0;
  ALL_HANDS.forEach((hand, index) => {
    for (const [a, b] of combosOf(hand)) {
      COMBO_A[n] = a;
      COMBO_B[n] = b;
      COMBO_CLASS[n++] = index;
    }
  });
}

export const classIndex = (hand: HandClass): number => ALL_HANDS.indexOf(hand);

/** 0 = Ace … 12 = Two in ALL_HANDS, 12 = Ace in card ids. */
export function classOf(a: CardId, b: CardId): number {
  const x = 12 - (a >> 2);
  const y = 12 - (b >> 2);
  const [high, low] = x < y ? [x, y] : [y, x];
  return (a & 3) === (b & 3) ? high * 13 + low : low * 13 + high;
}

/** Chen's formula: a quick ranking that never ties badly. Only used to order hands the charts treat alike. */
function chen(hand: HandClass): number {
  const { high, low, pair, suited } = parseHandClass(hand);
  const points = [10, 8, 7, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1][rankIndex(high)];
  if (pair) return Math.max(5, points * 2);
  const gap = rankIndex(low) - rankIndex(high) - 1;
  const straight = gap <= 1 && rankIndex(high) >= RANKS.indexOf('J') ? 1 : 0;
  return points + (suited ? 2 : 0) - [0, 1, 2, 4][Math.min(gap, 3)] - (gap > 3 ? 1 : 0) + straight + (12 - rankIndex(low)) / 100;
}

/** Classes from strongest to weakest by score. */
const order = (score: (index: number, hand: HandClass) => number): Uint8Array => {
  const scores = ALL_HANDS.map((hand, i) => score(i, hand) + chen(hand) / 100);
  return Uint8Array.from(ALL_HANDS.keys()).sort((a, b) => scores[b] - scores[a]);
};

const PLAYED_IN = ['RFI:UTG', 'RFI:HJ', 'RFI:CO', 'RFI:BTN', 'RFI:SB', 'bbDefense:BB:UTG', 'bbDefense:BB:CO', 'bbDefense:BB:BTN', 'bbDefense:BB:SB', 'vsOpen:BTN:CO', 'vs3bet:CO:BB', 'vs3bet:HJ:CO'].map(getRange);

/** By how often the charts play them: hands that do well with chips behind. */
export const PLAY_ORDER = order((_, hand) => PLAYED_IN.reduce((sum, range) => sum + (100 - range[hand].fold) / 100, 0));

/** By how well they do all-in before the flop. */
export const ALLIN_ORDER = order((i) => CALL_LIMITS.reduce((sum, _, n) => sum + callLimits(n + 1, 'BB')[i] + callLimits(n + 1, 'other')[i], 0) / 10);
