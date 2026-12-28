/**
 * Makes src/poker/ranges/nash10.ts: who goes all-in and who calls with 10 big blinds, 6-max.
 * Run: node scripts/nash10.mjs (one to two minutes on 4 cores; needs a Node version that runs TypeScript files).
 *
 * The game: six players with 10bb each, blinds 0.5/1 and no ante, as in the app's Sit & Go. Everybody goes all-in or
 * folds; after an all-in the others call or fold. Up to two callers are modelled, so a player who calls knows somebody
 * behind can call too, and a second caller plays their own, much tighter range. A third caller, which is very
 * rare, is left out.
 *
 * The solution is a Nash equilibrium in chips (prizes don't count), found with fictitious play on the 169 starting
 * hands. All-in equities come from the app's own hand evaluator (src/engine/evaluator.ts) by simulation. Which cards
 * two or three players hold is taken into account, the folded cards of the others are not.
 */
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { evaluate7 } from '../src/engine/evaluator.ts';
import { ALL_HANDS, RANKS, combos, parseHandClass } from '../src/poker/cards.ts';
import { combosOf, notation, rng, runout, width } from './hands.mjs';

const STACK = 10;
const POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const POSTED = [0, 0, 0, 0, 0.5, 1];
const N = ALL_HANDS.length;
const TWO_WAY_SAMPLES = 40_000;
const THREE_WAY_SAMPLES = 600;
const ROUNDS = 1500;

const count = ALL_HANDS.map(combos);

/** Hands that can be in a three-way all-in at all: the second caller needs a strong hand, the other two can have anything. */
const STRONG = ALL_HANDS.flatMap((hand, i) => {
  const { high, low, pair, suited } = parseHandClass(hand);
  const [h, l] = [RANKS.indexOf(high), RANKS.indexOf(low)];
  return pair || (h === 0 && (suited || l <= RANKS.indexOf('5'))) || (h <= RANKS.indexOf('J') && l <= RANKS.indexOf(suited ? '8' : '9')) || (h === RANKS.indexOf('T') && l <= RANKS.indexOf('8') && suited) ? [i] : [];
});

// ───────────── Workers: all-in equities ─────────────

if (!isMainThread) {
  const { twoWay, threeWay, pairs, strongIndex, from, step } = workerData;
  const equity2 = new Float32Array(twoWay);
  const deals2 = new Float32Array(pairs);
  const equity3 = new Float32Array(threeWay);
  const M = strongIndex.length;
  for (let h = from; h < N; h += step) {
    const random = rng(20261228 + h);
    for (let v = h; v < N; v++) {
      const deals = [];
      for (const [a, b] of combosOf[h]) for (const [x, y] of combosOf[v]) if (a !== x && a !== y && b !== x && b !== y) deals.push([a, b, x, y]);
      deals2[h * N + v] = deals2[v * N + h] = deals.length;
      if (!deals.length) continue;
      let won = 0;
      if (h !== v) {
        for (let n = 0; n < TWO_WAY_SAMPLES; n++) {
          const [a, b, x, y] = deals[n % deals.length];
          const t = runout(random, a, b, x, y);
          const mine = evaluate7(a, b, t[0], t[1], t[2], t[3], t[4]);
          const theirs = evaluate7(x, y, t[0], t[1], t[2], t[3], t[4]);
          won += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
        }
      }
      equity2[h * N + v] = h === v ? 0.5 : won / TWO_WAY_SAMPLES;
      equity2[v * N + h] = 1 - equity2[h * N + v];
    }
    // Three ways: h and v anything, w strong. Stored: the share of h, times the chance that these hands are dealt together.
    for (let v = 0; v < N; v++) {
      for (let k = 0; k < M; k++) {
        const w = strongIndex[k];
        let won = 0;
        let dealt = 0;
        for (let n = 0; n < THREE_WAY_SAMPLES; n++) {
          const [a, b] = combosOf[h][Math.floor(random() * count[h])];
          const [c, d] = combosOf[v][Math.floor(random() * count[v])];
          const [e, f] = combosOf[w][Math.floor(random() * count[w])];
          if (a === c || a === d || b === c || b === d || a === e || a === f || b === e || b === f || c === e || c === f || d === e || d === f) continue;
          dealt++;
          const t = runout(random, a, b, c, d, e, f);
          const x = evaluate7(a, b, t[0], t[1], t[2], t[3], t[4]);
          const y = evaluate7(c, d, t[0], t[1], t[2], t[3], t[4]);
          const z = evaluate7(e, f, t[0], t[1], t[2], t[3], t[4]);
          const best = Math.max(x, y, z);
          if (x === best) won += 1 / (1 + (y === best) + (z === best));
        }
        const at = 2 * ((h * N + v) * M + k);
        // Independent deals would come up count·count/1326² of the time; the ones that share a card can't happen.
        const chance = dealt / THREE_WAY_SAMPLES;
        equity3[at] = chance;
        equity3[at + 1] = dealt ? (won / dealt) * chance : 0;
      }
    }
  }
  parentPort.postMessage('done');
}

