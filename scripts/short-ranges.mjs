/**
 * Makes src/poker/ranges/shortRanges.ts: the answers to an open with 40, 25 and 15 big blinds, 6-max.
 * Run: node scripts/short-ranges.mjs (under a minute; needs Node 22.15 or newer, which runs TypeScript files).
 *
 * APPROXIMATIONS. The opens (shortOpens.ts) are written by hand and fixed. For every opener and every player behind,
 * this solves the small game that follows with everybody else out of the way: fold, call, 3-bet or all-in, then the
 * opener's answer, then the answer to an all-in over a 3-bet (counterfactual regret minimisation on the 169 hands).
 * All-in equities come from the app's own hand evaluator. What a hand is worth after a call is an ESTIMATE: equity,
 * more of it for suited, connected and high cards, for the player in position and for the one who raised last. The
 * players behind a caller are a fixed small risk. Prizes (ICM) don't count.
 */
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { evaluate7 } from '../src/engine/evaluator.ts';
import { ALL_HANDS, RANKS, combos, parseHandClass } from '../src/poker/cards.ts';
import { combosOf, notation, rng, runout, width } from './hands.mjs';

// The app's own files import each other without an extension.
registerHooks({
  resolve(name, context, next) {
    try {
      return next(name, context);
    } catch (error) {
      if (name.startsWith('.')) return next(`${name}.ts`, context);
      throw error;
    }
  },
});
const { parseRange } = await import('../src/poker/ranges/notation.ts');
const { SHORT_OPENS } = await import('../src/poker/ranges/shortOpens.ts');
const { isInPositionPostflop, POSITIONS } = await import('../src/poker/positions.ts');
const { openSizeAt, threeBetSizeAt } = await import('../src/poker/sizes.ts');

const N = ALL_HANDS.length;
const SAMPLES = 4000;
const ROUNDS = 500;
const count = ALL_HANDS.map(combos);

// ───────────── All-in equity ─────────────

const equity = Array.from({ length: N }, () => new Float64Array(N).fill(0.5));
const deals = Array.from({ length: N }, () => new Float64Array(N));
const random = rng(20261228);
for (let h = 0; h < N; h++) {
  for (let v = h; v < N; v++) {
    const list = [];
    for (const [a, b] of combosOf[h]) for (const [x, y] of combosOf[v]) if (a !== x && a !== y && b !== x && b !== y) list.push([a, b, x, y]);
    deals[h][v] = deals[v][h] = list.length;
    if (h === v || !list.length) continue;
    let won = 0;
    for (let n = 0; n < SAMPLES; n++) {
      const [a, b, x, y] = list[n % list.length];
      const t = runout(random, a, b, x, y);
      const mine = evaluate7(a, b, t[0], t[1], t[2], t[3], t[4]);
      const theirs = evaluate7(x, y, t[0], t[1], t[2], t[3], t[4]);
      won += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
    }
    equity[h][v] = won / SAMPLES;
    equity[v][h] = 1 - equity[h][v];
  }
}

// ───────────── After the flop (estimates) ─────────────

/** How well a hand turns equity into chips when there is money left to bet, by stack. 1 = average. */
const playabilityAt = (stack) => ALL_HANDS.map((hand, h) => {
  const { high, low, pair, suited } = parseHandClass(hand);
  const gap = RANKS.indexOf(low) - RANKS.indexOf(high) - 1;
  let random = 0;
  for (let v = 0; v < N; v++) random += equity[h][v] * deals[h][v];
  random /= count[h] * 1225;
  // Strong hands win more than their equity, weak ones less.
  const value = 0.15 + 1.6 * random;
  // The shorter the stack, the less there is to win with a set.
  if (pair) return value - (RANKS.indexOf(low) > RANKS.indexOf('T') ? 1.2 / stack : 0);
  const shape = [0.05, 0.03, 0.01][gap] ?? -0.03;
  if (suited) return value + 0.1 + shape;
  // An ace with a weak kicker mostly gets action from better aces.
  return value - 0.05 + shape - (high === 'A' && RANKS.indexOf(low) > RANKS.indexOf('T') ? 0.1 : 0);
});
const IN_POSITION = 1.05;
const OUT_OF_POSITION = 0.8;
const INITIATIVE = 1.1;
/** From this many pots behind, position and playability count in full. */
const DEEP = 3;
/** In bb: an all-in has to beat the other options by this much. Closer than that, the model can't tell. */
const CLEAR = 0.12;

