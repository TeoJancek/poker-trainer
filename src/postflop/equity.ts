/**
 * Equity calculator. Counts every runout when that is cheap (always on the turn and river, and on the
 * flop against a small range), otherwise a seeded Monte Carlo simulation: same request, same answer.
 */
import { evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import { seededRng } from './random';
import { removeDead } from './ranges';
import type { EquityRequest, EquityResult, WeightedCombo } from './types';

/** About ±0.7 percentage points (95%). */
export const DEFAULT_SAMPLES = 20_000;
/** Up to this many showdowns are counted one by one instead of sampled. */
const EXACT_LIMIT = 60_000;

const DECK: readonly CardId[] = Array.from({ length: 52 }, (_, i) => i);
/** Number of runouts left for two known hands, by board cards to come. */
const RUNOUTS = [1, 44, 990, Infinity, Infinity, 1_712_304];

/** Hero's equity against a range. Works on any board, including none ([] = preflop). */
export function computeEquity({ hole, board, range, samples = DEFAULT_SAMPLES, seed }: EquityRequest): EquityResult {
  const combos = removeDead(range, [...hole, ...board]).filter((c) => c.weight > 0);
  // Nothing to compare against (every combo is blocked).
  if (!combos.length) return { equity: 0.5, samples: 0, exact: false };
  const showdowns = combos.length * RUNOUTS[5 - board.length];
  if (board.length >= 4 || showdowns <= Math.max(EXACT_LIMIT, samples)) return enumerate(hole, board, combos);
  return simulate(hole, board, combos, Math.max(1, samples), seed);
}

function enumerate(hole: [CardId, CardId], board: CardId[], combos: WeightedCombo[]): EquityResult {
  const live = DECK.filter((c) => !hole.includes(c) && !board.includes(c));
  let won = 0;
  let total = 0;
  let count = 0;
  const showdown = (b: readonly CardId[]) => {
    const mine = evaluate7(hole[0], hole[1], b[0], b[1], b[2], b[3], b[4]);
    for (const { cards, weight } of combos) {
      const [x, y] = cards;
      if (x === b[3] || y === b[3] || x === b[4] || y === b[4]) continue;
      const theirs = evaluate7(x, y, b[0], b[1], b[2], b[3], b[4]);
      if (mine > theirs) won += weight;
      else if (mine === theirs) won += weight / 2;
      total += weight;
      count++;
    }
  };
  if (board.length === 5) showdown(board);
  else if (board.length === 4) for (const c of live) showdown([...board, c]);
  else for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) showdown([...board, live[i], live[j]]);
  return { equity: won / total, samples: count, exact: true };
}

/** Picks combos in proportion to their weight. */
function weightedPicker(combos: readonly WeightedCombo[], random: () => number): () => [CardId, CardId] {
  const cumulative = new Float64Array(combos.length);
  let sum = 0;
  combos.forEach((c, i) => (cumulative[i] = sum += c.weight));
  return () => {
    const target = random() * sum;
    let lo = 0;
    let hi = combos.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > target) hi = mid;
      else lo = mid + 1;
    }
    return combos[lo].cards;
  };
}

function simulate(hole: [CardId, CardId], board: CardId[], combos: WeightedCombo[], samples: number, seed: number): EquityResult {
  const random = seededRng(seed);
  const pick = weightedPicker(combos, random);
  const b = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  const usedAt = new Int32Array(52).fill(-1);
  let won = 0;
  for (let n = 0; n < samples; n++) {
    const [x, y] = pick();
    for (const c of hole) usedAt[c] = n;
    for (const c of board) usedAt[c] = n;
    usedAt[x] = usedAt[y] = n;
    for (let i = board.length; i < 5; i++) {
      let c: number;
      do c = Math.floor(random() * 52);
      while (usedAt[c] === n);
      usedAt[c] = n;
      b[i] = c;
    }
    const mine = evaluate7(hole[0], hole[1], b[0], b[1], b[2], b[3], b[4]);
    const theirs = evaluate7(x, y, b[0], b[1], b[2], b[3], b[4]);
    won += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
  }
  return { equity: won / samples, samples, exact: false };
}

/** Range against range: how much of the pot range `a` would win on average (board advantage). */
export function rangeEquity(a: readonly WeightedCombo[], b: readonly WeightedCombo[], board: readonly CardId[], seed: number, samples = DEFAULT_SAMPLES): number {
  const left = removeDead(a, board);
  const right = removeDead(b, board);
  if (!left.length || !right.length) return 0.5;
  const random = seededRng(seed);
  const pickLeft = weightedPicker(left, random);
  const pickRight = weightedPicker(right, random);
  const cards = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  let won = 0;
  let count = 0;
  for (let n = 0; n < samples; n++) {
    const [p, q] = pickLeft();
    const [x, y] = pickRight();
    if (p === x || p === y || q === x || q === y) continue;
    const used = new Set<CardId>([...board, p, q, x, y]);
    for (let i = board.length; i < 5; i++) {
      let c: number;
      do c = Math.floor(random() * 52);
      while (used.has(c));
      used.add(c);
      cards[i] = c;
    }
    const mine = evaluate7(p, q, cards[0], cards[1], cards[2], cards[3], cards[4]);
    const theirs = evaluate7(x, y, cards[0], cards[1], cards[2], cards[3], cards[4]);
    won += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
    count++;
  }
  return count ? won / count : 0.5;
}
