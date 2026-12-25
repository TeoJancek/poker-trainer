import { describe, expect, it } from 'vitest';
import { handStates } from '../../play/table';
import { HERO_SEAT } from '../../play/types';
import { actionSentence, actionText, buildReplay, decisionAt, gradedSteps, isBest, outcomeText, priceText, replayOf, resultSentences, signedAmount, signedBb, stepFromParam, stepOfAction, stepSentence, stepTable, stepToParam, streetStep } from './replay';
import { decision, makeHand, playSession } from './testHands';

/** Hero on the button raises, the big blind calls, checks the flop, calls a bet and folds the turn. */
const raised = makeHand({ stacks: [10000, 10000, 10000], actions: 'r250 f c x b300 c x b900 f', decisions: [decision(0, 'correct'), decision(4, 'mistake', 2, 'flop')] });

describe('buildReplay', () => {
  it('has a step for the blinds, every action, every new card and the result', () => {
    const { steps } = buildReplay(raised);
    expect(steps.map((s) => (s.action ? s.action.type : s.street))).toEqual(['preflop', 'raise', 'fold', 'call', 'flop', 'check', 'bet', 'call', 'turn', 'check', 'bet', 'fold', 'result']);
    expect(steps.map((s) => s.board.length)).toEqual([0, 0, 0, 0, 3, 3, 3, 3, 4, 4, 4, 4, 4]);
  });

  it('shows the last call of a street with its chips, then collects them', () => {
    const { steps } = buildReplay(raised);
    expect(steps[3].seats.map((s) => s.bet)).toEqual([250, 50, 250]);
    expect(steps[3].pot).toBe(0);
    expect(steps[4].seats.map((s) => s.bet)).toEqual([0, 0, 0]);
    expect(steps[4].pot).toBe(550);
  });

  it('knows the price of every action', () => {
    const { steps } = buildReplay(raised);
    expect(steps[1].action).toMatchObject({ index: 0, toCall: 100, potBefore: 150, added: 250 });
    expect(steps[3].action).toMatchObject({ toCall: 150, potBefore: 400, added: 150, to: 250 });
    expect(steps[7].action).toMatchObject({ toCall: 300, potBefore: 850 });
    expect(priceText(raised, steps[7].action!)).toBe('Pot 8.5bb, 3bb to call');
  });

  it('agrees with the engine: every chip, in cash and Sit & Go hands', () => {
    for (const { hands } of [playSession('cash', 60, 5), playSession('sng', 60, 6)]) {
      for (const hand of hands) {
        const replay = buildReplay(hand);
        const states = handStates(hand);
        const total = hand.seats.reduce((sum, s) => sum + s.stack, 0);
        replay.steps.forEach((step, i) => {
          const middle = i === replay.steps.length - 1 ? 0 : step.pot;
          // Before the refund an uncalled bet is still in front of the player.
          expect(step.seats.reduce((sum, s) => sum + s.stack + s.bet, middle)).toBe(total);
          expect(step.seats.every((s) => s.stack >= 0 && s.bet >= 0)).toBe(true);
          const after = step.action && states[step.action.index + 1];
          if (after && after.toAct !== null && after.street === step.street) {
            expect(step.seats.map((s) => [s.stack, s.bet, s.folded])).toEqual(after.players.map((p) => [p.stack, p.streetBet, p.folded]));
          }
        });
        const last = replay.steps[replay.steps.length - 1];
        expect(last.seats[HERO_SEAT].stack - hand.seats[HERO_SEAT].stack).toBe(hand.net);
        expect(replay.steps.filter((s) => s.action)).toHaveLength(states.length - 1);
      }
    }
  });

  it('deals an all-in out street by street and pays side pots', () => {
    // Bruno is short with aces: he wins the main pot, hero beats Ava for the side pot.
    const hand = makeHand({ stacks: [10000, 6000, 2000], cards: 'Ks Kh Qs Qh As Ah 2c 7d 9s 3c 4d', actions: 'r10000 c c' });
    const replay = buildReplay(hand);
    expect(replay.steps.map((s) => s.board.length)).toEqual([0, 0, 0, 0, 3, 4, 5, 5]);
    expect(replay.totalPot).toBe(14000);
    expect(replay.shown.sort()).toEqual([0, 1, 2]);
    expect(replay.steps[7].seats.map((s) => s.won)).toEqual([8000, undefined, 6000]);
    expect(resultSentences(replay).map((l) => l.text)).toEqual(expect.arrayContaining(['40bb goes back to you', 'You show pair of kings', 'Bruno shows pair of aces', 'You win 80bb', 'Bruno wins 60bb']));
  });

  it('starts with the blinds when nobody can act', () => {
    const hand = makeHand({ stacks: [50, 100], actions: '' });
    expect(buildReplay(hand).steps.map((s) => s.street)).toEqual(['preflop', 'flop', 'turn', 'river', 'result']);
  });

  it('gives up on damaged and unfinished hands', () => {
    expect(() => buildReplay({ ...raised, actions: 'r250 f' })).toThrow();
    for (const actions of ['r250 f', 'x x x', 'zzz', 'r1 f f', `${raised.actions} f`]) expect(replayOf({ ...raised, actions })).toBeNull();
    expect(replayOf({ ...raised, cards: raised.cards.map(() => 7) })).toBeNull();
    expect(replayOf(raised)).not.toBeNull();
  });
});

