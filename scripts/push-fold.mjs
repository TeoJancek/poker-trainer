/**
 * Makes src/live/pushFoldData.ts: approximate chip-EV Nash ranges for shoving or folding with a short stack.
 * Run: node scripts/push-fold.mjs (about a minute; needs a Node version that runs TypeScript files).
 *
 * Model: everyone has the same stack, blinds 0.5/1, no antes. The first player in goes all-in or folds; each player
 * behind calls or folds, and once somebody calls the rest fold (overcalls are ignored). Solved with fictitious play
 * on the 169 starting hands, with card removal between the two hands. Tournament payouts are not part of it.
 */
import { writeFileSync } from 'node:fs';
import { evaluate7 } from '../src/engine/evaluator.ts';
import { ALL_HANDS, RANKS, SUITS, combos, parseHandClass } from '../src/poker/cards.ts';

const N = ALL_HANDS.length;
const SAMPLES = 6000;
const ROUNDS = 600;
const STEP = 0.5;
const MAX = 20;
const STACKS = Array.from({ length: (MAX - 1) / STEP + 1 }, (_, i) => 1 + i * STEP);

let seed = 20261225;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const id = (rank, s) => (12 - RANKS.indexOf(rank)) * 4 + s;
const combosOf = ALL_HANDS.map((hand) => {
  const { high, low, pair, suited } = parseHandClass(hand);
  const out = [];
  for (let i = 0; i < SUITS.length; i++) for (let j = 0; j < SUITS.length; j++) if (pair ? i < j : suited ? i === j : i !== j) out.push([id(high, i), id(low, j)]);
  return out;
});

// ───────────── All-in equity and card removal, hand against hand ─────────────

const equity = Array.from({ length: N }, () => new Float64Array(N));
/** Pairs of combos of the two hands that don't share a card. */
const pairs = Array.from({ length: N }, () => new Float64Array(N));
const used = new Int32Array(52).fill(-1);
let stamp = 0;
for (let h = 0; h < N; h++) {
  for (let v = h; v < N; v++) {
    const deals = [];
    for (const [a, b] of combosOf[h]) for (const [x, y] of combosOf[v]) if (a !== x && a !== y && b !== x && b !== y) deals.push([a, b, x, y]);
    pairs[h][v] = pairs[v][h] = deals.length;
    if (!deals.length) continue;
    let won = 0;
    for (let n = 0; n < SAMPLES; n++) {
      const [a, b, x, y] = deals[n % deals.length];
      stamp++;
      used[a] = used[b] = used[x] = used[y] = stamp;
      const board = [0, 0, 0, 0, 0];
      for (let i = 0; i < 5; i++) {
        let c;
        do c = Math.floor(random() * 52);
        while (used[c] === stamp);
        used[c] = stamp;
        board[i] = c;
      }
      const mine = evaluate7(a, b, ...board);
      const theirs = evaluate7(x, y, ...board);
      won += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
    }
    equity[h][v] = h === v ? 0.5 : won / SAMPLES;
    equity[v][h] = 1 - equity[h][v];
  }
}

const count = ALL_HANDS.map(combos);
/** Chance that a player holds hand v when we hold h. */
const deal = equity.map((_, h) => Float64Array.from({ length: N }, (_, v) => pairs[h][v] / count[h] / 1225));

// ───────────── Nash ─────────────

/** Chips already posted per caller, in the order they act: the ones without a blind, small blind, big blind. */
const postedBy = (behind) => Array.from({ length: behind }, (_, i) => (i === behind - 1 ? 1 : i === behind - 2 ? 0.5 : 0));

