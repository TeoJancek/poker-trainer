/**
 * Validation of RANGE_DATA. If you edit rangeData.ts, run `npm test` to check your changes.
 */
import { describe, expect, it } from 'vitest';
import { ALL_HANDS, combos } from '../cards';
import { ACTION_KINDS, SPOTS, spotId, type Spot } from '../spots';
import type { Position } from '../positions';
import { getRange, rangeWidth } from './index';
import { RANGE_DATA } from './rangeData';

const width = (type: Spot['type'], hero: Position, villain?: Position) => rangeWidth(spotId(type, hero, villain));

describe('range data', () => {
  it('has data for every spot and no unknown spot ids', () => {
    const ids = SPOTS.map((s) => s.id).sort();
    expect(Object.keys(RANGE_DATA).sort()).toEqual(ids);
  });

  it.each(SPOTS.map((s) => [s.id, s] as const))('%s: every hand sums to 100%% with valid actions', (_id, spot) => {
    const range = getRange(spot.id);
    const allowed = new Set(spot.actions.map((a) => a.kind));
    expect(Object.keys(range)).toHaveLength(169);
    for (const hand of ALL_HANDS) {
      const f = range[hand];
      const sum = ACTION_KINDS.reduce((s, k) => s + f[k], 0);
      expect(sum, hand).toBeCloseTo(100, 5);
      for (const k of ACTION_KINDS) {
        expect(f[k], `${hand} ${k}`).toBeGreaterThanOrEqual(0);
        if (!allowed.has(k)) expect(f[k], `${hand} uses ${k}, which ${spot.id} does not offer`).toBe(0);
      }
    }
  });

  it('never folds AA and always folds 72o', () => {
    for (const spot of SPOTS) {
      expect(getRange(spot.id)['AA'].fold, spot.id).toBe(0);
      expect(getRange(spot.id)['72o'].fold, spot.id).toBe(100);
    }
  });

  it('opens wider the later the position (UTG < HJ < CO < BTN, SB > CO)', () => {
    expect(width('RFI', 'UTG')).toBeLessThan(width('RFI', 'HJ'));
    expect(width('RFI', 'HJ')).toBeLessThan(width('RFI', 'CO'));
    expect(width('RFI', 'CO')).toBeLessThan(width('RFI', 'BTN'));
    expect(width('RFI', 'SB')).toBeGreaterThan(width('RFI', 'CO'));
    expect(width('RFI', 'UTG')).toBeGreaterThan(12);
    expect(width('RFI', 'UTG')).toBeLessThan(22);
    expect(width('RFI', 'BTN')).toBeGreaterThan(38);
    expect(width('RFI', 'BTN')).toBeLessThan(55);
  });

  it('continues wider vs later openers', () => {
    expect(width('vsOpen', 'CO', 'UTG')).toBeLessThan(width('vsOpen', 'CO', 'HJ'));
    expect(width('vsOpen', 'BTN', 'UTG')).toBeLessThan(width('vsOpen', 'BTN', 'HJ'));
    expect(width('vsOpen', 'BTN', 'HJ')).toBeLessThan(width('vsOpen', 'BTN', 'CO'));
    const sb = (['UTG', 'HJ', 'CO', 'BTN'] as const).map((v) => width('vsOpen', 'SB', v));
    expect([...sb].sort((a, b) => a - b)).toEqual(sb);
    const bb = (['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const).map((v) => width('bbDefense', 'BB', v));
    expect([...bb].sort((a, b) => a - b)).toEqual(bb);
  });

  it('defends the BB wider than any cold-caller vs the same open', () => {
    for (const opener of ['UTG', 'HJ', 'CO'] as const) {
      expect(width('bbDefense', 'BB', opener)).toBeGreaterThan(width('vsOpen', 'BTN', opener));
    }
  });

  it('only continues vs a 3-bet with hands that were opened', () => {
    for (const spot of SPOTS.filter((s) => s.type === 'vs3bet')) {
      const open = getRange(spotId('RFI', spot.hero));
      const range = getRange(spot.id);
      for (const hand of ALL_HANDS) {
        if (range[hand].fold < 100) expect(open[hand].raise, `${spot.id} ${hand}`).toBeGreaterThan(0);
      }
    }
  });

  it('defends a sensible share of the opening range vs a 3-bet', () => {
    // share of the opening range (weighted by open frequency) that continues vs the 3-bet
    const defend = (hero: Position, villain: Position) => {
      const open = getRange(spotId('RFI', hero));
      const range = getRange(spotId('vs3bet', hero, villain));
      let opened = 0;
      let continued = 0;
      for (const hand of ALL_HANDS) {
        const w = combos(hand) * (open[hand].raise / 100);
        opened += w;
        continued += w * (1 - range[hand].fold / 100);
      }
      return continued / opened;
    };
    // in position vs a (wider) blind 3-bet you continue more than out of position vs a later seat
    for (const opener of ['UTG', 'HJ', 'CO'] as const) {
      expect(defend(opener, 'BB')).toBeGreaterThan(defend(opener, 'BTN'));
    }
    expect(defend('UTG', 'BB')).toBeLessThan(defend('BTN', 'BB'));
    for (const spot of SPOTS.filter((s) => s.type === 'vs3bet')) {
      const d = defend(spot.hero, spot.villain!);
      expect(d, spot.id).toBeGreaterThan(0.25);
      expect(d, spot.id).toBeLessThan(0.65);
    }
  });
});
