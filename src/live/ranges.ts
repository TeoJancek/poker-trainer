/**
 * What everyone at the table can still hold after the action so far.
 *
 * Before the flop: the app's charts, adjusted for style (preflopRanges.ts). After it: every bet, check, call and
 * raise narrows a range with the model of the postflop drills (postflop/villain.ts), again adjusted for style.
 * With more than two players each range is measured against all the other ones together.
 */
import type { BotStyle, TableView } from '../bots/types';
import { evaluate, evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import { seedFrom, seededRng } from '../postflop/random';
import { readBoard } from '../postflop/reading';
import { pickRunouts, type RangeArrays, type RangeStrength } from '../postflop/strength';
import type { PostflopStreet, WeightedCombo } from '../postflop/types';
import { betWeights, checkWeights, defend, type Place } from '../postflop/villain';
import { COMBO_A, COMBO_B, COMBO_CLASS, COMBO_COUNT } from './hands';
import { preflopRanges } from './preflopRanges';

/** How styles differ after the flop. `call`: how many hands continue compared with a balanced player, before the river
 *  and on it (nearly everybody folds too many rivers; measured from bots playing each other). `raise`: how often the good ones raise.
 *  `bluff`: how often weak and medium hands bet or raise, before the river and on it (people and bots bluff rivers far
 *  less than a balanced player). `trap`: how much a check says (0 = nothing, 1 = like the drills). */
const STYLE: Record<BotStyle | 'human', { call: readonly [number, number]; raise: number; bluff: readonly [number, number]; trap: number }> = {
  human: { call: [1, 0.9], raise: 1, bluff: [1, 0.85], trap: 1 },
  nit: { call: [0.85, 0.6], raise: 0.7, bluff: [0.25, 0.08], trap: 0.8 },
  tag: { call: [0.98, 0.62], raise: 1, bluff: [0.65, 0.4], trap: 1 },
  lag: { call: [1.05, 0.65], raise: 1.4, bluff: [1, 0.65], trap: 1.15 },
  station: { call: [1.5, 1.25], raise: 0.35, bluff: [0.15, 0.03], trap: 0.5 },
};
const onStreet = (pair: readonly [number, number], street: PostflopStreet) => pair[street === 'river' ? 1 : 0];

const FLOOR = 0.02;
/** Combos this much rarer than the most likely ones are left out. */
const CUT = 1 / 400;
const RUNOUTS: Record<PostflopStreet, number> = { flop: 49, turn: 24, river: 1 };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ───────────── Strength against several ranges ─────────────

/** All combos from weakest to strongest on a finished (or the current) board. */
interface Ranking {
  combos: Uint16Array;
  values: Int32Array;
}

function rank(board: readonly CardId[]): Ranking {
  const keys = new Float64Array(COMBO_COUNT);
  let n = 0;
  const [a, b, c, d, e] = board;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const x = COMBO_A[i];
    const y = COMBO_B[i];
    if (board.includes(x) || board.includes(y)) continue;
    keys[n++] = (board.length === 5 ? evaluate7(x, y, a, b, c, d, e) : evaluate([x, y, ...board])) * 2048 + i;
  }
  const sorted = keys.subarray(0, n).sort();
  return { combos: Uint16Array.from(sorted, (k) => k % 2048), values: Int32Array.from(sorted, (k) => Math.floor(k / 2048)) };
}

interface BoardRankings {
  now: Ranking;
  runouts: Ranking[];
}
const boards = new Map<string, BoardRankings>();

/** Sorting is the slow part, so the last few boards are kept: every decision of a hand uses them again. */
function rankings(board: readonly CardId[]): BoardRankings {
  const key = board.join();
  let found = boards.get(key);
  if (!found) {
    const now = rank(board);
    const street = streetOf(board);
    found = { now, runouts: street === 'river' ? [now] : pickRunouts(board, [], RUNOUTS[street], seededRng(seedFrom(key))).map((r) => rank([...board, ...r])) };
    if (boards.size >= 12) boards.clear();
    boards.set(key, found);
  }
  return found;
}

