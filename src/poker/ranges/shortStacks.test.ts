/** The 40, 25, 15 and 10bb ranges: complete, legal, in the right order, and the calculated part against published charts. */
import { describe, expect, it } from 'vitest';
import { ALL_HANDS, combos } from '../cards';
import { explain, explainSimple } from '../explain';
import { DEPTHS, nearestDepth, type Depth } from '../sizes';
import { ACTION_KINDS, ALL_SPOTS, ALL_SPOT_TYPES, SPOTS, entryRangeSpotId, getSpot, spotTypesAt, spotsAt, type ActionKind } from '../spots';
import { RANGE_BASIS } from './basis';
import { NASH_10BB } from './nash10';
import { getFrequencies, getRange } from './index';
import { SHORT_OPENS } from './shortOpens';
import { SHORT_RANGES } from './shortRanges';

const SHORT = DEPTHS.filter((d) => d !== 100);
/** Share of all hands (%) that take one of these actions. */
const share = (spotId: string, ...kinds: ActionKind[]) => {
  const range = getRange(spotId);
  return ALL_HANDS.reduce((sum, h) => sum + combos(h) * kinds.reduce((s, k) => s + range[h][k], 0), 0) / 1326;
};

describe('short-stack spots', () => {
  it('has one range for every spot and none left over', () => {
    const ids = SHORT.flatMap((d) => spotsAt(d).map((s) => s.id));
    expect([...Object.keys(SHORT_OPENS), ...Object.keys(SHORT_RANGES), ...Object.keys(NASH_10BB)].sort()).toEqual([...ids].sort());
    expect(new Set(ALL_SPOTS.map((s) => s.id)).size).toBe(ALL_SPOTS.length);
    expect(SHORT.map((d) => spotsAt(d).length)).toEqual([35, 35, 50, 20]);
    expect(spotsAt(100)).toEqual(SPOTS);
  });

  it('offers the right kinds of spots at each depth', () => {
    expect(spotTypesAt(40)).toEqual(['RFI', 'vsOpen', 'bbDefense', 'vs3bet']);
    expect(spotTypesAt(25)).toEqual(['RFI', 'vsOpen', 'bbDefense', 'vs3bet', 'vsAllin']);
    expect(spotTypesAt(15)).toEqual(['RFI', 'vsOpen', 'bbDefense', 'vsAllin']);
    expect(spotTypesAt(10)).toEqual(['RFI', 'vsAllin']);
  });

  it.each(ALL_SPOTS.filter((s) => s.stack !== 100).map((s) => [s.id, s] as const))('%s: legal actions, and every hand sums to 100%%', (id, spot) => {
    expect(getSpot(id)).toBe(spot);
    const kinds = spot.actions.map((a) => a.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    const toCall = Math.max(1, ...spot.line.map((a) => a.to));
    for (const a of spot.actions) {
      expect(a.sizeBb).toBeLessThanOrEqual(spot.stack);
      if (a.kind === 'allin') {
        expect(a.sizeBb).toBe(spot.stack);
        expect(a.label).toBe('All-in');
      }
      // At least a minimum raise, and something left behind.
      if (a.kind === 'raise') {
        expect(a.sizeBb).toBeGreaterThanOrEqual(2 * toCall - (spot.type === 'RFI' ? 0 : 1));
        expect(a.sizeBb).toBeLessThan(spot.stack);
      }
    }
    // Nobody raises over an all-in, and with 10bb there is no small raise.
    if (toCall === spot.stack) expect(kinds).toEqual(['fold', 'call']);
    if (spot.stack === 10) expect(kinds).toEqual(spot.type === 'RFI' ? ['fold', 'allin'] : ['fold', 'call']);
    const range = getRange(id);
    expect(Object.keys(range)).toHaveLength(169);
    for (const hand of ALL_HANDS) {
      expect(ACTION_KINDS.reduce((s, k) => s + range[hand][k], 0), hand).toBeCloseTo(100, 5);
      for (const k of ACTION_KINDS) {
        expect(range[hand][k], `${hand} ${k}`).toBeGreaterThanOrEqual(0);
        if (!kinds.includes(k)) expect(range[hand][k], `${hand} uses ${k}`).toBe(0);
      }
    }
    expect(range['AA'].fold).toBe(0);
    expect(range['72o'].fold).toBe(100);
  });

  it('has an explanation for every hand, without 100bb advice', () => {
    for (const spot of ALL_SPOTS.filter((s) => s.stack !== 100))
      for (const hand of ['AA', '99', '44', 'AKo', 'AJo', 'A5s', 'A7s', 'A4o', 'KQs', 'KJo', '87s', 'T5s', '94o']) {
        for (const text of [explain(spot, hand, getFrequencies(spot.id, hand)), explainSimple(spot, hand, getFrequencies(spot.id, hand))]) {
          expect(text, `${spot.id} ${hand}`).not.toMatch(/undefined|NaN|100bb|deep stack|\ban clear/);
          expect(text.length).toBeGreaterThan(30);
        }
      }
  });
});

describe('short-stack ranges make sense', () => {
  const seats = ['UTG', 'HJ', 'CO', 'BTN'] as const;

  it('opens wider the later the seat, at every depth', () => {
    for (const d of SHORT) {
      const widths = seats.map((p) => share(`RFI:${p}@${d}`, 'raise', 'allin'));
      expect([...widths].sort((a, b) => a - b), `${d}bb`).toEqual(widths);
      expect(share(`RFI:SB@${d}`, 'raise', 'allin')).toBeGreaterThan(widths[2]);
    }
  });

  it('goes all-in with more hands the shorter the stack', () => {
    for (const p of [...seats, 'SB'] as const) {
      // First in: never with 40 or 25bb, some with 15bb, more with 10bb.
      const allIn = ([40, 25, 15, 10] as const).map((d) => share(`RFI:${p}@${d}`, 'allin'));
      expect(allIn.slice(0, 2), p).toEqual([0, 0]);
      expect(allIn[2], p).toBeGreaterThan(0);
      expect(allIn[3], p).toBeGreaterThan(allIn[2]);
    }
  });

  it('calls a first all-in with more hands the shorter the stack', () => {
    for (const spot of spotsAt(10).filter((s) => s.type === 'vsAllin')) {
      expect(share(spot.id, 'call'), spot.id).toBeGreaterThan(share(spot.id.replace('@10', '@15'), 'call'));
    }
  });

  it('calls wider against a later all-in', () => {
    for (const d of [15, 10] as const) {
      const widths = [...seats, 'SB'].map((p) => share(`vsAllin:BB:${p}@${d}`, 'call'));
      expect([...widths].sort((a, b) => a - b), `${d}bb`).toEqual(widths);
    }
  });

  it('only answers a 3-bet or an all-in with hands that raised', () => {
    for (const spot of ALL_SPOTS.filter((s) => s.stack !== 100)) {
      const entry = entryRangeSpotId(spot);
      if (!entry) continue;
      for (const hand of ALL_HANDS) if (getFrequencies(entry, hand).raise === 0) expect(getFrequencies(spot.id, hand).fold, `${spot.id} ${hand}`).toBe(100);
    }
  });

  it('says which ranges are calculated', () => {
    expect(DEPTHS.map((d) => RANGE_BASIS[d].label)).toEqual(['Approximation', 'Approximation', 'Approximation', 'Approximation', 'Calculated']);
    for (const d of DEPTHS) expect(RANGE_BASIS[d].text).toMatch(/0\.5\/1bb and no ante/);
  });

  it('tells you when a hand never gets to a spot', () => {
    const text = (id: string, hand: string) => explain(getSpot(id)!, hand, getFrequencies(id, hand));
    expect(text('vsAllin:BTN:BB@15', '99')).toMatch(/don’t get here.*all-in right away/);
    expect(text('vsAllin:BTN:BB@15', '72o')).toMatch(/don’t get here.*is a fold/);
    expect(text('vsAllin:BTN:BB@15', 'AKo')).toMatch(/clear call/);
  });

  it('knows a type for every spot', () => {
    for (const s of ALL_SPOTS) expect(ALL_SPOT_TYPES).toContain(s.type);
  });
});

/**
 * Small blind against big blind with 10bb, blinds 0.5/1, no ante. Published chip-EV Nash charts go all-in with 58 to 58.7%
 * and call with 37.3 to 38% (pokrshark.com, pokerpro.tools, rangemyhand.com). The limits are from the push/fold tables of
 * holdemresources.net: the largest stack each hand goes all-in with.
 */
describe('10bb against published Nash charts (SB vs BB)', () => {
  it('goes all-in and calls as wide', () => {
    expect(Math.abs(share('RFI:SB@10', 'allin') - 58.4)).toBeLessThan(1);
    expect(Math.abs(share('vsAllin:BB:SB@10', 'call') - 37.4)).toBeLessThan(1);
  });

  it('agrees on the hands near the edge', () => {
    const limits = { K3s: 19.9, K2s: 19.3, Q4s: 16.3, Q3s: 13.5, J8o: 13.3, Q2s: 12.7, '97o': 10.8, '76o': 10.7, J3s: 10.6, T4s: 10.5, Q7o: 10.3, '84s': 10.1, Q6o: 9.6, T7o: 9 };
    for (const [hand, limit] of Object.entries(limits)) {
      if (limit > 10) expect(getFrequencies('RFI:SB@10', hand).allin, hand).toBeGreaterThanOrEqual(50);
      else expect(getFrequencies('RFI:SB@10', hand).allin, hand).toBeLessThan(50);
    }
  });
});

describe('nearestDepth', () => {
  it('compares stacks by ratio', () => {
    const cases: [number, Depth][] = [[3, 10], [10, 10], [12, 10], [12.5, 15], [15, 15], [19, 15], [20, 25], [31, 25], [32, 40], [50, 40], [62, 40], [65, 100], [250, 100]];
    for (const [bb, depth] of cases) expect(nearestDepth(bb), `${bb}bb`).toBe(depth);
  });
});
