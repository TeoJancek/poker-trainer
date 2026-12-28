/** The app's preflop charts, bent by a style: wider or tighter, more raises or more calls. */
import { ALL_HANDS, TOTAL_COMBOS } from '../poker/cards';
import { getRange } from '../poker/ranges';
import { DEFAULT_DEPTH } from '../poker/sizes';
import { COMBO_COUNT, playability, widthOf } from './hands';
import type { PreflopLine } from './line';
import { STYLES } from './styles';
import type { BotStyle } from './types';

/** Chance per hand class (index in ALL_HANDS) to raise and to call. The rest folds, or checks when that's free. */
export interface Plan {
  raise: Float64Array;
  call: Float64Array;
}

/**
 * Changes a range to `width` (share of all hands). Hands the chart plays only sometimes move first (those are its
 * bluffs and borderline hands), then whole hands come in from the best missing one, or go out from the worst.
 */
export function reshape(chances: Float64Array, width: number): Float64Array {
  const out = Float64Array.from(chances);
  const current = widthOf(out);
  if (current > 0) {
    const factor = width / current;
    for (let i = 0; i < 169; i++) if (out[i] < 1) out[i] = Math.min(1, out[i] * factor);
  }
  let missing = (width - widthOf(out)) * TOTAL_COMBOS;
  const { order } = playability();
  const wider = missing > 0;
  for (let n = 0; n < 169 && Math.abs(missing) > 0.5; n++) {
    const i = order[wider ? n : 168 - n];
    const step = wider ? Math.min(missing, (1 - out[i]) * COMBO_COUNT[i]) : Math.max(missing, -out[i] * COMBO_COUNT[i]);
    out[i] += step / COMBO_COUNT[i];
    missing -= step;
  }
  return out;
}

const cache = new Map<string, Plan>();

/** Opponents of a bigger raise continue with less, of a smaller one with more. */
const sizeFactor = (ratio: number): number => Math.round(Math.min(1.25, Math.max(0.35, ratio ** -0.6)) * 20) / 20;

export function planFor(line: PreflopLine, style: BotStyle): Plan {
  const size = sizeFactor(line.sizeRatio);
  const key = `${line.spot.id}|${line.kind}|${style}|${size}|${line.discount}|${line.headsUp}`;
  let plan = cache.get(key);
  if (!plan) {
    const chart = getRange(line.spot.id);
    const bend = STYLES[style].preflop[line.kind];
    const raise = Float64Array.from(ALL_HANDS, (h) => (chart[h].raise + chart[h].allin) / 100);
    const play = Float64Array.from(ALL_HANDS, (h, i) => raise[i] + chart[h].call / 100);
    // With one opponent the button plays most hands. All-in or fold is the same as in the small blind.
    const wide = line.headsUp && line.kind === 'open' && line.spot.stack > 15 ? 1.55 : 1;
    const shrink = size * line.discount * wide;
    const raiseWidth = Math.min(0.9, widthOf(raise) * bend.raise * shrink);
    const playWidth = Math.min(0.95, Math.max(widthOf(play) * bend.play, bend.floor ?? 0) * shrink);
    const raises = reshape(raise, raiseWidth);
    const plays = reshape(play, Math.max(raiseWidth, playWidth));
    // In the big blind against limpers the chart has no calls: what isn't raised is checked.
    const free = line.spot.type === 'bbVsLimp';
    plan = { raise: raises, call: plays.map((p, i) => (free ? 0 : Math.max(0, p - raises[i]))) };
    cache.set(key, plan);
  }
  return plan;
}

/** How often the raise is all-in: with a short stack the charts go all-in with some hands and raise small with others. */
export function allInShare(line: PreflopLine, hand: number): number {
  const { spot } = line;
  if (spot.stack === DEFAULT_DEPTH) return 0;
  const offers = (kind: 'raise' | 'allin') => spot.actions.some((a) => a.kind === kind);
  if (!offers('raise')) return 1;
  const { raise, allin } = getRange(spot.id)[ALL_HANDS[hand]];
  if (raise + allin > 0) return allin / (raise + allin);
  // A hand only this style plays. Facing a raise the chart's small raise is the usual one, first in with 15bb all-in is.
  return offers('allin') && line.kind === 'open' ? 1 : 0;
}
