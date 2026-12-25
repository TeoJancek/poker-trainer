import { describe, expect, it } from 'vitest';
import { parseScenario, situationOf } from '../../postflop/scenario';
import type { PostflopScenario } from '../../postflop/types';
import { barActionsFor, historyText, lineActions, tableModelFor } from './table';

const scenario = (id: string): PostflopScenario => {
  const s = parseScenario(id);
  if (!s) throw new Error(`Bad scenario ${id}`);
  return s;
};

const TURN = scenario('pf1:turn:BTNvBB:pfr:AhKd:Qs7h2c9d:x-b33-c/x');
const VS_CBET = scenario('pf1:vsCbet:BTNvBB:caller:AhTh:Qh7h2c:x-b50');
const CHECK_RAISED = scenario('pf1:turn:COvBB:pfr:AhAd:Qs7h2c9d:x-b33-c/x-b33-raise');

describe('tableModelFor', () => {
  it('seats a heads-up pot at a 6-max table with the board, pot and stacks', () => {
    const m = tableModelFor(TURN);
    expect(m.seats.map((s) => s.id)).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(m.seats.filter((s) => !s.folded).map((s) => s.id)).toEqual(['BTN', 'BB']);
    expect(m).toMatchObject({ heroId: 'BTN', dealerId: 'BTN', pot: 9.1, boardSeen: 3, unit: 'bb' });
    expect(m.board).toHaveLength(4);
    expect(m.totalPot).toBeUndefined();
    const btn = m.seats.find((s) => s.id === 'BTN')!;
    const villain = m.seats.find((s) => s.id === 'BB')!;
    expect(btn).toMatchObject({ stack: 95.7, bet: 0, active: true });
    expect(btn.action).toBeUndefined();
    expect(villain).toMatchObject({ stack: 95.7, bet: 0, action: 'Check', actionTone: 'passive' });
  });

  it('puts the bet in front of the bettor and counts it in the total pot', () => {
    const m = tableModelFor(VS_CBET);
    expect(m.pot).toBe(5.5);
    expect(m.totalPot).toBe(8.3);
    expect(m.boardSeen).toBe(0);
    expect(m.seats.find((s) => s.id === 'BTN')).toMatchObject({ bet: 2.8, stack: 94.7, action: 'Bet', actionTone: 'aggressive' });
    expect(m.seats.find((s) => s.id === 'BB')).toMatchObject({ bet: 0, action: 'Check', active: true });
  });

  it('always accounts for every chip', () => {
    for (const s of [TURN, VS_CBET, CHECK_RAISED]) {
      const m = tableModelFor(s);
      const live = m.seats.reduce((sum, seat) => sum + seat.stack + seat.bet, 0) + m.pot;
      expect(live).toBeCloseTo(600, 5);
      const { heroBet, villainBet, street } = situationOf(s);
      const last = (hero: boolean) => {
        const actor = hero ? m.heroId : m.seats.find((x) => !x.folded && x.id !== m.heroId)!.id;
        return lineActions(s).filter((a) => a.street === street && a.actor === actor).pop()?.to ?? 0;
      };
      expect(last(true)).toBe(heroBet);
      expect(last(false)).toBe(villainBet);
    }
  });
});

describe('history and buttons', () => {
  it('tells the hand so far in words', () => {
    expect(historyText(TURN)).toBe('BTN opened, BB called. Flop: BB checks, you bet 1.8bb, BB calls. Turn: BB checks.');
    expect(historyText(scenario('pf1:cbet:COvBTN:pfr:AhKd:Qs7h2c:'))).toBe('CO opened, BTN called. Flop: you act first.');
  });

  it('labels bets with their size in bb', () => {
    const actions = barActionsFor(situationOf(TURN).options);
    expect(actions.map((a) => `${a.label} ${a.detail ?? ''}`.trim())).toEqual(['Check', 'Bet 33% 3bb', 'Bet 50% 4.6bb', 'Bet 75% 6.8bb', 'Bet pot 9.1bb', 'All-in 95.7bb']);
    expect(actions.map((a) => a.shortcut)).toEqual(['C', '1', '2', '3', '4', 'A']);
  });

  it('shows what calls and raises cost', () => {
    const actions = barActionsFor(situationOf(VS_CBET).options);
    expect(actions.map((a) => a.label)).toEqual(['Fold', 'Call 2.8bb', 'Raise to 8.4bb', 'All-in']);
    expect(actions[2].detail).toBe('adds 8.4bb');
    // Chips already in front: the raise adds less than its total.
    const { heroBet, options } = situationOf(CHECK_RAISED);
    const raise = barActionsFor(options).find((a) => a.id === 'raise')!;
    const option = options.find((o) => o.choice === 'raise')!;
    expect(option.adds).toBeCloseTo(option.to - heroBet, 5);
    expect(raise.detail).toBe(`adds ${option.adds}bb`);
  });
});
