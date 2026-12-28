/**
 * How often a player takes a preflop action with each starting hand, by the charts and the player's style.
 *
 * The chart (or the nearest one, or a strength cut-off when there is none) gives frequencies for a solid player.
 * STYLE then makes the raising and calling parts larger or smaller: more hands are added from the strongest that
 * aren't in yet, fewer are taken away from the weakest. So a nit loses the bluffs first and a station calls with
 * hands just below the chart.
 */
import type { BotStyle, TableView } from '../bots/types';
import { ALL_HANDS } from '../poker/cards';
import { getRange } from '../poker/ranges';
import type { ActionKind } from '../poker/spots';
import { ALLIN_ORDER, CLASSES, CLASS_SIZE, COMBO_COUNT, PLAY_ORDER } from './hands';
import { MAX_TABLE_BB, PUSH_FOLD_BB, callLimits, shoveLimits, type Caller } from './pushFold';
import { chartDepth, chartFor, chartPositions, preflopLine, type ChartMatch, type PreflopSpot, type PreflopStep } from './preflopLine';

/** Size of a range compared with the chart. */
const STYLE: Record<BotStyle | 'human', { open: number; limp: number; call: number; raise: number }> = {
  human: { open: 1, limp: 1, call: 1, raise: 1 },
  nit: { open: 0.74, limp: 0.7, call: 0.65, raise: 0.6 },
  tag: { open: 1, limp: 0.8, call: 0.95, raise: 1 },
  lag: { open: 1.35, limp: 1.2, call: 1.25, raise: 1.7 },
  station: { open: 0.35, limp: 1.6, call: 1.8, raise: 0.3 },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const kindCache = new Map<string, Float64Array>();

/** Chart frequencies (0..1) of one action. */
export function chartKind(spotId: string, kind: ActionKind): Float64Array {
  const key = `${spotId}:${kind}`;
  let out = kindCache.get(key);
  if (!out) {
    const range = getRange(spotId);
    kindCache.set(key, (out = Float64Array.from(ALL_HANDS, (hand) => range[hand][kind] / 100)));
  }
  return out;
}

const mass = (p: Float64Array) => p.reduce((sum, x, i) => sum + x * CLASS_SIZE[i], 0);

/** Makes a range `factor` times as large. `room` = the most each hand can get. */
function resize(p: Float64Array, factor: number, room?: Float64Array, order = PLAY_ORDER): Float64Array {
  const out = room ? p.map((x, i) => Math.min(x, room[i])) : p.slice();
  let change = mass(p) * factor - mass(out);
  for (let n = 0; n < CLASSES && Math.abs(change) > 1e-9; n++) {
    const i = change > 0 ? order[n] : order[CLASSES - 1 - n];
    const step = change > 0 ? Math.min(change / CLASS_SIZE[i], (room ? room[i] : 1) - out[i]) : Math.max(change / CLASS_SIZE[i], -out[i]);
    if (change > 0 ? step <= 0 : step >= 0) continue;
    out[i] += step;
    change -= step * CLASS_SIZE[i];
  }
  return out;
}

const EMPTY = new Float64Array(CLASSES);
const ALL = new Float64Array(CLASSES).fill(1);

/** The strongest `share` of the hands in `range`. */
function fillTop(range: Float64Array, share: number, order: Uint8Array): Float64Array {
  const out = new Float64Array(CLASSES);
  let left = mass(range) * share;
  for (const i of order) {
    if (left <= 0) break;
    const add = Math.min(range[i], left / CLASS_SIZE[i]);
    out[i] = add;
    left -= add * CLASS_SIZE[i];
  }
  return out;
}

const less = (a: Float64Array, b: Float64Array) => a.map((x, i) => Math.max(0, x - b[i]));
const both = (a: Float64Array, b: Float64Array) => a.map((x, i) => Math.min(1, x + b[i]));
const either = (a: Float64Array, b: Float64Array) => a.map((x, i) => Math.max(x, b[i]));

/** From a push/fold table: hands whose limit is above the stack, soft around the edge. */
const within = (limits: Float64Array, stack: number) => limits.map((limit) => (limit <= 0 ? 0 : 1 / (1 + Math.exp((Math.min(stack, MAX_TABLE_BB) - 0.25 - limit) / 0.6))));

const callerOf = (spot: PreflopSpot, bigBlind: number): Caller => (spot.position === 'BB' ? 'BB' : spot.position === 'SB' && spot.own < bigBlind ? 'SB' : 'other');

/** Calling a much bigger (or smaller) raise than the chart's takes a tighter (or wider) range. */
function sizeFactor(match: ChartMatch, spot: PreflopSpot, bigBlind: number): number {
  const usual = match.spot.line[match.spot.line.length - 1].to;
  return clamp((usual / (spot.price / bigBlind)) ** 0.7, 0.25, 1.3);
}

/** Stacks where all-ins before the flop are normal. */
const SHORT_BB = 25;

/** Chance per starting hand that a player in this spot does what they did. `range` = what they held before. */
export function preflopChances(step: PreflopStep, match: ChartMatch | null, style: BotStyle | null, bigBlind: number, range: Float64Array): Float64Array {
  const { raises, limpers, effective, behind } = step;
  const s = STYLE[style ?? 'human'];
  const chart = match?.spot;
  const last = raises[raises.length - 1];
  const raised = step.action === 'raise' || step.action === 'bet';
  const jam = raised && (step.allIn || step.to >= 0.6 * effective * bigBlind);

  if (!raises.length) {
    // With a short stack the chart goes all-in with part of its opens.
    const opens = chart ? resize(both(chartKind(chart.id, 'raise'), chartKind(chart.id, 'allin')), limpers.length ? s.raise : s.open * (step.headsUp && chart.stack > PUSH_FOLD_BB ? 1.55 : 1)) : fillTop(ALL, 0.1 * s.raise, PLAY_ORDER);
    if (raised) {
      if (!jam) return opens;
      if (effective > SHORT_BB) return fillTop(ALL, 0.06 * s.open, ALLIN_ORDER);
      return resize(within(shoveLimits(behind), effective), s.open, ALL, ALLIN_ORDER);
    }
    if (step.action === 'check') return less(ALL, opens);
    // Limps: what the player likes to see a flop with but doesn't raise. Now and then a strong hand hides in there.
    const overlimp = chart && limpers.length ? chartKind(chart.id, 'call') : EMPTY;
    const width = step.position === 'SB' ? 0.55 : step.position === 'BTN' ? 0.4 : 0.26;
    const limps = fillTop(ALL, clamp(width * s.limp, 0.05, 0.9), PLAY_ORDER);
    return either(overlimp, limps.map((x, i) => x * (1 - 0.85 * opens[i])));
  }

  const allInCall = step.action === 'call' && (last.allIn || step.allIn);
  if (raises.length === 1 && last.allIn && effective <= SHORT_BB) {
    const caller = callerOf(step, bigBlind);
    const risk = Math.min(effective, last.to / bigBlind);
    // Somebody already called: that takes a better hand.
    const calls = resize(within(callLimits(last.behind, caller), risk * (step.callers.length ? 1.4 : 1)), s.call, ALL, ALLIN_ORDER);
    if (!raised) return calls;
    return resize(calls, 0.7, ALL, ALLIN_ORDER);
  }

  if (chart) {
    const reraises = both(chartKind(chart.id, 'raise'), chartKind(chart.id, 'allin'));
    const raising = resize(reraises, s.raise);
    if (raised) {
      if (jam && effective <= SHORT_BB) return resize(either(raising, within(callLimits(last.behind, callerOf(step, bigBlind)), effective * 0.8)), 1, ALL, ALLIN_ORDER);
      return raising;
    }
    const room = less(ALL, raising);
    const flats = either(chartKind(chart.id, 'call'), less(reraises, raising));
    const fits = sizeFactor(match!, step, bigBlind);
    // Charts that never flat (small blind, cold 4-bets) still need a calling range for players who do.
    const calling = mass(flats) < 0.02 * COMBO_COUNT ? either(flats, fillTop(room, 0.05, PLAY_ORDER)) : flats;
    if (!allInCall && effective > PUSH_FOLD_BB) return resize(calling, s.call * fits, room);
    // Calling for the whole stack: the raising hands call too, and the speculative ones don't.
    return resize(either(raising, calling), s.call * fits * 0.7, ALL, ALLIN_ORDER);
  }

  // No chart: the strongest part of what they had, by the price they got.
  const toCall = step.price - step.own;
  const odds = toCall / (step.pot + toCall);
  const deep = !last.allIn && effective > PUSH_FOLD_BB;
  const order = deep ? PLAY_ORDER : ALLIN_ORDER;
  const share = clamp((1.1 - 2 * odds) * s.call, 0.05, 0.9);
  const conts = fillTop(range, share, order);
  // Raising again after a raise and a re-raise is nearly always the very top. After even more raises there's little else left.
  const best = fillTop(range, clamp(share * (raises.length > 2 ? 0.5 : raises.length > 1 ? 0.12 : 0.25) * s.raise, 0.015, 0.5), order);
  // Chances, not weights: back to a share of what was there.
  const chance = (part: Float64Array) => part.map((x, i) => (range[i] > 0 ? x / range[i] : 0));
  return raised ? chance(best) : chance(conts).map((x, i) => x * (range[i] > 0 ? 1 - 0.7 * (best[i] / range[i]) : 1));
}

/** Nobody is ever completely sure: hands outside the model stay possible, but far below everything else. */
const FLOOR = 1e-4;

/** Every player's range after the preflop action so far, as a weight per starting hand; null for folded players. */
export function preflopRanges(view: TableView): (Float64Array | null)[] {
  const { steps } = preflopLine(view);
  const positions = chartPositions(view);
  const ranges: (Float64Array | null)[] = view.players.map(() => ALL.slice());
  for (const step of steps) {
    const range = ranges[step.seat]!;
    if (step.action === 'fold') {
      ranges[step.seat] = null;
      continue;
    }
    const chances = preflopChances(step, chartFor(step, positions, chartDepth(view, step)), view.styles[step.seat], view.bigBlind, range);
    for (let i = 0; i < CLASSES; i++) range[i] *= Math.max(FLOOR, chances[i]);
  }
  return ranges;
}