const streetOf = (board: readonly CardId[]): PostflopStreet => (board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river');

/** Adds the share of `theirs` that every combo beats (ties half) to `sum`. */
function addShares({ combos, values }: Ranking, theirs: Float64Array, sum: Float64Array, seen?: Uint8Array): void {
  let total = 0;
  for (const c of combos) total += theirs[c];
  if (total <= 0) return;
  let below = 0;
  for (let i = 0; i < combos.length; ) {
    let tied = 0;
    let end = i;
    while (end < combos.length && values[end] === values[i]) tied += theirs[combos[end++]];
    const share = (below + tied / 2) / total;
    for (; i < end; i++) {
      sum[combos[i]] += share;
      if (seen) seen[combos[i]]++;
    }
    below += tied;
  }
}

/** A range as weights per combo, together with the combos that are in it. */
interface Holding {
  weights: Float64Array;
  /** Where each entry of `arrays` sits in `weights`. */
  index: Uint16Array;
  arrays: RangeArrays;
}

/** The strength of a range against `theirs` (weights per combo). */
function strengthOf(holding: Holding, theirs: Float64Array, board: readonly CardId[]): RangeStrength {
  const { now, runouts } = rankings(board);
  const sum = new Float64Array(COMBO_COUNT);
  const seen = new Uint8Array(COMBO_COUNT);
  for (const r of runouts) addShares(r, theirs, sum, seen);
  const { index, arrays } = holding;
  const equity = Float64Array.from(index, (c) => (seen[c] ? sum[c] / seen[c] : 0));
  let made = equity;
  if (board.length < 5) {
    const beats = new Float64Array(COMBO_COUNT);
    addShares(now, theirs, beats);
    made = Float64Array.from(index, (c) => beats[c]);
  }
  let won = 0;
  let total = 0;
  for (let i = 0; i < arrays.n; i++) {
    won += equity[i] * arrays.weight[i];
    total += arrays.weight[i];
  }
  return { equity, made, average: total ? won / total : 0.5 };
}

// ───────────── The table ─────────────

export interface TableReading {
  /** Per seat; null when folded. */
  ranges: (RangeArrays | null)[];
  /** Per seat, against everyone else still in on the current board; null when folded or before the flop. */
  strengths: () => (RangeStrength | null)[];
}

/** How a player of this style answers a bet: the model of the drills with a moved price. `others` = opponents of the bettor. */
export function styledDefence(range: RangeArrays, strength: RangeStrength, place: Place, risk: number, pot: number, style: BotStyle | null, others: number): { continues: Float64Array; raising: Float64Array } {
  const s = STYLE[style ?? 'human'];
  // With more players behind a bet, each of them has to defend less.
  const wanted = (pot / (pot + risk)) * onStreet(s.call, place.street) * (others > 1 ? 0.8 : 1);
  const price = pot * (1 / clamp(wanted, 0.05, 0.97) - 1);
  const { continues, raises } = defend(range, strength, place, price, pot);
  const bluffs = (i: number) => mix(onStreet(s.bluff, place.street), clamp((strength.equity[i] - 0.45) / 0.25, 0, 1));
  const raising = raises.map((r, i) => Math.min(continues[i], r * s.raise * bluffs(i)));
  return { continues, raising };
}

/** From `weak` at 0 to 1 at 1. */
const mix = (weak: number, x: number) => weak + (1 - weak) * x;

function read(view: TableView): TableReading {
  const { board, seat: viewer, players } = view;
  const preflop = preflopRanges(view);
  const flop = board.slice(0, 3);
  const holdings = players.map((_, seat): Holding | null => {
    const classes = preflop[seat];
    if (!classes || players[seat].folded) return null;
    // The viewer's own cards can't be anywhere else.
    const dead = seat === viewer ? flop : [...flop, ...view.hole];
    const fits = (i: number) => !dead.includes(COMBO_A[i]) && !dead.includes(COMBO_B[i]);
    let most = 0;
    for (let i = 0; i < COMBO_COUNT; i++) if (fits(i)) most = Math.max(most, classes[COMBO_CLASS[i]]);
    const weights = new Float64Array(COMBO_COUNT);
    const index: number[] = [];
    for (let i = 0; i < COMBO_COUNT; i++) {
      if (!fits(i) || classes[COMBO_CLASS[i]] < most * CUT) continue;
      weights[i] = classes[COMBO_CLASS[i]] / most;
      index.push(i);
    }
    return {
      weights,
      index: Uint16Array.from(index),
      arrays: { n: index.length, a: Uint8Array.from(index, (i) => COMBO_A[i]), b: Uint8Array.from(index, (i) => COMBO_B[i]), weight: Float64Array.from(index, (i) => weights[i]) },
    };
  });

  const live = players.map((_, seat) => holdings[seat] !== null);
  /** Everybody else's range in one, each player counting the same. */
  const against = (seat: number): Float64Array => {
    const others = holdings.filter((h, i) => h && i !== seat) as Holding[];
    if (others.length === 1) return others[0].weights;
    const merged = new Float64Array(COMBO_COUNT);
    for (const { weights, arrays } of others) {
      const total = arrays.weight.reduce((a, b) => a + b, 0) || 1;
      for (let i = 0; i < COMBO_COUNT; i++) merged[i] += weights[i] / total;
    }
    return merged;
  };
  const narrow = (holding: Holding, chance: (i: number) => number) => {
    const { arrays, index, weights } = holding;
    let most = 0;
    for (let i = 0; i < arrays.n; i++) if (arrays.weight[i] > 0) most = Math.max(most, (arrays.weight[i] *= clamp(chance(i), FLOOR, 1)));
    for (let i = 0; i < arrays.n; i++) weights[index[i]] = arrays.weight[i] = most > 0 ? arrays.weight[i] / most : 1;
  };

  const bets = players.map(() => 0);
  let pot = 0;
  let street: PostflopStreet | null = null;
  let cards: CardId[] = [];
  let place: Place = { street: 'flop', wetness: 'dry' };
  /** Who bet last on the street before; -1 when it was checked through. */
  let leader = -1;
  let bettor = -1;
  const acted = new Set<number>();
  /** All-in since an earlier street: these can't take the lead any more. */
  const done = new Set<number>();
  const wentAllIn = new Set<number>();
  const cache = new Map<number, RangeStrength>();
  const strength = (seat: number) => {
    let found = cache.get(seat);
    if (!found) cache.set(seat, (found = strengthOf(holdings[seat]!, against(seat), cards)));
    return found;
  };

  for (const e of view.events) {
    if (e.type === 'post') {
      pot += e.amount;
      if (e.kind !== 'ante') bets[e.seat] = e.amount;
    } else if (e.type === 'street') {
      cards = [...cards, ...e.cards];
      street = e.street;
      place = { street, wetness: readBoard(cards).wetness };
      leader = bettor;
      bettor = -1;
      bets.fill(0);
      for (const seat of wentAllIn) done.add(seat);
      acted.clear();
      cache.clear();
      if (street === 'flop') continue;
      const [card] = e.cards;
      for (const h of holdings) {
        if (!h) continue;
        let left = 0;
        for (let i = 0; i < h.arrays.n; i++) {
          if (h.arrays.a[i] === card || h.arrays.b[i] === card) h.weights[h.index[i]] = h.arrays.weight[i] = 0;
          left += h.arrays.weight[i];
        }
        // Every combo they could have contained that card: start over with all the others.
        if (left <= 0) refill(h, viewer === holdings.indexOf(h) ? cards : [...cards, ...view.hole]);
      }
    } else if (e.type === 'action') {
      const facing = Math.max(...bets) - bets[e.seat];
      const own = bets[e.seat];
      const before = pot;
      pot += e.added;
      bets[e.seat] = e.to;
      if (e.allIn) wentAllIn.add(e.seat);
      if (e.action === 'raise' || e.action === 'bet') bettor = e.seat;
      const holding = holdings[e.seat];
      if (!holding || e.action === 'fold' || !street) {
        acted.add(e.seat);
        continue;
      }
      const style = view.styles[e.seat];
      const s = STYLE[style ?? 'human'];
      const others = live.filter(Boolean).length - 1;
      if (e.action === 'check') {
        // Checking to the player who has the lead says nothing.
        if (leader >= 0 && leader !== e.seat && live[leader] && !acted.has(leader) && !done.has(leader)) {
          acted.add(e.seat);
          continue;
        }
        const checks = checkWeights(holding.arrays, strength(e.seat), place);
        narrow(holding, (i) => 1 - s.trap * (1 - checks[i]));
      } else if (facing > 0) {
        // What the bettor risked and what was there to win for them, as far as this player can match it.
        const theirs = Math.max(...bets.filter((_, i) => i !== e.seat));
        const risk = Math.max(1, Math.min(theirs, own + e.added + players[e.seat].stack));
        const dead = Math.max(1, before - theirs);
        const mine = strength(e.seat);
        const { continues, raising } = styledDefence(holding.arrays, mine, place, risk, dead, style, others);
        if (e.action === 'raise') narrow(holding, (i) => raising[i]);
        // An all-in call can't raise any more, so the best hands are still there.
        else narrow(holding, (i) => (e.allIn ? continues[i] : continues[i] - 0.9 * raising[i]));
      } else {
        const mine = strength(e.seat);
        const chances = betWeights(holding.arrays, mine, place, clamp(e.to / Math.max(1, before), 0.2, 2.5));
        narrow(holding, (i) => chances[i] * mix(onStreet(s.bluff, place.street), clamp((mine.equity[i] - 0.4) / 0.25, 0, 1)));
      }
      acted.add(e.seat);
    }
  }

  return {
    ranges: holdings.map((h) => h && h.arrays),
    strengths: () => {
      cache.clear();
      return holdings.map((h, seat) => (h && street ? strength(seat) : null));
    },
  };
}

/** Puts every combo without a dead card back in, equally likely. */
function refill(h: Holding, dead: readonly CardId[]): void {
  const index: number[] = [];
  for (let i = 0; i < COMBO_COUNT; i++) if (!dead.includes(COMBO_A[i]) && !dead.includes(COMBO_B[i])) index.push(i);
  h.weights.fill(0);
  for (const i of index) h.weights[i] = 1;
  h.index = Uint16Array.from(index);
  h.arrays = { n: index.length, a: Uint8Array.from(index, (i) => COMBO_A[i]), b: Uint8Array.from(index, (i) => COMBO_B[i]), weight: new Float64Array(index.length).fill(1) };
}

let last: { key: string; reading: TableReading } | undefined;

/** The ranges as arrays, for the coach. The last view is remembered. */
export function readTable(view: TableView): TableReading {
  const key = JSON.stringify([view.seat, view.hole, view.styles, view.button, view.bigBlind, view.players.map((p) => p.stack), view.events]);
  if (last?.key !== key) last = { key, reading: read(view) };
  return last.reading;
}

/**
 * What everyone can still hold, judging by their actions so far; null for players who folded.
 * The viewer's own cards are removed from the other ranges. The viewer's entry is their range as others see it.
 * The most likely combos have weight 1.
 */
export function readRanges(view: TableView): (WeightedCombo[] | null)[] {
  return readTable(view).ranges.map((range) => {
    if (!range) return null;
    const out: WeightedCombo[] = [];
    for (let i = 0; i < range.n; i++) if (range.weight[i] > CUT) out.push({ cards: [range.a[i], range.b[i]], weight: range.weight[i] });
    return out;
  });
}
