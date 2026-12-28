/** Shared by nash10.mjs and short-ranges.mjs: starting hands as cards, seeded dealing, and writing a range down. */
import { ALL_HANDS, RANKS, SUITS, combos, parseHandClass } from '../src/poker/cards.ts';

export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const id = (rank, s) => (12 - RANKS.indexOf(rank)) * 4 + s;
/** The combos of each hand class, as pairs of card ids. */
export const combosOf = ALL_HANDS.map((hand) => {
  const { high, low, pair, suited } = parseHandClass(hand);
  const out = [];
  for (let i = 0; i < SUITS.length; i++) for (let j = 0; j < SUITS.length; j++) if (pair ? i < j : suited ? i === j : i !== j) out.push([id(high, i), id(low, j)]);
  return out;
});

const used = new Int32Array(52).fill(-1);
let stamp = 0;
/** Five random board cards that aren't in anybody's hand. */
export function runout(random, ...dead) {
  stamp++;
  for (const c of dead) used[c] = stamp;
  const board = [];
  while (board.length < 5) {
    const c = Math.floor(random() * 52);
    if (used[c] === stamp) continue;
    used[c] = stamp;
    board.push(c);
  }
  return board;
}

/** A range (0..1 per hand class) as a percentage of all hands. */
export const width = (range) => ((100 * range.reduce((s, x, h) => s + x * combos(ALL_HANDS[h]), 0)) / 1326).toFixed(1);

/** Whole steps of 5%; nearly always and nearly never become always and never. */
const rounded = (x) => (x >= 0.95 ? 100 : x <= 0.05 ? 0 : Math.round(x * 20) * 5);

/** Writes a range the short way: "55+, A2s+, KTo+, Q9s:40". */
export function notation(range) {
  const at = (hand) => rounded(range[ALL_HANDS.indexOf(hand)]);
  const tokens = [];
  /** `hands` from strongest to weakest; runs with one frequency become one token. */
  const runs = (hands) => {
    for (let a = 0; a < hands.length; ) {
      const f = at(hands[a]);
      let b = a;
      while (b + 1 < hands.length && at(hands[b + 1]) === f) b++;
      if (f > 0) tokens.push(`${a === b ? hands[a] : a === 0 ? `${hands[b]}+` : `${hands[a]}-${hands[b]}`}${f < 100 ? `:${f}` : ''}`);
      a = b + 1;
    }
  };
  runs(RANKS.map((r) => r + r));
  for (const suit of ['s', 'o']) RANKS.forEach((high, i) => runs(RANKS.slice(i + 1).map((low) => high + low + suit)));
  return tokens.join(', ');
}
