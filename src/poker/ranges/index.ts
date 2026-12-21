/**
 * Expands RANGE_DATA into full 169-hand tables (cached) and exposes lookups.
 */
import { ALL_HANDS, TOTAL_COMBOS, combos, type HandClass } from '../cards';
import { ACTION_KINDS, type ActionKind, type Spot } from '../spots';
import { fillAllHands, parseRange } from './notation';
import { RANGE_DATA } from './rangeData';
import type { ActionFrequencies, RangeSource, SpotRange } from './types';

export type { ActionFrequencies, SpotRange, RangeSource } from './types';

const round = (n: number) => Math.round(n * 100) / 100;

/** Expand a RangeSource into a full table. Throws if a hand's frequencies exceed 100%. */
export function expandRangeSource(source: RangeSource, label = 'range'): SpotRange {
  const raise = fillAllHands(parseRange(source.raise ?? ''));
  const call = fillAllHands(parseRange(source.call ?? ''));
  const allin = fillAllHands(parseRange(source.allin ?? ''));
  const table: SpotRange = {};
  for (const hand of ALL_HANDS) {
    const r = raise.get(hand) ?? 0;
    const c = call.get(hand) ?? 0;
    const a = allin.get(hand) ?? 0;
    const fold = round(100 - r - c - a);
    if (fold < 0) throw new Error(`${label}: ${hand} adds up to more than 100% (raise ${r} + call ${c} + allin ${a})`);
    table[hand] = { fold, call: c, raise: r, allin: a };
  }
  return table;
}

const cache = new Map<string, SpotRange>();

export function hasRange(spotId: string): boolean {
  return spotId in RANGE_DATA;
}

export function getRange(spotId: string): SpotRange {
  let table = cache.get(spotId);
  if (!table) {
    const source = RANGE_DATA[spotId];
    if (!source) throw new Error(`No range data for spot ${spotId}`);
    table = expandRangeSource(source, spotId);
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
  const totals: Record<ActionKind, number> = { fold: 0, call: 0, raise: 0, allin: 0 };
  for (const hand of ALL_HANDS) {
    const n = combos(hand);
    for (const kind of ACTION_KINDS) totals[kind] += (table[hand][kind] / 100) * n;
  }
  for (const kind of ACTION_KINDS) totals[kind] = round((totals[kind] / TOTAL_COMBOS) * 100);
  return totals;
}

/** % of combos that don't fold (VPIP-like width). */
export function rangeWidth(spotId: string): number {
  return round(100 - rangeSummary(spotId).fold);
}

/** Only the actions the spot offers, highest frequency first. */
export function sortedActions(spot: Spot, freqs: ActionFrequencies): { kind: ActionKind; freq: number }[] {
  return spot.actions
    .map((a) => ({ kind: a.kind, freq: freqs[a.kind] }))
    .sort((a, b) => b.freq - a.freq);
}
