/** Hero against several ranges at once: deals the unknown cards many times and keeps the results, so every option can be priced with the same deals. */
import { evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import type { RangeArrays } from '../postflop/strength';

export interface Deals {
  n: number;
  /** Per opponent and deal: which combo of the range they had, and 2 / 1 / 0 = hero beats, ties or loses to it. */
  combo: Uint16Array[];
  outcome: Uint8Array[];
}

/** Picks combos in proportion to their weight. */
function picker(range: RangeArrays, random: RandomFn): () => number {
  const cumulative = new Float64Array(range.n);
  let sum = 0;
  for (let i = 0; i < range.n; i++) cumulative[i] = sum += range.weight[i];
  return () => {
    const target = random() * sum;
    let lo = 0;
    let hi = range.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > target) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
}

export function dealOut(hole: readonly [CardId, CardId], board: readonly CardId[], ranges: readonly RangeArrays[], samples: number, random: RandomFn): Deals {
  const pick = ranges.map((r) => picker(r, random));
  const combo = ranges.map(() => new Uint16Array(samples));
  const outcome = ranges.map(() => new Uint8Array(samples));
  const used = new Int32Array(52).fill(-1);
  const b = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  for (let n = 0; n < samples; n++) {
    for (const c of hole) used[c] = n;
    for (const c of board) used[c] = n;
    ranges.forEach((r, k) => {
      let i = pick[k]();
      // Two players can't hold the same card. After many tries (tiny ranges that block each other) it's let go.
      for (let tries = 0; tries < 30 && (used[r.a[i]] === n || used[r.b[i]] === n); tries++) i = pick[k]();
      combo[k][n] = i;
      used[r.a[i]] = used[r.b[i]] = n;
    });
    for (let i = board.length; i < 5; i++) {
      let c: number;
      do c = Math.floor(random() * 52);
      while (used[c] === n);
      used[c] = n;
      b[i] = c;
    }
    const mine = evaluate7(hole[0], hole[1], b[0], b[1], b[2], b[3], b[4]);
    ranges.forEach((r, k) => {
      const i = combo[k][n];
      const theirs = evaluate7(r.a[i], r.b[i], b[0], b[1], b[2], b[3], b[4]);
      outcome[k][n] = mine > theirs ? 2 : mine === theirs ? 1 : 0;
    });
  }
  return { n: samples, combo, outcome };
}

/** Hero's share of the pot when everybody stays in. */
export function shareOf(deals: Deals): number {
  let won = 0;
  for (let n = 0; n < deals.n; n++) won += dealShare(deals, n, () => true);
  return won / deals.n;
}

function dealShare({ outcome }: Deals, n: number, stays: (opponent: number) => boolean): number {
  let ties = 1;
  for (let k = 0; k < outcome.length; k++) {
    if (!stays(k)) continue;
    if (outcome[k][n] === 0) return 0;
    if (outcome[k][n] === 1) ties++;
  }
  return 1 / ties;
}

/** How one opponent reacts to a bet. */
export interface Answer {
  /** Chance per combo to call. */
  continues: ArrayLike<number>;
  /** What the call costs them, and what hero has to add for it (less than the bet when they are short). */
  price: number;
  risk: number;
}

export interface BetOutcome {
  /** How often everybody folds. */
  folds: number;
  /** Hero's share of the pot when somebody calls. */
  equityWhenCalled: number;
  /** Chips won on average, relative to folding now. */
  ev: number;
}

/**
 * Prices a bet or raise into `pot`. `real` = how much of the equity turns into chips.
 */
export function priceBet(deals: Deals, answers: readonly Answer[], pot: number, real: number, random: RandomFn): BetOutcome {
  let folds = 0;
  let share = 0;
  let ev = 0;
  const stays = answers.map(() => false);
  for (let n = 0; n < deals.n; n++) {
    let total = pot;
    let risk = 0;
    let called = false;
    for (let k = 0; k < stays.length; k++) {
      stays[k] = random() < answers[k].continues[deals.combo[k][n]];
      if (!stays[k]) continue;
      called = true;
      total += answers[k].price;
      risk = Math.max(risk, answers[k].risk);
    }
    if (!called) {
      folds++;
      ev += pot;
      continue;
    }
    const part = dealShare(deals, n, (k) => stays[k]);
    share += part;
    ev += part * real * (total + risk) - risk;
  }
  const calls = deals.n - folds;
  return { folds: folds / deals.n, equityWhenCalled: calls ? share / calls : 0.5, ev: ev / deals.n };
}
