import { describe, expect, it } from 'vitest';
import { getSpot, SPOTS, type Spot } from '../../poker/spots';
import { chipStacks, MAX_STACK } from './chips';
import { describeTable } from './describe';
import { seatSlots } from './layout';
import { spotBarActions, spotToTable } from './spotTable';

const spot = (id: string): Spot => getSpot(id)!;
const texts = (id: string) => spotBarActions(spot(id)).map((a) => [a.label.replace('\u00a0', ' '), a.detail]);

describe('spotToTable', () => {
  it('builds the table hero sees: blinds, bets, folds and the pot with every bet in it', () => {
    const m = spotToTable(spot('squeeze:BB:CO+BTN'));
    expect(m).toMatchObject({ heroId: 'BB', dealerId: 'BTN', pot: 6.5 });
    expect(m.board).toBeUndefined();
    expect(m.totalPot).toBeUndefined();
    expect(m.seats.map((s) => [s.id, s.bet, s.stack, s.folded, s.action, s.actionTone, s.active])).toEqual([
      ['UTG', 0, 100, true, 'Fold', undefined, false],
      ['HJ', 0, 100, true, 'Fold', undefined, false],
      ['CO', 2.5, 97.5, false, 'Raise', 'aggressive', false],
      ['BTN', 2.5, 97.5, false, 'Call', 'passive', false],
      ['SB', 0.5, 99.5, true, 'Fold', undefined, false],
      ['BB', 1, 99, false, undefined, undefined, true],
    ]);
  });

  it('keeps chips and stacks at 100bb per seat in every spot', () => {
    for (const s of SPOTS) for (const seat of spotToTable(s).seats) expect(seat.bet + seat.stack, s.id).toBe(100);
  });
});

describe('spotBarActions', () => {
  it('shows "raise to" totals and what hero adds on top of the blind or an earlier bet', () => {
    expect(texts('RFI:CO')).toEqual([['Fold', undefined], ['Raise to 2.5bb', 'adds 2.5bb']]);
    expect(texts('RFI:SB')[1]).toEqual(['Raise to 3bb', 'adds 2.5bb']);
    expect(texts('bbDefense:BB:BTN')).toEqual([['Fold', undefined], ['Call', 'adds 1.5bb'], ['3-bet to 10bb', 'adds 9bb']]);
    expect(texts('bbVsLimp:BB:UTG')).toEqual([['Check', undefined], ['Raise to 4bb', 'adds 3bb']]);
    expect(texts('vs3bet:CO:BTN')[2]).toEqual(['4-bet to 19bb', 'adds 16.5bb']);
    expect(texts('vs4bet:BTN:CO')).toEqual([['Fold', undefined], ['Call', 'adds 11.5bb'], ['All-in 100bb', 'adds 92.5bb']]);
    expect(texts('RFI:CO@15')).toEqual([['Fold', undefined], ['Raise to 2bb', 'adds 2bb'], ['All-in 15bb', 'adds 15bb']]);
    expect(texts('vsAllin:BB:SB@10')).toEqual([['Fold', undefined], ['Call', 'adds 9bb']]);
  });

  it('keeps the action kinds and gives screen readers the full text', () => {
    for (const s of SPOTS) expect(spotBarActions(s).map((a) => a.id)).toEqual(s.actions.map((a) => a.kind));
    expect(spotBarActions(spot('bbDefense:BB:BTN'))[2].ariaLabel).toBe('3-bet to 10bb, adds 9bb');
  });
});

describe('chipStacks', () => {
  it('picks chips from big to small', () => {
    expect(chipStacks(2.5)).toEqual([[1, 1, 0.5]]);
    expect(chipStacks(19)).toEqual([[5, 5, 5], [1, 1, 1, 1]]);
    expect(chipStacks(0)).toEqual([]);
    expect(chipStacks(0.1)).toEqual([[0.5]]);
  });

  it('never needs more than the allowed stacks', () => {
    for (let a = 0.5; a <= 600; a += 0.5) {
      const two = chipStacks(a);
      expect(two.length).toBeLessThanOrEqual(2);
      for (const s of [...two, ...chipStacks(a, 1)]) {
        expect(s.length).toBeGreaterThan(0);
        expect(s.length).toBeLessThanOrEqual(MAX_STACK);
      }
      expect(chipStacks(a, 1)).toHaveLength(1);
    }
  });
});

describe('seatSlots', () => {
  it('puts the hero at the bottom and everyone else clockwise', () => {
    expect(seatSlots(6, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seatSlots(6, 5)).toEqual([1, 2, 3, 4, 5, 0]);
    expect(seatSlots(2, 1)).toEqual([3, 0]);
    expect(seatSlots(3, 1)).toEqual([4, 0, 2]);
  });
});

describe('describeTable', () => {
  it('reads the pot, the board and every seat', () => {
    expect(
      describeTable({
        heroId: 'BB',
        dealerId: 'BTN',
        pot: 9.1,
        totalPot: 16,
        board: [
          { rank: 'T', suit: 's' },
          { rank: 'A', suit: 'h' },
          { rank: '2', suit: 'c' },
        ],
        seats: [
          { id: 'BTN', label: 'BTN', stack: 88.8, bet: 6.9, folded: false, action: 'Bet' },
          { id: 'SB', label: 'SB', stack: 99.5, bet: 0, folded: true },
          { id: 'BB', label: 'BB', stack: 95.7, bet: 0, folded: false, active: true },
        ],
      }),
    ).toBe(
      'Poker table. Pot 9.1bb, 16bb with bets. Board: 10 of spades, ace of hearts, 2 of clubs. BTN: bet 6.9bb, 88.8bb behind. SB: folded. You, BB: 95.7bb behind, to act.',
    );
  });
});
