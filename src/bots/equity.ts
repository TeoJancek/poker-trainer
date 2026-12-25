/** Plays a hand out many times against one or more ranges. */
import { evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { seededRng } from '../postflop/random';
import type { RangeArrays } from '../postflop/strength';

export interface Rival {
  range: RangeArrays;
  /** Chance per combo to stay in; missing = always. */
  stays?: Float64Array;
}

export interface PlayOut {
  /** Chance that everyone folds. */
  folds: number;
  /** Share of the pot won when somebody stays (ties split). */
  equity: number;
  /** Average number of players who stay, when somebody does. */
  callers: number;
}

function picker(range: RangeArrays, random: RandomFn): () => number {
  const sums = new Float64Array(range.n);
  let total = 0;
  for (let i = 0; i < range.n; i++) sums[i] = total += range.weight[i];
  return () => {
    const target = random() * total;
    let lo = 0;
    let hi = range.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sums[mid] > target) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
}

export function playOut(hole: readonly [CardId, CardId], board: readonly CardId[], rivals: readonly Rival[], samples: number, seedSource: RandomFn): PlayOut {
  // One number from the caller's source, then a fast generator of our own.
  const random = seededRng(Math.floor(seedSource() * 2 ** 32));
  const pick = rivals.map((r) => picker(r.range, random));
  const usedAt = new Int32Array(52).fill(-1);
  const b = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  const staying = new Int32Array(rivals.length);
  let rounds = 0;
  let folds = 0;
  let won = 0;
  let callers = 0;
  for (let n = 0; n < samples; n++) {
    usedAt[hole[0]] = usedAt[hole[1]] = n;
    for (let i = 0; i < board.length; i++) usedAt[board[i]] = n;
    let clash = false;
    let count = 0;
    for (let r = 0; r < rivals.length; r++) {
      const { range, stays } = rivals[r];
      const i = pick[r]();
      const x = range.a[i];
      const y = range.b[i];
      if (usedAt[x] === n || usedAt[y] === n) {
        clash = true;
        break;
      }
      usedAt[x] = usedAt[y] = n;
      staying[r] = !stays || stays[i] >= 1 || random() < stays[i] ? i : -1;
      if (staying[r] >= 0) count++;
    }
    if (clash) continue;
    rounds++;
    if (!count) {
      folds++;
      continue;
    }
    callers += count;
    for (let i = board.length; i < 5; i++) {
      let c: number;
      do c = Math.floor(random() * 52);
      while (usedAt[c] === n);
      usedAt[c] = n;
      b[i] = c;
    }
    const mine = evaluate7(hole[0], hole[1], b[0], b[1], b[2], b[3], b[4]);
    let share = 1;
    for (let r = 0; r < rivals.length; r++) {
      if (staying[r] < 0) continue;
      const { range } = rivals[r];
      const theirs = evaluate7(range.a[staying[r]], range.b[staying[r]], b[0], b[1], b[2], b[3], b[4]);
      if (theirs > mine) {
        share = 0;
        break;
      }
      if (theirs === mine) share = 1 / (1 / share + 1);
    }
    won += share;
  }
  const contested = rounds - folds;
  return { folds: rounds ? folds / rounds : 0, equity: contested ? won / contested : 0.5, callers: contested ? callers / contested : 0 };
}
