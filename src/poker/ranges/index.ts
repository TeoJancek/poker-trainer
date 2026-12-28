/**
 * Expands the range data (100bb by hand, 10bb calculated, the depths between approximated) into full 169-hand tables (cached) and exposes lookups.
 */
import { ALL_HANDS, TOTAL_COMBOS, combos, type HandClass } from '../cards';
import { ACTION_KINDS, getSpot, type ActionKind, type Spot } from '../spots';
import { fillAllHands, parseRange } from './notation';
import { NASH_10BB } from './nash10';
import { RANGE_DATA } from './rangeData';
import { SHORT_OPENS } from './shortOpens';
import { SHORT_RANGES } from './shortRanges';
import type { ActionFrequencies, RangeSource, SpotRange } from './types';

export type { ActionFrequencies, SpotRange, RangeSource } from './types';

/** Every range by spot id. The depth is part of the id, so the parts never overlap. */
export const ALL_RANGES: Readonly<Record<string, RangeSource>> = { ...RANGE_DATA, ...SHORT_OPENS, ...SHORT_RANGES, ...NASH_10BB };

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Expand a RangeSource into a full table. Whatever is not raise/call/all-in goes to the
 * `remainder` action: fold normally, check in the big blind vs limpers.
 * Throws if a hand's frequencies exceed 100%.
 */
export function expandRangeSource(
  source: RangeSource,
  label = 'range',
  remainder: 'fold' | 'check' = 'fold',
): SpotRange {
  const raise = fillAllHands(parseRange(source.raise ?? ''));
  const call = fillAllHands(parseRange(source.call ?? ''));
  const allin = fillAllHands(parseRange(source.allin ?? ''));
  const table: SpotRange = {};
  for (const hand of ALL_HANDS) {
    const r = raise.get(hand) ?? 0;
    const c = call.get(hand) ?? 0;
    const a = allin.get(hand) ?? 0;
    const rest = round(100 - r - c - a);
    if (rest < 0) throw new Error(`${label}: ${hand} adds up to more than 100% (raise ${r} + call ${c} + allin ${a})`);
    table[hand] = { fold: 0, check: 0, call: c, raise: r, allin: a, [remainder]: rest };
  }
  return table;
}

const cache = new Map<string, SpotRange>();

export function hasRange(spotId: string): boolean {
  return spotId in ALL_RANGES;
}

export function getRange(spotId: string): SpotRange {
  let table = cache.get(spotId);
  if (!table) {
    const source = ALL_RANGES[spotId];
    if (!source) throw new Error(`No range data for spot ${spotId}`);
    const remainder = getSpot(spotId)?.actions.some((a) => a.kind === 'check') ? 'check' : 'fold';
    table = expandRangeSource(source, spotId, remainder);
    cache.set(spotId, table);
  }
  return table;
}

export function getFrequencies(spotId: string, hand: HandClass): ActionFrequencies {
  return getRange(spotId)[hand];
}

/** % of all combos that take each action in a spot. */
export function rangeSummary(spotId: string): Record<ActionKind, number> {
  const table = getRange(spotId);
  const totals: Record<ActionKind, number> = { fold: 0, check: 0, call: 0, raise: 0, allin: 0 };
  for (const hand of ALL_HANDS) {
    const n = combos(hand);
    for (const kind of ACTION_KINDS) totals[kind] += (table[hand][kind] / 100) * n;
  }
  for (const kind of ACTION_KINDS) totals[kind] = round((totals[kind] / TOTAL_COMBOS) * 100);
  return totals;
}

/** % of combos that put money in voluntarily (not fold, not check) — a VPIP-like width. */
export function rangeWidth(spotId: string): number {
  const s = rangeSummary(spotId);
  return round(100 - s.fold - s.check);
}

/** Only the actions the spot offers, highest frequency first. */
export function sortedActions(spot: Spot, freqs: ActionFrequencies): { kind: ActionKind; freq: number }[] {
  return spot.actions
    .map((a) => ({ kind: a.kind, freq: freqs[a.kind] }))
    .sort((a, b) => b.freq - a.freq);
}
