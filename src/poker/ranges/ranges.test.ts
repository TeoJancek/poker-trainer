/**
 * Validation of RANGE_DATA. If you edit rangeData.ts, run `npm test` to check your changes.
 */
import { describe, expect, it } from 'vitest';
import { ALL_HANDS, combos, parseHandClass, rankIndex } from '../cards';
import { ACTION_KINDS, SPOTS, entryRangeSpotId, getSpot, spotId, type Spot } from '../spots';
import type { Position } from '../positions';
import { getRange, rangeSummary, rangeWidth } from './index';
import { RANGE_DATA } from './rangeData';

const width = (type: Spot['type'], hero: Position, ...others: Position[]) => rangeWidth(spotId(type, hero, ...others));
const ofType = (type: Spot['type']) => SPOTS.filter((s) => s.type === type);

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

  it('never folds AA and never plays 72o', () => {
    for (const spot of SPOTS) {
      const range = getRange(spot.id);
      expect(range['AA'].fold, spot.id).toBe(0);
      expect(range['72o'].fold + range['72o'].check, spot.id).toBe(100);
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

  it('only continues vs a 3-bet / 4-bet with hands that got there (opened / 3-bet)', () => {
    for (const spot of SPOTS.filter((s) => s.type === 'vs3bet' || s.type === 'vs4bet')) {
      const entry = getRange(entryRangeSpotId(spot)!);
      const range = getRange(spot.id);
      for (const hand of ALL_HANDS) {
        if (range[hand].fold < 100) expect(entry[hand].raise, `${spot.id} ${hand}`).toBeGreaterThan(0);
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

  // ───────────── v2 spot types ─────────────
  it('iso-raises roughly your opening range vs one limper (HJ/CO/BTN)', () => {
    for (const spot of ofType('vsLimp').filter((s) => s.others.length === 1 && s.hero !== 'SB')) {
      const ratio = rangeSummary(spot.id).raise / width('RFI', spot.hero);
      expect(ratio, spot.id).toBeGreaterThan(0.6);
      expect(ratio, spot.id).toBeLessThan(1.3);
    }
  });

  it('iso-raises tighter vs two limpers than vs one', () => {
    expect(rangeSummary('vsLimp:CO:UTG+HJ').raise).toBeLessThan(rangeSummary('vsLimp:CO:UTG').raise);
    expect(rangeSummary('vsLimp:BTN:UTG+HJ').raise).toBeLessThan(rangeSummary('vsLimp:BTN:UTG').raise);
    expect(rangeSummary('vsLimp:SB:UTG+BTN').raise).toBeLessThan(rangeSummary('vsLimp:SB:UTG').raise);
  });

  it('only overlimps small pairs and suited aces / connectors', () => {
    for (const spot of ofType('vsLimp')) {
      const range = getRange(spot.id);
      for (const hand of ALL_HANDS) {
        if (range[hand].call === 0) continue;
        const { high, low, pair, suited } = parseHandClass(hand);
        const ok = pair ? rankIndex(high) >= rankIndex('8') : suited && (high === 'A' || rankIndex(low) - rankIndex(high) <= 2);
        expect(ok, `${spot.id} overlimps ${hand}`).toBe(true);
      }
    }
  });

  it('never folds in the BB vs limpers, and raises less vs more limpers', () => {
    for (const spot of ofType('bbVsLimp')) {
      for (const hand of ALL_HANDS) expect(getRange(spot.id)[hand].fold, `${spot.id} ${hand}`).toBe(0);
    }
    expect(width('bbVsLimp', 'BB', 'UTG', 'BTN')).toBeLessThan(width('bbVsLimp', 'BB', 'UTG'));
    expect(width('bbVsLimp', 'BB', 'UTG')).toBeLessThan(width('bbVsLimp', 'BB', 'BTN'));
  });

  it('continues tighter vs an open + a caller than vs the open alone', () => {
    for (const spot of ofType('squeeze')) {
      const [opener] = spot.others;
      const single = spot.hero === 'BB' ? spotId('bbDefense', 'BB', opener) : spotId('vsOpen', spot.hero, opener);
      if (!getSpot(single)) continue;
      expect(rangeWidth(spot.id), spot.id).toBeLessThan(rangeWidth(single));
    }
  });

  it('jams KK+ vs a 4-bet', () => {
    for (const spot of ofType('vs4bet')) {
      for (const hand of ['AA', 'KK', 'AKs']) expect(getRange(spot.id)[hand].allin, `${spot.id} ${hand}`).toBe(100);
    }
  });

  it('cold 4-bets only a tiny, strong range', () => {
    for (const spot of ofType('cold4bet')) {
      expect(rangeWidth(spot.id), spot.id).toBeLessThan(4);
      expect(getRange(spot.id)['KK'].raise, spot.id).toBe(100);
    }
  });
});