describe('steps', () => {
  const replay = buildReplay(raised);

  it('finds streets, decisions and linked actions', () => {
    expect(streetStep(replay, 'flop')).toBe(4);
    expect(streetStep(replay, 'river')).toBe(-1);
    expect(streetStep(replay, 'result')).toBe(12);
    expect(gradedSteps(replay).map((g) => [g.step, g.decision.index])).toEqual([[1, 0], [6, 4]]);
    // Hero's call on another index isn't graded: just not marked.
    expect(decisionAt(raised, replay.steps[10])).toBeUndefined();
    expect(stepOfAction(replay, 4)).toBe(6);
  });

  it('reads and writes the step of a link', () => {
    expect(stepFromParam(replay, '5')).toBe(6);
    expect(stepToParam(replay, 6)).toBe('5');
    expect(stepToParam(replay, 0)).toBe('0');
    expect(stepToParam(replay, 4)).toBe('3'); // the flop: back to the action before it
    for (const bad of [null, '', '-1', 'x', '1.5', '99', '0']) expect(stepFromParam(replay, bad)).toBe(0);
  });
});

describe('stepTable', () => {
  const replay = buildReplay(raised);

  it('shows names, positions, tags, bets and who acts', () => {
    const table = stepTable(replay, 1);
    expect(table).toMatchObject({ heroId: 'hero', dealerId: 'hero', unit: 'bb', pot: 4, board: [] });
    expect(table.totalPot).toBeUndefined();
    expect(table.seats[0]).toMatchObject({ name: 'You', label: 'BTN', stack: 97.5, bet: 2.5, action: 'Raise 2.5bb', actionTone: 'aggressive', active: true });
    expect(table.seats[1]).toMatchObject({ name: 'Ava', label: 'SB', tag: 'Nit', bet: 0.5, folded: false });
    expect(table.seats[1].active).toBe(false);
    expect(table.toPot).toEqual([]);
  });

  it('keeps bets apart from the pot after the flop, and only turns over new cards', () => {
    expect(stepTable(replay, 4)).toMatchObject({ pot: 5.5, boardSeen: 0, toPot: [{ amount: 2.5 }, { amount: 0.5 }, { amount: 2.5 }] });
    expect(stepTable(replay, 6)).toMatchObject({ pot: 5.5, totalPot: 8.5, boardSeen: 3 });
    expect(stepTable(replay, 8)).toMatchObject({ pot: 11.5, boardSeen: 3 });
  });

  it('shows the winner and the pot at the end', () => {
    const table = stepTable(replay, 12);
    expect(table).toMatchObject({ pot: 11.5, toPot: [], toWinners: [{ seatId: 'hero', amount: 11.5 }] });
    expect(table.seats[0]).toMatchObject({ stack: 106, live: { winner: true } });
    expect(table.seats[2]).toMatchObject({ folded: true });
    expect(table.seats[2].live.cards).toBeUndefined(); // folded cards stay secret
  });

  it('keeps cards face down until they are shown, unless asked', () => {
    const cards = (index: number, all?: boolean) => stepTable(replay, index, all).seats.map((s) => (Array.isArray(s.live.cards) ? 'up' : s.live.cards));
    expect(cards(1)).toEqual(['up', 'down', 'down']);
    expect(cards(2)).toEqual(['up', 'out', 'down']);
    expect(cards(3)).toEqual(['up', undefined, 'down']);
    expect(cards(3, true)).toEqual(['up', 'up', 'up']);
    const showdown = buildReplay(makeHand({ stacks: [10000, 10000], cards: 'As Ah Ks Kh 2c 7d 9s 3c 4d', actions: 'c x x x x x x x' }));
    const last = stepTable(showdown, showdown.steps.length - 1);
    expect(last.seats.map((s) => s.live)).toMatchObject([{ hand: 'Pair', winner: true, used: [true, true] }, { hand: 'Pair', cards: [{ rank: 'K' }, { rank: 'K' }] }]);
    expect(last.usedBoard!.filter(Boolean)).toHaveLength(3);
    expect(stepTable(showdown, 3).seats[1].live).toEqual({ dealt: 1, cards: 'down' });
  });

  it('uses chips in a Sit & Go', () => {
    const hand = makeHand({ game: 'sng', stacks: [1500, 1500], smallBlind: 25, bigBlind: 50, actions: 'r1500 f' });
    expect(stepTable(buildReplay(hand), 1)).toMatchObject({ unit: '', chipUnit: 50, pot: 1550, seats: [{ stack: 0, bet: 1500, action: 'All-in 1,500' }, { bet: 50 }] });
  });
});