/** Share of a pot of `pot` that hero's hand gets, with `behind` left to bet. */
function share(playability, h, v, inPosition, initiative, pot, behind) {
  const e = equity[h][v];
  const mine = playability[h] * (inPosition ? IN_POSITION : OUT_OF_POSITION) * (initiative ? INITIATIVE : 1);
  const theirs = playability[v] * (inPosition ? OUT_OF_POSITION : IN_POSITION) * (initiative ? 1 : INITIATIVE);
  const real = (e * mine) / (e * mine + (1 - e) * theirs);
  // With little behind, the hands are soon all-in and only equity counts.
  return e + (real - e) * Math.min(1, behind / (DEEP * pot));
}

// ───────────── The game after an open ─────────────

const POSTED = { SB: 0.5, BB: 1 };
const expand = (text) => {
  const map = parseRange(text ?? '');
  return Float64Array.from(ALL_HANDS, (hand) => (map.get(hand) ?? 0) / 100);
};

/** What a player behind has when they wake up with a hand, and how each hand does against it all-in. */
const WAKES = expand('TT+, AKs, AQs, AKo');
const wakeEquity = ALL_HANDS.map((_, h) => {
  let [won, all] = [0, 0];
  for (let v = 0; v < N; v++) {
    won += deals[h][v] * WAKES[v] * equity[h][v];
    all += deals[h][v] * WAKES[v];
  }
  return won / all;
});

/** Regret matching over `actions` for each hand. */
function node(actions) {
  const regret = actions.map(() => new Float64Array(N));
  const sum = actions.map(() => new Float64Array(N));
  const now = actions.map(() => new Float64Array(N).fill(1 / actions.length));
  return {
    now,
    /** `values[a][h]` = what action a is worth, `reach[h]` = how often the hand gets here. */
    learn(values, reach, round) {
      for (let h = 0; h < N; h++) {
        let mean = 0;
        for (let a = 0; a < actions.length; a++) mean += now[a][h] * values[a][h];
        let total = 0;
        for (let a = 0; a < actions.length; a++) {
          sum[a][h] += round * Math.max(reach[h], 1e-6) * now[a][h];
          regret[a][h] = Math.max(0, regret[a][h] + values[a][h] - mean);
          total += regret[a][h];
        }
        for (let a = 0; a < actions.length; a++) now[a][h] = total > 0 ? regret[a][h] / total : 1 / actions.length;
      }
    },
    average: () =>
      actions.map((_, a) =>
        sum[a].map((x, h) => {
          const total = sum.reduce((t, s) => t + s[h], 0);
          return total > 0 ? x / total : 0;
        }),
      ),
  };
}

