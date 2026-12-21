import { describe, expect, it } from 'vitest';
import { ALL_HANDS, TOTAL_COMBOS, classify, combos, dealCardsForHand, gridPosition, handAt, parseHandClass } from './cards';
import { seededRandom } from './testUtils';

describe('cards', () => {
  it('has 169 unique hand classes covering 1326 combos', () => {
    expect(ALL_HANDS).toHaveLength(169);
    expect(new Set(ALL_HANDS).size).toBe(169);
    expect(ALL_HANDS.reduce((s, h) => s + combos(h), 0)).toBe(TOTAL_COMBOS);
  });

  it('lays out the grid with suited top-right and offsuit bottom-left', () => {
    expect(handAt(0, 0)).toBe('AA');
    expect(handAt(0, 1)).toBe('AKs');
    expect(handAt(1, 0)).toBe('AKo');
    expect(handAt(12, 12)).toBe('22');
    expect(handAt(5, 12)).toBe('92s');
  });

  it('gridPosition is the inverse of handAt', () => {
    for (let row = 0; row < 13; row++) {
      for (let col = 0; col < 13; col++) expect(gridPosition(handAt(row, col))).toEqual({ row, col });
    }
  });

  it('classifies concrete cards', () => {
    expect(classify({ rank: '5', suit: 'h' }, { rank: 'A', suit: 'h' })).toBe('A5s');
    expect(classify({ rank: 'K', suit: 'h' }, { rank: 'A', suit: 'c' })).toBe('AKo');
    expect(classify({ rank: '7', suit: 's' }, { rank: '7', suit: 'd' })).toBe('77');
  });

  it('deals cards matching the requested class', () => {
    const random = seededRandom(1);
    for (const hand of ALL_HANDS) {
      const [a, b] = dealCardsForHand(hand, random);
      expect(classify(a, b)).toBe(hand);
      expect(a.rank === b.rank && a.suit === b.suit).toBe(false);
    }
  });

  it('rejects invalid hand classes', () => {
    expect(() => parseHandClass('KAs')).toThrow();
    expect(() => parseHandClass('AKx')).toThrow();
    expect(() => parseHandClass('AAs')).toThrow();
  });
});