describe('words', () => {
  it('says what everyone did', () => {
    const { steps } = buildReplay(raised);
    expect(steps.flatMap((s) => (s.action ? [actionSentence(raised, s.action)] : []))).toEqual([
      'You raise to 2.5bb',
      'Ava folds',
      'Bruno calls 1.5bb',
      'Bruno checks',
      'You bet 3bb',
      'Bruno calls 3bb',
      'Bruno checks',
      'You bet 9bb',
      'Bruno folds',
    ]);
    expect(actionText(raised, steps[1].action!)).toBe('Raise to 2.5bb');
  });

  it('gives chips with their size in bb in a Sit & Go, and says all-in', () => {
    const hand = makeHand({ game: 'sng', stacks: [1500, 900], smallBlind: 25, bigBlind: 50, actions: 'r1500 c' });
    const replay = buildReplay(hand);
    expect(stepSentence(replay, 1)).toBe('You raise to 1,500 and are all-in');
    expect(stepSentence(replay, 2)).toBe('Ava calls 850 and is all-in');
    expect(actionText(hand, replay.steps[1].action!)).toBe('Raise to 1,500 (30bb), all-in');
    expect(signedAmount(hand, -850)).toBe('−850');
  });

  it('knows when you did what the coach likes best', () => {
    const at = (did: string, best: string, allIn = false) => isBest(did, { allIn }, best);
    expect([at('Call 3bb', 'Call'), at('Raise to 300 (3bb)', 'Raise to 300'), at('Raise to 1,500 (30bb), all-in', 'All-in', true), at('Fold', '')]).toEqual([true, true, true, true]);
    expect([at('Raise to 3,000 (30bb)', 'Raise to 3'), at('Call 3bb', 'Fold'), at('Bet 3bb', 'All-in')]).toEqual([false, false, false]);
  });

  it('says how it ended for you', () => {
    const outcome = (h: Parameters<typeof makeHand>[0]) => outcomeText(buildReplay(makeHand(h)));
    const heads = [10000, 10000];
    expect(outcomeText(buildReplay(raised))).toBe('Won on the turn');
    expect(outcome({ stacks: heads, actions: 'f' })).toBe('Folded preflop');
    expect(outcome({ stacks: heads, actions: 'r250 f' })).toBe('Won preflop');
    expect(outcome({ stacks: heads, actions: 'c x b100 f' })).toBe('Folded on the flop');
    expect(outcome({ stacks: heads, cards: 'As Ah Ks Kh 2c 7d 9s 3c 4d', actions: 'c x x x x x x x' })).toBe('Won at showdown');
    expect(outcome({ stacks: heads, cards: 'Ks Kh As Ah 2c 7d 9s 3c 4d', actions: 'c x x x x x x x' })).toBe('Lost at showdown');
    expect(outcome({ stacks: heads, cards: 'As Kh Ah Ks 2c 7d 9s 3c 4d', actions: 'c x x x x x x x' })).toBe('Split the pot');
  });

  it('signs amounts', () => {
    expect([12.46, -3, 0, -0.04].map(signedBb)).toEqual(['+12.5bb', '−3bb', '0bb', '0bb']);
  });
});