async function main() {
  const M = STRONG.length;
  const twoWay = new SharedArrayBuffer(4 * N * N);
  const pairs = new SharedArrayBuffer(4 * N * N);
  const threeWay = new SharedArrayBuffer(8 * N * N * M);
  const cores = Math.min(8, availableParallelism());
  console.time('equities');
  await Promise.all(
    Array.from({ length: cores }, (_, from) => new Promise((resolve, reject) => {
      new Worker(new URL(import.meta.url), { workerData: { twoWay, threeWay, pairs, strongIndex: STRONG, from, step: cores } }).once('message', resolve).once('error', reject);
    })),
  );
  console.timeEnd('equities');
  const solution = solve(new Float32Array(twoWay), new Float32Array(pairs), new Float32Array(threeWay));
  report(solution);
  write(solution);
}

// ───────────── Nash ─────────────

function solve(equity2, deals2, equity3) {
  const M = STRONG.length;
  /** Chance that another player holds v when we hold h. */
  const deal = Float64Array.from(equity2, (_, i) => deals2[i] / count[Math.floor(i / N)] / 1225);
  /** The same for a pair of hands v, w: about the product, corrected for shared cards. */
  const prior = count.map((c) => c / 1326);
  // Scale so that all (v, w) together have the right total: 1326² independent deals, of which 1225·1128 are possible.
  const scale3 = (1326 * 1326) / (1225 * 1128);

  const shove = POSITIONS.slice(0, 5).map((_, i) => new Float64Array(N).fill(i / 10 + 0.15));
  const call = shove.map((_, i) => POSITIONS.map((_, j) => (j > i ? new Float64Array(N).fill(0.15) : null)));
  /** over[i][j][k]: k calls after i went all-in and j called. */
  const over = shove.map((_, i) => POSITIONS.map((_, j) => (j > i ? POSITIONS.map((_, k) => (k > j ? new Float64Array(M).fill(0.1) : null)) : null)));
  const dead = (...ins) => 1.5 - ins.reduce((sum, p) => sum + POSTED[p], 0);

  /** Σ over v (range `a`, all hands) and w (range `b`, strong hands) of the chance, and of the share of the pot h wins. */
  const threeWay = (a, b, out) => {
    const vs = [];
    for (let v = 0; v < N; v++) if (a[v] > 0.001) vs.push(v);
    const ws = [];
    for (let k = 0; k < M; k++) if (b[k] > 0.001) ws.push(k);
    for (let h = 0; h < N; h++) {
      let p = 0;
      let win = 0;
      for (const v of vs) {
        const base = 2 * (h * N + v) * M;
        const pv = a[v] * prior[v];
        let pw = 0;
        let ww = 0;
        for (const k of ws) {
          const x = b[k] * prior[STRONG[k]];
          pw += x * equity3[base + 2 * k];
          ww += x * equity3[base + 2 * k + 1];
        }
        p += pv * pw;
        win += pv * ww;
      }
      out[2 * h] = p * scale3;
      out[2 * h + 1] = win * scale3;
    }
    return out;
  };
  /** For the second caller: `a` and `b` are the two players already in, neither limited to strong hands, so it's summed per strong hero hand. */
  const againstTwo = (a, b, out) => {
    for (let k = 0; k < M; k++) {
      const h = STRONG[k];
      let p = 0;
      let win = 0;
      // The first caller `b` has a hand from STRONG (nearly) always; anything else is left out.
      for (let v = 0; v < N; v++) {
        if (a[v] <= 0.001) continue;
        const base = 2 * (h * N + v) * M;
        const pv = a[v] * prior[v];
        for (let m = 0; m < M; m++) {
          const x = b[STRONG[m]];
          if (x <= 0.001) continue;
          const w = pv * x * prior[STRONG[m]];
          p += w * equity3[base + 2 * m];
          win += w * equity3[base + 2 * m + 1];
        }
      }
      out[2 * k] = p * scale3;
      out[2 * k + 1] = win * scale3;
    }
    return out;
  };

  const zero3 = () => new Float64Array(2 * N);
  const shover3 = over.map((row) => row.map((r) => r && r.map((x) => x && zero3())));
  const caller3 = over.map((row) => row.map((r) => r && r.map((x) => x && zero3())));
  const second3 = over.map((row) => row.map((r) => r && r.map((x) => x && new Float64Array(2 * M))));

  const two = (range, h) => {
    let p = 0;
    let win = 0;
    for (let v = 0; v < N; v++) {
      const w = deal[h * N + v] * range[v];
      p += w;
      win += w * equity2[h * N + v];
    }
    return [p, win];
  };

  const gains = {};
  for (let round = 1; round <= ROUNDS; round++) {
    // The three-way sums change slowly: refresh them now and then.
    if (round === 1 || (round < 100 ? round % 20 === 0 : round % 150 === 0)) {
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) {
        threeWay(call[i][j], over[i][j][k], shover3[i][j][k]);
        threeWay(shove[i], over[i][j][k], caller3[i][j][k]);
        againstTwo(shove[i], call[i][j], second3[i][j][k]);
      }
    }
    // Weighted averaging: later rounds count more, which forgets the starting point faster.
    const rate = 2 / (round + 2);
    for (let i = 0; i < 5; i++) {
      // Going all-in, compared with folding (which costs nothing more).
      const shoveGain = new Float64Array(N);
      const callGain = POSITIONS.map((_, j) => (j > i ? new Float64Array(N) : null));
      for (let h = 0; h < N; h++) {
        let left = 1;
        let ev = 0;
        for (let j = i + 1; j < 6; j++) {
          const [p, win] = two(call[i][j], h);
          const lone = { p, win };
          for (let k = j + 1; k < 6; k++) {
            const [p3, win3] = [shover3[i][j][k][2 * h], shover3[i][j][k][2 * h + 1]];
            const share = p > 0 ? Math.min(1, p3 / p) : 0;
            // When k comes along, the two-way pot turns into a three-way one.
            lone.p -= p * share;
            lone.win -= win * share;
            ev += left * (win3 * (3 * STACK + dead(i, j, k)) - p3 * (STACK - POSTED[i]));
          }
          ev += left * (lone.win * (2 * STACK + dead(i, j)) - lone.p * (STACK - POSTED[i]));
          left *= 1 - p;
        }
        shoveGain[h] = ev + left * 1.5;

        // Calling it.
        const total = two(shove[i], h);
        for (let j = i + 1; j < 6; j++) {
          if (total[0] <= 0) continue;
          let [p, win] = total;
          let value = 0;
          for (let k = j + 1; k < 6; k++) {
            const [p3, win3] = [caller3[i][j][k][2 * h], caller3[i][j][k][2 * h + 1]];
            const share = Math.min(1, p3 / total[0]);
            p -= total[0] * share;
            win -= total[1] * share;
            value += win3 * (3 * STACK + dead(i, j, k)) - p3 * (STACK - POSTED[j]);
          }
          value += win * (2 * STACK + dead(i, j)) - p * (STACK - POSTED[j]);
          callGain[j][h] = value / total[0];
        }
      }
      for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) {
        for (let m = 0; m < M; m++) {
          const [p, win] = [second3[i][j][k][2 * m], second3[i][j][k][2 * m + 1]];
          const gain = p > 0 ? (win / p) * (3 * STACK + dead(i, j, k)) - (STACK - POSTED[k]) : -1;
          over[i][j][k][m] += ((gain > 0 ? 1 : 0) - over[i][j][k][m]) * rate;
        }
      }
      for (let h = 0; h < N; h++) {
        shove[i][h] += ((shoveGain[h] > 0 ? 1 : 0) - shove[i][h]) * rate;
        for (let j = i + 1; j < 6; j++) call[i][j][h] += ((callGain[j][h] > 0 ? 1 : 0) - call[i][j][h]) * rate;
      }
      gains[i] = { shoveGain, callGain };
    }
  }

  // How much anybody could still win by changing their play, in big blinds per hand they get to act on.
  let exploit = 0;
  for (let i = 0; i < 5; i++) {
    const lose = (range, gain) => range.reduce((sum, x, h) => sum + (prior[h] * Math.max(0, gain[h]) - prior[h] * x * gain[h]), 0);
    exploit = Math.max(exploit, lose(shove[i], gains[i].shoveGain), ...gains[i].callGain.map((g, j) => (g ? lose(call[i][j], g) : 0)));
  }
  return { shove, call, over, exploit };
}

