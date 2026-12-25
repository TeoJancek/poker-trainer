/**
 * Scores every combo of two ranges against the other range on a board, fast enough to do on each
 * street of a question: deal a set of runouts, sort both ranges on each, read off the percentiles.
 * Blockers between the two ranges are ignored here (well under 1 point); hero's real hand is always compared exactly.
 */
import { evaluate, evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import type { WeightedCombo } from './types';

/** A range as flat arrays. Weights change as the hand goes on, the combos stay. */
export interface RangeArrays {
  n: number;
  a: Uint8Array;
  b: Uint8Array;
  weight: Float64Array;
}

export function toArrays(range: readonly WeightedCombo[]): RangeArrays {
  return {
    n: range.length,
    a: Uint8Array.from(range, (c) => c.cards[0]),
    b: Uint8Array.from(range, (c) => c.cards[1]),
    weight: Float64Array.from(range, (c) => c.weight),
  };
}

export interface RangeStrength {
  /** Equity of each combo against the other range, draws included (0..1). */
  equity: Float64Array;
  /** Share of the other range each combo beats right now (0..1). */
  made: Float64Array;
  /** The whole range's equity (0..1). */
  average: number;
}

/**
 * Runouts to average over, as the missing board cards. Turn cards are spread evenly over the deck, so a
 * small set already gives steady numbers. The river needs none, the turn gets every river card up to `count`.
 */
export function pickRunouts(board: readonly CardId[], dead: readonly CardId[], count: number, random: RandomFn): CardId[][] {
  if (board.length === 5) return [[]];
  const live: CardId[] = [];
  for (let c = 0; c < 52; c++) if (!board.includes(c) && !dead.includes(c)) live.push(c);
  for (let i = live.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [live[i], live[j]] = [live[j], live[i]];
  }
  if (board.length === 4) return live.slice(0, count).map((c) => [c]);
  const out: CardId[][] = [];
  for (let n = 0; n < count; n++) {
    const i = n % live.length;
    // A different partner every time round, so no runout comes up twice until 24 rounds.
    const j = (i + 1 + Math.floor(n / live.length)) % live.length;
    out.push([live[i], live[j]]);
  }
  return out;
}

/** Sort key: hand value first, combo index in the low 11 bits (a range has at most 1326 combos). */
const INDEX_SPAN = 2048;

/** Adds each combo's share of the other range beaten (ties half) to `sum`, for one finished board. */
function addShares(mine: Float64Array, theirs: Float64Array, theirWeights: Float64Array, sum: Float64Array): void {
  let total = 0;
  for (const key of theirs) total += theirWeights[key % INDEX_SPAN];
  if (total <= 0) return;
  let below = 0;
  let next = 0;
  let level = -1;
  let tied = 0;
  for (const key of mine) {
    const index = key % INDEX_SPAN;
    const value = (key - index) / INDEX_SPAN;
    if (value !== level) {
      below += tied;
      tied = 0;
      level = value;
      while (next < theirs.length && theirs[next] < value * INDEX_SPAN) below += theirWeights[theirs[next++] % INDEX_SPAN];
      while (next < theirs.length && theirs[next] < (value + 1) * INDEX_SPAN) tied += theirWeights[theirs[next++] % INDEX_SPAN];
    }
    sum[index] += (below + tied / 2) / total;
  }
}

function sortedKeys(range: RangeArrays, board: readonly CardId[], buffer: Float64Array, counts?: Float64Array): Float64Array {
  const five = board.length === 5;
  let n = 0;
  for (let i = 0; i < range.n; i++) {
    const x = range.a[i];
    const y = range.b[i];
    if (range.weight[i] <= 0 || board.includes(x) || board.includes(y)) continue;
    const value = five ? evaluate7(x, y, board[0], board[1], board[2], board[3], board[4]) : evaluate([x, y, ...board]);
    buffer[n++] = value * INDEX_SPAN + i;
    if (counts) counts[i]++;
  }
  return buffer.subarray(0, n).sort();
}

/** Both ranges against each other. Combos that contain a board card get equity 0. */
export function compareRanges(board: readonly CardId[], left: RangeArrays, right: RangeArrays, runouts: readonly CardId[][]): [RangeStrength, RangeStrength] {
  const buffers = [new Float64Array(left.n), new Float64Array(right.n)];
  const counts = [new Float64Array(left.n), new Float64Array(right.n)];
  const equity = [new Float64Array(left.n), new Float64Array(right.n)];
  const made = [new Float64Array(left.n), new Float64Array(right.n)];
  for (const runout of runouts) {
    const full = [...board, ...runout];
    const l = sortedKeys(left, full, buffers[0], counts[0]);
    const r = sortedKeys(right, full, buffers[1], counts[1]);
    addShares(l, r, right.weight, equity[0]);
    addShares(r, l, left.weight, equity[1]);
  }
  if (board.length < 5) {
    const l = sortedKeys(left, board, buffers[0]);
    const r = sortedKeys(right, board, buffers[1]);
    addShares(l, r, right.weight, made[0]);
    addShares(r, l, left.weight, made[1]);
  }
  const finish = (side: 0 | 1, range: RangeArrays): RangeStrength => {
    const eq = equity[side];
    let sum = 0;
    let total = 0;
    for (let i = 0; i < range.n; i++) {
      if (!counts[side][i]) continue;
      eq[i] /= counts[side][i];
      sum += eq[i] * range.weight[i];
      total += range.weight[i];
    }
    return { equity: eq, made: board.length === 5 ? eq : made[side], average: total ? sum / total : 0.5 };
  };
  return [finish(0, left), finish(1, right)];
}
