import { describe, expect, it } from 'vitest';
import { SPOTS, SPOT_TYPES, describeAction, getSpot, seatStates, type Spot } from './spots';

const spot = (id: string): Spot => {
  const s = getSpot(id);
  if (!s) throw new Error(`missing ${id}`);
  return s;
};
const sizes = (id: string) => Object.fromEntries(spot(id).actions.map((a) => [a.label, a.sizeBb]));

describe('spots', () => {
  it('has 71 unique spots covering every spot type', () => {
    expect(SPOTS).toHaveLength(71);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(71);
    for (const t of SPOT_TYPES) expect(SPOTS.some((s) => s.type === t), t).toBe(true);
  });

  it('sizes iso-raises: 3.5bb + 1 per extra limper, +1 out of position', () => {
    expect(sizes('vsLimp:BTN:UTG')).toEqual({ Fold: 0, Overlimp: 1, 'Iso-raise': 3.5 });
    expect(sizes('vsLimp:BTN:UTG+HJ')['Iso-raise']).toBe(4.5);
    expect(sizes('vsLimp:SB:UTG')['Iso-raise']).toBe(4.5);
    expect(sizes('vsLimp:SB:UTG+BTN')['Iso-raise']).toBe(5.5);
  });

  it('sizes BB raises vs limpers: 4bb + 1 per extra limper, and offers check (no fold)', () => {
    expect(sizes('bbVsLimp:BB:CO')).toEqual({ Check: 1, Raise: 4 });
    expect(sizes('bbVsLimp:BB:UTG+BTN').Raise).toBe(5);
  });

  it('sizes squeezes: 3-bet size + one open per caller', () => {
    expect(sizes('squeeze:BTN:HJ+CO')).toEqual({ Fold: 0, Call: 2.5, Squeeze: 10 });
    expect(sizes('squeeze:SB:CO+BTN').Squeeze).toBe(12.5);
    expect(sizes('squeeze:BB:BTN+SB').Squeeze).toBe(12.5);
  });

  it('offers fold / call / 5-bet all-in (100bb) vs a 4-bet', () => {
    expect(sizes('vs4bet:BTN:CO')).toEqual({ Fold: 0, Call: 19, 'All-in': 100 });
    expect(sizes('vs4bet:BB:BTN')).toEqual({ Fold: 0, Call: 22, 'All-in': 100 });
  });

  it('offers only fold / cold 4-bet', () => {
    expect(spot('cold4bet:BTN:HJ+CO').actions.map((a) => a.kind)).toEqual(['fold', 'raise']);
  });

  it('puts limpers’ chips and labels on the table', () => {
    const seats = Object.fromEntries(seatStates(spot('vsLimp:BTN:UTG+HJ')).map((s) => [s.position, s]));
    expect(seats.UTG).toMatchObject({ bet: 1, folded: false, lastAction: 'Limp 1' });
    expect(seats.HJ).toMatchObject({ bet: 1, lastAction: 'Limp 1' });
    expect(seats.CO.folded).toBe(true);
    expect(seats.SB).toMatchObject({ bet: 0.5, folded: false });
    expect(seats.BB).toMatchObject({ bet: 1, folded: false });
  });

  it('shows the 4-bettor’s chips and folds everyone else vs a 4-bet', () => {
    const seats = Object.fromEntries(seatStates(spot('vs4bet:BTN:CO')).map((s) => [s.position, s]));
    expect(seats.CO).toMatchObject({ bet: 19, lastAction: '4-bet 19' });
    expect(seats.BTN).toMatchObject({ bet: 7.5, lastAction: '3-bet 7.5' });
    expect(seats.SB.folded && seats.BB.folded && seats.UTG.folded).toBe(true);
  });

  it('describes the action before hero', () => {
    expect(describeAction(spot('vsLimp:BTN:UTG+HJ'))).toBe('UTG limps, HJ limps, folds to you.');
    expect(describeAction(spot('squeeze:BTN:HJ+CO'))).toBe('HJ raises to 2.5bb, CO calls.');
    expect(describeAction(spot('vs4bet:BTN:CO'))).toBe('CO raises to 2.5bb, you 3-bet to 7.5bb, CO 4-bets to 19bb.');
    expect(describeAction(spot('cold4bet:BB:CO+BTN'))).toBe('CO raises to 2.5bb, BTN 3-bets to 7.5bb, folds to you.');
    expect(describeAction(spot('vsOpen:BTN:UTG'))).toBe('UTG raises to 2.5bb, folds to you.');
    expect(describeAction(spot('vs3bet:UTG:BB'))).toBe('You opened 2.5bb, BB 3-bets to 10bb.');
    expect(describeAction(spot('RFI:CO'))).toBe('Folded to you.');
  });

  it('keeps v1 spot ids unchanged (saved history stays valid)', () => {
    for (const id of ['RFI:UTG', 'vsOpen:BTN:CO', 'bbDefense:BB:SB', 'vs3bet:UTG:BB']) expect(getSpot(id)).toBeDefined();
  });
});

describe('keyboard shortcuts', () => {
  it('maps every action of a spot to a distinct key', async () => {
    const { ACTION_KEYS } = await import('../components/ActionBar');
    for (const spot of SPOTS) {
      const keys = spot.actions.map((a) => ACTION_KEYS[a.kind]);
      expect(new Set(keys).size, spot.id).toBe(keys.length);
    }
  });
});