// ───────────── Results ─────────────

function report({ shove, call, over, exploit }) {
  console.log(`Nobody can gain more than ${exploit.toFixed(4)}bb per decision by changing their play.`);
  shove.forEach((s, i) => {
    console.log(`${POSITIONS[i]} all-in ${width(s)}%  called by ${POSITIONS.slice(i + 1).map((p, n) => `${p} ${width(call[i][i + 1 + n])}%`).join(', ')}`);
    const seconds = POSITIONS.flatMap((p, j) => (over[i][j] ? over[i][j].flatMap((r, k) => (r ? [`${POSITIONS[k]} after ${p} ${((100 * r.reduce((sum, x, m) => sum + x * count[STRONG[m]], 0)) / 1326).toFixed(1)}%`] : [])) : []));
    if (seconds.length) console.log(`   second caller: ${seconds.join(', ')}`);
  });
}

function write({ shove, call }) {
  const lines = [];
  shove.forEach((s, i) => lines.push(`  'RFI:${POSITIONS[i]}@${STACK}': { allin: '${notation(s)}' },`));
  shove.forEach((_, i) => {
    for (let j = i + 1; j < 6; j++) lines.push(`  'vsAllin:${POSITIONS[j]}:${POSITIONS[i]}@${STACK}': { call: '${notation(call[i][j])}' },`);
  });
  writeFileSync(
    new URL('../src/poker/ranges/nash10.ts', import.meta.url),
    `/**
 * GENERATED by scripts/nash10.mjs; run that again instead of editing this file.
 *
 * CALCULATED: the chip-EV Nash equilibrium of all-in or fold, 6-max with ${STACK}bb each, blinds 0.5/1 and no ante (the
 * blinds of the app's Sit & Go). Up to two callers, prizes (ICM) not included. Notation: see rangeData.ts.
 */
import type { RangeSource } from './types';

export const NASH_10BB: Record<string, RangeSource> = {
${lines.join('\n')}
};
`,
  );
}

if (isMainThread) await main();