/** Gain in bb over folding, per hand: shoving, and calling per player behind. */
function solve(behind, stack) {
  const posted = postedBy(behind);
  const shove = new Float64Array(N).fill(0.5);
  const calls = posted.map(() => new Float64Array(N).fill(0.3));
  const gain = new Float64Array(N);
  const callGain = posted.map(() => new Float64Array(N));
  // With only the big blind left, the shover is the small blind and already has half a blind in.
  const shoverPosted = behind === 1 ? 0.5 : 0;
  for (let round = 1; round <= ROUNDS; round++) {
    const rate = 1 / (round + 1);
    for (let h = 0; h < N; h++) {
      let left = 1;
      let ev = 0;
      posted.forEach((own, j) => {
        let p = 0;
        let win = 0;
        for (let v = 0; v < N; v++) {
          const w = deal[h][v] * calls[j][v];
          p += w;
          win += w * equity[h][v];
        }
        const pot = 2 * stack + 1.5 - own - shoverPosted;
        ev += left * (win * pot - p * (stack - shoverPosted));
        left *= 1 - p;
      });
      gain[h] = ev + left * 1.5;
    }
    posted.forEach((own, j) => {
      const pot = 2 * stack + 1.5 - own - shoverPosted;
      for (let h = 0; h < N; h++) {
        let p = 0;
        let win = 0;
        for (let v = 0; v < N; v++) {
          const w = deal[h][v] * shove[v];
          p += w;
          win += w * equity[h][v];
        }
        callGain[j][h] = p > 0 ? (win / p) * pot - (stack - own) : 0;
      }
    });
    for (let h = 0; h < N; h++) {
      shove[h] += ((gain[h] > 0 ? 1 : 0) - shove[h]) * rate;
      calls.forEach((c, j) => (c[h] += ((callGain[j][h] > 0 ? 1 : 0) - c[h]) * rate));
    }
  }
  return { gain: [...gain], callGain: callGain.map((g) => [...g]), shove, calls };
}

/** The stack up to which a hand plays, chosen so that the stacks on the wrong side of it cost the least. 0 = never. */
function limit(gains) {
  let best = 0;
  let bestSum = 0;
  let sum = 0;
  gains.forEach((g, i) => {
    sum += g;
    if (sum > bestSum) [best, bestSum] = [STACKS[i], sum];
  });
  return best;
}

const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const encode = (limits) => limits.map((x) => CODE[x / STEP]).join('');
const width = (range) => ((100 * range.reduce((s, x, h) => s + x * count[h], 0)) / 1326).toFixed(1);

const shoveTables = [];
const callTables = [];
for (let behind = 1; behind <= 5; behind++) {
  const solved = STACKS.map((stack) => solve(behind, stack));
  const shoveLimits = ALL_HANDS.map((_, h) => limit(solved.map((s) => s.gain[h])));
  shoveTables.push(encode(shoveLimits));
  // Players without a blind all have the same price; the first of them stands for all.
  const seats = [...new Set(postedBy(behind))];
  const callLimits = seats.map((own) => ALL_HANDS.map((_, h) => limit(solved.map((s) => s.callGain[postedBy(behind).indexOf(own)][h]))));
  callTables.push([callLimits[callLimits.length - 1], callLimits[callLimits.length - 2], callLimits[callLimits.length - 3]].map((t) => (t ? encode(t) : null)));
  for (const stack of [3, 5, 8, 10, 12, 15, 20]) {
    const s = solved[STACKS.indexOf(stack)];
    const table = (limits) => width(limits.map((l) => (l >= stack ? 1 : 0)));
    console.log(`${behind} behind, ${stack}bb: shove ${width([...s.shove])}% (table ${table(shoveLimits)}%), calls ${s.calls.map((c) => width([...c])).join(' / ')} (tables ${callLimits.map(table).join(' / ')})`);
  }
}

const quote = (s) => (s ? `'${s}'` : 'null');
writeFileSync(
  new URL('../src/live/pushFoldData.ts', import.meta.url),
  `/**
 * GENERATED by scripts/push-fold.mjs. Approximate chip-EV Nash ranges for shoving or folding: equal stacks, blinds
 * 0.5/1, no antes, at most one caller. Payouts (ICM) are not part of it.
 *
 * Per table one letter per starting hand, in the order of ALL_HANDS: the largest stack the hand plays, in half big
 * blinds from A = 0 (never) to o = ${MAX}bb (that or more).
 */

/** Going all-in first in, by the number of players still to act minus 1. */
export const SHOVE_LIMITS: readonly string[] = [
${shoveTables.map((t) => `  ${quote(t)},`).join('\n')}
];

/** Calling that all-in, by the shover's players to act minus 1: from the big blind, the small blind, or without a blind. */
export const CALL_LIMITS: readonly (readonly [string, string | null, string | null])[] = [
${callTables.map((row) => `  [\n${row.map((t) => `    ${quote(t)},`).join('\n')}\n  ],`).join('\n')}
];
`,
);
