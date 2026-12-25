import { describe, expect, it } from 'vitest';
import { cardCode, cardToId, idToCard, isScenarioId, parseScenario, scenarioId, situationOf } from './scenario';

const state = (id: string) => situationOf(parseScenario(id)!);

describe('scenario ids', () => {
  it('maps cards both ways', () => {
    for (let id = 0; id < 52; id++) expect(cardToId(idToCard(id))).toBe(id);
    expect(cardCode(51)).toBe('Ac');
    expect(cardCode(0)).toBe('2s');
  });

  it('round-trips', () => {
    for (const id of ['pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:x', 'pf1:cbet:COvBTN:pfr:AhKd:Qs7h2c:', 'pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d3s:x-b33-c/x-b75-c/x']) {
      expect(scenarioId(parseScenario(id)!)).toBe(id);
    }
  });

  it('rejects broken ids', () => {
    for (const id of [
      'RFI:BTN',
      'pf1:cbet:BTNvBB:pfr:AhAh:Qs7h2c:x', // same card twice
      'pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:', // not hero's turn
      'pf1:cbet:BTNvBB:caller:AhKd:Qs7h2c:', // the caller can't c-bet
      'pf1:vsCbet:BTNvBB:caller:AhKd:Qs7h2c:', // no bet to face
      'pf1:turn:BTNvBB:pfr:AhKd:Qs7h2c9d:x-b33/x', // flop not finished
      'pf1:turn:BTNvBB:pfr:AhKd:Qs7h2c9d:x-allin-c/x', // already all-in
      'pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d:x-b33-c/x',
    ]) expect(isScenarioId(id), id).toBe(false);
  });
});

describe('chips', () => {
  it('BTN vs BB: 5.5bb pot, bet sizes from the pot', () => {
    const s = state('pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:x');
    expect(s).toMatchObject({ pot: 5.5, heroStack: 97.5, villainStack: 97.5, toCall: 0, hero: 'BTN', villain: 'BB', heroInPosition: true });
    expect(s.options.map((o) => [o.choice, o.to])).toEqual([['check', 0], ['b33', 1.8], ['b50', 2.8], ['b75', 4.1], ['b100', 5.5], ['allin', 97.5]]);
  });

  it('facing a c-bet: call, raise to 3x, all-in', () => {
    const s = state('pf1:vsCbet:BTNvBB:caller:AhKd:Qs7h2c:x-b50');
    expect(s).toMatchObject({ pot: 8.3, potBeforeStreet: 5.5, toCall: 2.8, villainBet: 2.8 });
    expect(s.options.map((o) => [o.choice, o.to])).toEqual([['fold', 0], ['call', 2.8], ['raise', 8.4], ['allin', 97.5]]);
  });

  it('carries the pot over streets and conserves chips', () => {
    const s = state('pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d3s:x-b33-c/x-b75-c/x');
    expect(s.pot).toBe(22.7); // 5.5 + 2×1.8 = 9.1, then + 2×6.8
    expect(s.pot + s.heroStack + s.villainStack).toBeCloseTo(200.5, 5);
  });

  it('CO vs BTN: the raiser is out of position in a 6.5bb pot', () => {
    expect(state('pf1:cbet:COvBTN:pfr:AhKd:Qs7h2c:')).toMatchObject({ pot: 6.5, heroInPosition: false });
  });
});
