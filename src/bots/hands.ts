/** The 1,326 starting hands as flat tables, and how strong each of the 169 classes is. */
import type { CardId } from '../engine/types';
import { ALL_HANDS, TOTAL_COMBOS, combos, type HandClass } from '../poker/cards';
import { getRange } from '../poker/ranges';
import type { RangeArrays } from '../postflop/strength';

export const classIndex = (a: CardId, b: CardId): number => {
  const x = 12 - (a >> 2);
  const y = 12 - (b >> 2);
  const [high, low] = x < y ? [x, y] : [y, x];
  // Grid order: suited above the diagonal, offsuit below it.
  return (a & 3) === (b & 3) ? high * 13 + low : low * 13 + high;
};

const COMBOS: readonly [CardId, CardId, number][] = (() => {
  const out: [CardId, CardId, number][] = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) out.push([a, b, classIndex(a, b)]);
  return out;
})();

/** Best first, by equity against any hand (40%) and against the best quarter of hands (60%). Counted with computeEquity. */
const ALL_IN_ORDER: readonly HandClass[] = (
  'AA KK QQ JJ TT AKs AKo 99 AQs AQo AJs 88 ATs AJo 77 ATo A9s KQs 66 A8s A9o KJs KQo A7s 55 KTs A8o A6s A5s KJo A7o 44 A4s QJs A3s A2s KTo K9s A5o QTs A6o 33 A4o JTs QJo A3o K8s 22 K9o A2o ' +
  'Q9s K7s K6s QTo J9s T9s K5s Q8s K4s JTo J8s K3s T8s K8o K2s K7o 98s Q9o Q7s Q6s J7s K6o T7s J9o T9o Q5s 87s 97s Q4s K5o Q8o Q3s K4o J8o T6s J6s Q2s 86s 96s 76s K3o 98o T8o J5s K2o J4s Q7o J3s ' +
  '65s Q6o T5s J7o T4s T7o J2s 75s 85s 95s 87o T3s Q5o 97o Q4o T2s 54s 64s Q3o 74s 84s Q2o J6o 94s 76o T6o 93s 96o J5o 86o 92s J4o 53s 43s 63s 83s J3o 65o 73s T4o T5o 82s J2o 85o 95o 75o 52s 54o 62s ' +
  'T3o 42s 72s T2o 84o 64o 32s 94o 74o 93o 53o 92o 63o 83o 43o 73o 82o 52o 62o 42o 72o 32o'
).split(' ');

/** Per class (index in ALL_HANDS): the share of all hands that are better, 0..1. */
function percentiles(order: readonly HandClass[]): Float64Array {
  const out = new Float64Array(169);
  let before = 0;
  for (const hand of order) {
    const n = combos(hand);
    out[ALL_HANDS.indexOf(hand)] = (before + n / 2) / TOTAL_COMBOS;
    before += n;
  }
  return out;
}

/** For all-ins, where only the showdown counts. */
export const ALL_IN_RANK = percentiles(ALL_IN_ORDER);

/** For deeper stacks: the hands the app's own charts play most often come first, so suited and connected hands move up. */
let playable: { order: number[]; rank: Float64Array } | undefined;
export function playability(): { order: readonly number[]; rank: Float64Array } {
  if (!playable) {
    const score = ALL_HANDS.map((hand, i) => {
      const opens = ['UTG', 'HJ', 'CO', 'BTN', 'SB'].reduce((sum, p) => sum + getRange(`RFI:${p}`)[hand].raise, 0);
      const defends = ['UTG', 'BTN', 'SB'].reduce((sum, p) => sum + 100 - getRange(`bbDefense:BB:${p}`)[hand].fold, 0);
      return opens + defends / 2 - ALL_IN_RANK[i] * 200;
    });
    const order = ALL_HANDS.map((_, i) => i).sort((a, b) => score[b] - score[a]);
    playable = { order, rank: percentiles(order.map((i) => ALL_HANDS[i])) };
  }
  return playable;
}

export const COMBO_COUNT = Float64Array.from(ALL_HANDS, combos);

/** Share of all hands in a table of chances per class. */
export function widthOf(chances: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < 169; i++) sum += chances[i] * COMBO_COUNT[i];
  return sum / TOTAL_COMBOS;
}

/** A range from a chance per class, without the dead cards. */
export function rangeFrom(chances: ArrayLike<number>, dead: readonly CardId[]): RangeArrays {
  const a = new Uint8Array(COMBOS.length);
  const b = new Uint8Array(COMBOS.length);
  const weight = new Float64Array(COMBOS.length);
  let n = 0;
  for (const [x, y, hand] of COMBOS) {
    if (chances[hand] <= 0 || dead.includes(x) || dead.includes(y)) continue;
    a[n] = x;
    b[n] = y;
    weight[n++] = chances[hand];
  }
  return { n, a: a.subarray(0, n), b: b.subarray(0, n), weight: weight.subarray(0, n) };
}

/** Chances per class for "the best `width` of hands", with a soft edge. */
export const topHands = (rank: Float64Array, width: number): Float64Array => rank.map((r) => 1 / (1 + Math.exp((r - width) / 0.012)));