function solve(opener, defender, stack, open) {
  const openTo = openSizeAt(stack, opener);
  const threeTo = threeBetSizeAt(stack, opener, defender);
  // A re-raise is small or all-in, never a choice of both (sizes.ts).
  const small = threeTo < stack;
  const jams = !small;
  const playability = playabilityAt(stack);
  const [mine, theirs] = [POSTED[defender] ?? 0, POSTED[opener] ?? 0];
  const dead = 1.5 - mine - theirs;
  const inPosition = isInPositionPostflop(defender, opener);
  const behind = POSITIONS.length - 1 - POSITIONS.indexOf(defender);
  /** Somebody behind has a big hand: an aggressor is up against it. A caller also gets raised by hands that aren't, above all in the small blind. */
  const waking = width(WAKES) * 0.01 * behind;
  const squeezed = (defender === 'SB' ? 0.22 : 0.065 * behind) * (stack <= 25 ? 1.2 : 1);

  const share2 = (pot, left, initiative) => equity.map((row, h) => row.map((_, v) => share(playability, h, v, inPosition, initiative, pot, left)));
  const flat = share2(2 * openTo + dead, stack - openTo, false);
  const flat3 = share2(2 * threeTo + dead, stack - threeTo, true);

  const D = node(['fold', 'call', ...(small ? ['raise'] : []), ...(jams ? ['allin'] : [])]);
  const at = { raise: small ? 2 : -1, allin: jams ? 2 : -1 };
  const versus3 = node(['fold', 'call', 'allin']);
  const versusJam = node(['fold', 'call']);
  const back = node(['fold', 'call']); // the 3-bettor, facing all-in
  const none = new Float64Array(N);
  /** Σ over the other player's hands of weight × f(h, v), per hand h. */
  const against = (weight, f) =>
    Float64Array.from({ length: N }, (_, h) => {
      let total = 0;
      for (let v = 0; v < N; v++) if (weight[v] > 0) total += deals[h][v] * weight[v] * f(h, v);
      return total / (count[h] * 1225);
    });
  const one = () => 1;
  const plus = (...lists) => lists[0].map((_, h) => lists.reduce((t, l) => t + l[h], 0));
  const times = (list, x) => list.map((y) => y * x);
  const by = (a, b) => a.map((x, h) => x * b[h]);

  const openMass = against(open, one);
  const potAllIn = 2 * stack + dead;
  for (let round = 1; round <= ROUNDS; round++) {
    // The defender (values are relative to the start of the hand; hands weighted by the open).
    const [f3, c3, j3] = versus3.now;
    const [fj, cj] = versusJam.now;
    const [, cb] = back.now;
    const foldD = times(openMass, -mine);
    const callD = against(open, (h, v) => flat[h][v] * (2 * openTo + dead) - openTo).map((x, h) => (1 - squeezed) * x - squeezed * openTo * openMass[h]);
    const winNow = openTo + dead;
    const values = [foldD, callD];
    const jamFaced = by(open, j3);
    const backFold = against(jamFaced, one).map((x) => -threeTo * x);
    const backCall = against(jamFaced, (h, v) => equity[h][v] * potAllIn - stack);
    /** All-in (or folding a 3-bet that was) against the hand that woke up behind. */
    const trouble = (risk) => openMass.map((m, h) => m * waking * Math.max(-risk, wakeEquity[h] * (2 * stack + openTo) - stack));
    if (small) {
      const others = plus(times(against(by(open, f3), one), winNow), against(by(open, c3), (h, v) => flat3[h][v] * (2 * threeTo + dead) - threeTo));
      const vsJam = backFold.map((x, h) => (1 - cb[h]) * x + cb[h] * backCall[h]);
      values.push(plus(times(plus(others, vsJam), 1 - waking), trouble(threeTo)));
    }
    if (jams) {
      const main = plus(times(against(by(open, fj), one), winNow), against(by(open, cj), (h, v) => equity[h][v] * potAllIn - stack));
      values.push(plus(times(main, 1 - waking), trouble(stack), times(openMass, -CLEAR)));
    }
    if (small) back.learn([backFold, backCall], D.now[at.raise], round);

    // The opener.
    if (small) {
      const raised = D.now[at.raise];
      const mass = against(raised, one);
      const fold = times(mass, -openTo);
      const call = against(raised, (h, v) => (1 - flat3[v][h]) * (2 * threeTo + dead) - threeTo);
      const jam = plus(times(against(by(raised, back.now[0]), one), threeTo + dead), against(by(raised, back.now[1]), (h, v) => equity[h][v] * potAllIn - stack));
      versus3.learn([fold, call, jam], open, round);
    }
    if (jams) {
      const shoved = D.now[at.allin];
      versusJam.learn([times(against(shoved, one), -openTo), against(shoved, (h, v) => equity[h][v] * potAllIn - stack)], open, round);
    }
    D.learn(values, none.fill(1), round);
  }
  return { defend: D.average(), at, versus3: small ? versus3.average() : null, versusJam: jams ? versusJam.average() : null };
}

/** Quarter steps, like the charts for 100bb. What's played less than about one time in five is left out, and so is nearly-never folding. */
function tidy(parts) {
  const out = parts.map(() => new Float64Array(N));
  for (let h = 0; h < N; h++) {
    const kept = parts.map((p) => (p[h] < 0.18 ? 0 : p[h]));
    const total = kept.reduce((a, b) => a + b, 0);
    if (!total) continue;
    const quarters = kept.map((x) => Math.round((x / total) * 4));
    // Rounding can end up one quarter over or under: the biggest part takes it.
    const biggest = kept.indexOf(Math.max(...kept));
    quarters[biggest] += 4 - quarters.reduce((a, b) => a + b, 0);
    quarters.forEach((q, i) => (out[i][h] = q / 4));
  }
  return out;
}

/** Hands of one kind from strongest to weakest. Aces that can make a straight (A5 and lower) are a kind of their own. */
const LINES = [RANKS.map((r) => r + r)];
for (const suit of ['s', 'o']) {
  RANKS.forEach((high, i) => {
    const line = RANKS.slice(i + 1).map((low) => high + low + suit);
    LINES.push(...(high === 'A' ? [line.slice(0, 8), line.slice(8)] : [line]));
  });
}

/**
 * Takes the gaps out: a hand never plays more often than a better one of its kind. Without this, 66 can go all-in
 * where 88 folds, because 88 holds a card the opener would have folded: true in the model, useless to learn.
 */
function smooth(parts) {
  for (const line of LINES) {
    let most = 1;
    for (const h of line.map((hand) => ALL_HANDS.indexOf(hand))) {
      let over = parts.reduce((t, p) => t + p[h], 0) - most;
      for (const p of parts) {
        const cut = Math.max(0, Math.min(over, p[h]));
        p[h] -= cut;
        over -= cut;
      }
      most = Math.min(most, parts.reduce((t, p) => t + p[h], 0));
    }
  }
  return parts;
}

