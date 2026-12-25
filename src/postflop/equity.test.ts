import { describe, expect, it } from 'vitest';
import type { CardId } from '../engine/types';
import { computeEquity, rangeEquity } from './equity';
import { combosOf, preflopRange } from './ranges';
import { MATCHUPS, type WeightedCombo } from './types';

const RANKS = '23456789TJQKA';
const cards = (text: string): CardId[] => (text.match(/../g) ?? []).map((c) => RANKS.indexOf(c[0]) * 4 + 'shdc'.indexOf(c[1]));
const hole = (text: string) => cards(text) as [CardId, CardId];
const range = (...hands: string[]): WeightedCombo[] => hands.flatMap((h) => combosOf(h).map((c) => ({ cards: c, weight: 1 })));
const equity = (mine: string, board: string, theirs: WeightedCombo[], seed = 1) => computeEquity({ hole: hole(mine), board: cards(board), range: theirs, seed });

describe('computeEquity', () => {
  it('matches well-known preflop match-ups', () => {
    expect(equity('AsAh', '', range('KK')).equity).toBeCloseTo(0.82, 1);
    expect(Math.abs(equity('AsAh', '', range('KK')).equity - 0.82)).toBeLessThan(0.01);
    expect(Math.abs(equity('AsKs', '', range('QQ')).equity - 0.46)).toBeLessThan(0.012);
    expect(Math.abs(equity('7s2h', '', range('AA')).equity - 0.12)).toBeLessThan(0.012);
  });

  it('counts turn and river exactly', () => {
    // Nut flush draw against a set that can also fill up: 7 of 44 rivers win (9 hearts minus the two that pair the board).
    const turn = equity('AhKh', '7h2h9cJd', [{ cards: hole('9s9d'), weight: 1 }]);
    expect(turn).toMatchObject({ exact: true, samples: 44 });
    expect(turn.equity).toBeCloseTo(7 / 44, 10);
    expect(equity('AhKh', '7h2h9cJd3s', range('QQ')).equity).toBe(0);
    expect(equity('AhKh', 'QcJcTc2d3s', range('AKo')).equity).toBe(0.5);
  });

  it('enumerates small flop ranges and agrees with the simulation', () => {
    const exact = equity('JhTh', 'Qh9c2h', range('AA'));
    expect(exact.exact).toBe(true);
    const wide = preflopRange('BTNvBB', 'caller');
    const a = computeEquity({ hole: hole('JhTh'), board: cards('Qh9c2h'), range: wide, seed: 3 });
    const b = computeEquity({ hole: hole('JhTh'), board: cards('Qh9c2h'), range: wide, seed: 3, samples: 1_000_000 });
    expect([a.exact, b.exact]).toEqual([false, true]);
    expect(Math.abs(a.equity - b.equity)).toBeLessThan(0.015);
  });

  it('gives the same answer for the same seed', () => {
    const wide = preflopRange('COvBB', 'caller');
    expect(equity('AsKd', '', wide, 7)).toEqual(equity('AsKd', '', wide, 7));
    expect(equity('AsKd', '', wide, 7).equity).not.toBe(equity('AsKd', '', wide, 8).equity);
  });

  it('ignores blocked combos and respects weights', () => {
    expect(equity('AsAh', '2c3c4d5d9h', [{ cards: hole('AsKd'), weight: 1 }])).toMatchObject({ samples: 0, equity: 0.5 });
    const mixed: WeightedCombo[] = [
      { cards: hole('KsKd'), weight: 0.75 },
      { cards: hole('2s2d'), weight: 0.25 },
    ];
    expect(equity('QsQh', '7c8h9dJsTc', mixed).equity).toBeGreaterThan(0.99); // Q makes a straight, K doesn't beat it
    expect(equity('QsQh', '3c8h9dJs4c', mixed).equity).toBeCloseTo(0.25, 10);
  });
});

describe('range equity', () => {
  it('knows whose board it is', () => {
    const on = (board: string) => rangeEquity(preflopRange('COvBTN', 'pfr'), preflopRange('COvBTN', 'caller'), cards(board), 1);
    expect(on('AhKd7c')).toBeGreaterThan(0.5);
    expect(on('6h5d4c')).toBeLessThan(0.5);
  });
});

describe('preflop ranges', () => {
  it('come from the charts, without dead cards', () => {
    for (const matchup of MATCHUPS)
      for (const role of ['pfr', 'caller'] as const) {
        const dead = cards('AhKd7c');
        const combos = preflopRange(matchup, role, dead);
        expect(combos.length).toBeGreaterThan(80);
        expect(combos.every((c) => c.weight > 0 && c.weight <= 1 && !c.cards.some((x) => dead.includes(x)))).toBe(true);
      }
    // The big blind 3-bets aces, so they are not in the calling range.
    expect(preflopRange('BTNvBB', 'caller').some((c) => c.cards.every((x) => x >= 48))).toBe(false);
    expect(preflopRange('BTNvBB', 'pfr').filter((c) => c.cards.every((x) => x >= 48))).toHaveLength(6);
  });
});