/** Never folded with 15bb. The model finds a few of these close, because it puts very strong hands behind every all-in. */
const NEVER_FOLD = new Set(['AA', 'KK', 'QQ', 'JJ', 'TT', 'AKs', 'AKo']);

// ───────────── Results ─────────────

const entries = [];
const log = [];
const write = (id, parts) => entries.push(`  '${id}': { ${Object.entries(parts).filter(([, r]) => r.some((x) => x > 0)).map(([kind, range]) => `${kind}: '${notation(range)}'`).join(', ')} },`);

for (const stack of [40, 25, 15]) {
  entries.push(`  // ───────────────────────────── ${stack}bb ─────────────────────────────`);
  const later = { three: [], jam: [], shoved: [] };
  for (const opener of POSITIONS.slice(0, 5)) {
    const source = SHORT_OPENS[`RFI:${opener}@${stack}`];
    const open = expand(source.raise);
    const shove = expand(source.allin);
    for (const defender of POSITIONS.slice(POSITIONS.indexOf(opener) + 1)) {
      const { defend, at, versus3, versusJam } = solve(opener, defender, stack, open);
      const played = smooth(tidy(defend).slice(1));
      if (stack <= 15) ALL_HANDS.forEach((hand, h) => NEVER_FOLD.has(hand) && (played[1][h] = 1 - played[0][h]));
      const [call, ...rest] = played;
      const part = (kind) => (at[kind] > 0 ? rest[at[kind] - 2] : new Float64Array(N));
      const answer = { raise: part('raise'), call, allin: part('allin') };
      write(`${defender === 'BB' ? 'bbDefense' : 'vsOpen'}:${defender}:${opener}@${stack}`, answer);
      const opened = (range) => range.map((x, h) => (open[h] > 0 ? x : 0));
      let line = `${stack}bb ${defender} vs ${opener}: call ${width(call)} 3-bet ${width(answer.raise)} all-in ${width(answer.allin)}`;
      const stays = (...ranges) => (100 * ranges.reduce((t, r) => t + r.reduce((s, x, h) => s + x * open[h] * count[h], 0), 0)) / open.reduce((s, x, h) => s + x * count[h], 0);
      if (versus3) {
        const [, c, j] = tidy(versus3);
        later.three.push([`vs3bet:${opener}:${defender}@${stack}`, { call: opened(c), allin: opened(j) }]);
        line += ` | opener vs 3-bet: call ${stays(c).toFixed(0)}% all-in ${stays(j).toFixed(0)}%`;
      }
      if (versusJam) {
        const [, c] = tidy(versusJam);
        if (stack <= 15) ALL_HANDS.forEach((hand, h) => NEVER_FOLD.has(hand) && (c[h] = 1));
        later.jam.push([`vsAllin:${opener}:${defender}@${stack}`, { call: opened(c) }]);
        line += ` | vs all-in: call ${stays(c).toFixed(0)}%`;
      }
      if (source.allin) {
        // First in all-in: call when equity beats the price, with something extra for the players still to act.
        const risk = stack - (POSTED[defender] ?? 0);
        const pot = 2 * stack + 1.5 - (POSTED[defender] ?? 0) - (POSTED[opener] ?? 0);
        const extra = 0.012 * (POSITIONS.length - 1 - POSITIONS.indexOf(defender));
        const c = Float64Array.from({ length: N }, (_, h) => {
          let [won, all] = [0, 0];
          for (let v = 0; v < N; v++) {
            won += deals[h][v] * shove[v] * equity[h][v];
            all += deals[h][v] * shove[v];
          }
          const gap = won / all - risk / pot - extra;
          return gap > 0.006 ? 1 : gap > -0.006 ? 0.5 : 0;
        });
        later.shoved.push([`vsAllin:${defender}:${opener}@${stack}`, { call: c }]);
        line += ` | vs open all-in: call ${width(c)}`;
      }
      log.push(line);
    }
  }
  for (const list of Object.values(later)) for (const [id, parts] of list) write(id, parts);
}
console.log(log.join('\n'));

writeFileSync(
  new URL('../src/poker/ranges/shortRanges.ts', import.meta.url),
  `/**
 * GENERATED by scripts/short-ranges.mjs; run that again instead of editing this file.
 *
 * APPROXIMATIONS for 40, 25 and 15 big blinds, 6-max, blinds 0.5/1 and no ante: answers to the opens in shortOpens.ts
 * from a simplified model (one opponent at a time, play after the flop estimated). NOT solver output.
 */
import type { RangeSource } from './types';

export const SHORT_RANGES: Record<string, RangeSource> = {
${entries.join('\n')}
};
`,
);
