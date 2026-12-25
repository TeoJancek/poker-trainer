import { describe, expect, it } from 'vitest';
import type { GameAction } from '../../engine/types';
import { handState, withAction } from '../../play/table';
import type { HandRecord, PlaySeat } from '../../play/types';
import { emptyModel, liveModel, resultText } from './model';
import { beatDelay, nextBeat, resultTime, sceneAt, thinkTime, winningCards } from './scene';
import { newCash } from '../../play/session';

/** rank * 4 + suit; ranks from 0 = two. */
const c = (rank: number, suit: number) => rank * 4 + suit;
const BOARD = [c(5, 0), c(3, 1), c(9, 2), c(0, 3), c(8, 1)]; // 7s 5h Jd 2c Th

/** Seat 0 (hero) has aces, seat 1 kings, seat 2 queens. The button is seat 0, so seat 1 posts the small blind. */
function threeHanded(stacks = [10_000, 10_000, 10_000], patch: Partial<HandRecord> = {}): HandRecord {
  const names: PlaySeat[] = [
    { id: 'hero', name: 'You', stack: stacks[0] },
    { id: 'ava', name: 'Ava', style: 'tag', stack: stacks[1] },
    { id: 'bruno', name: 'Bruno', style: 'nit', stack: stacks[2] },
  ];
  return { id: 'h', sessionId: 's', ts: 1, game: 'cash', number: 1, seats: names, button: 0, smallBlind: 50, bigBlind: 100, cards: [c(12, 0), c(12, 1), c(11, 0), c(11, 1), c(10, 0), c(10, 1), ...BOARD], actions: '', decisions: [], ...patch };
}
const play = (hand: HandRecord, ...actions: GameAction[]) => actions.reduce(withAction, hand);
const F: GameAction = { type: 'fold' };
const C: GameAction = { type: 'call' };
const X: GameAction = { type: 'check' };
const R = (to: number): GameAction => ({ type: 'raise', to });

/** Every scene of a hand, beat by beat. */
function beats(hand: HandRecord) {
  const state = handState(hand);
  const scenes = [];
  for (let shown = nextBeat(state.events, 0); ; shown = nextBeat(state.events, shown)) {
    scenes.push({ shown, scene: sceneAt(state, shown) });
    if (shown >= state.events.length) return { state, scenes };
  }
}

describe('sceneAt', () => {
  it('shows the blinds from the start', () => {
    const state = handState(threeHanded());
    expect(sceneAt(state, 0)).toEqual(sceneAt(state, 2));
    expect(sceneAt(state, 0).seats.map((s) => [s.stack, s.bet])).toEqual([[10_000, 0], [9950, 50], [9900, 100]]);
  });

  it('keeps the bets in front of the seats until the street is over, then moves them to the pot with the flop', () => {
    const hand = play(threeHanded(), R(250), C, F);
    const { scenes, state } = beats(hand);
    const before = scenes[scenes.length - 2].scene;
    expect([before.pot, before.board.length, before.seats.map((s) => s.bet)]).toEqual([0, 0, [250, 250, 100]]);
    const flop = scenes[scenes.length - 1].scene;
    expect(flop).toMatchObject({ pot: 600, boardSeen: 0, street: 'flop', collected: [{ seat: 0, amount: 250 }, { seat: 1, amount: 250 }, { seat: 2, amount: 100 }] });
    expect(flop.board).toHaveLength(3);
    expect(flop.seats[0].last).toBeUndefined();
    // The next action no longer animates the flop.
    const next = play(hand, X);
    expect(sceneAt(handState(next), state.events.length + 1)).toMatchObject({ boardSeen: 3, collected: [] });
  });

  it('gives an uncalled bet back and pays the pot in one beat when everybody folds', () => {
    const { scenes } = beats(play(threeHanded(), R(300), F, F));
    const last = scenes[scenes.length - 1].scene;
    expect(last.paid).toBe(true);
    expect(last.seats.map((s) => s.stack)).toEqual([10_150, 9950, 9900]);
    expect(last.seats[0]).toMatchObject({ won: 250, revealed: false });
    expect(last.collected).toEqual([{ seat: 0, amount: 100 }, { seat: 1, amount: 50 }, { seat: 2, amount: 100 }]);
  });

  it('turns the cards over before an all-in runs out, one street at a time', () => {
    const { scenes } = beats(play(threeHanded([10_000, 3000, 6000]), R(10_000), C, C));
    const boards = scenes.map(({ scene }) => scene.board.length);
    expect(boards.slice(-5)).toEqual([3, 4, 5, 5, 5]);
    const flop = scenes[scenes.length - 5].scene;
    expect(flop.seats.map((s) => s.revealed)).toEqual([true, true, true]);
    // Main pot for all three, then a side pot for the bigger stacks; the uncalled 4,000 went back.
    expect(flop.pots).toEqual([9000, 6000]);
    expect(flop.seats[0].stack).toBe(4000);
    expect(scenes[scenes.length - 2].scene.seats[0].value).toBeGreaterThan(0);
    expect(scenes[scenes.length - 1].scene.seats.map((s) => s.won)).toEqual([15_000, 0, 0]);
  });

  it('never loses a chip in any beat', () => {
    for (const hand of [play(threeHanded(), R(250), C, C, X, X, { type: 'bet', to: 400 }, C, F), play(threeHanded([700, 3000, 6000]), R(700), R(3000), C)]) {
      const { scenes } = beats(hand);
      const total = hand.seats.reduce((sum, s) => sum + s.stack, 0);
      for (const { scene } of scenes) {
        const chips = scene.seats.reduce((sum, s) => sum + s.stack + s.bet, 0) + (scene.paid ? 0 : scene.pot);
        expect(chips).toBe(total);
        expect(scene.pots.reduce((a, b) => a + b, 0)).toBe(scene.pot);
      }
    }
  });
});

describe('the pace', () => {
  it('waits longer before cards and results than before an action, and is quicker on Fast', () => {
    const { events } = handState(play(threeHanded(), R(10_000), C, F));
    let shown = 0;
    while (shown < events.length) {
      const next = nextBeat(events, shown);
      expect(next).toBeGreaterThan(shown);
      expect(beatDelay(events, shown, 'fast')).toBeLessThanOrEqual(beatDelay(events, shown, 'normal'));
      shown = next;
    }
  });

  it('varies the thinking time inside its range, the same for the same decision', () => {
    const times = Array.from({ length: 200 }, (_, i) => thinkTime({ id: `h${i}`, actions: 'f' }, 'normal'));
    expect(Math.min(...times)).toBeGreaterThanOrEqual(550);
    expect(Math.max(...times)).toBeLessThanOrEqual(1000);
    expect(new Set(times).size).toBeGreaterThan(50);
    expect(thinkTime({ id: 'h1', actions: 'f' }, 'normal')).toBe(times[1]);
    expect(thinkTime({ id: 'h1', actions: 'f' }, 'fast')).toBeLessThanOrEqual(300);
  });

  it('leaves a showdown and a mistake on the table longer', () => {
    for (const speed of ['normal', 'fast'] as const) {
      const [plain, showdown, mistake] = [{ showdown: false, mistake: false }, { showdown: true, mistake: false }, { showdown: true, mistake: true }].map((o) => resultTime(speed, o));
      expect(plain).toBeLessThan(showdown);
      expect(showdown).toBeLessThan(mistake);
    }
  });
});

describe('liveModel', () => {
  const model = (hand: HandRecord, shown?: number) => {
    const state = handState(hand);
    return liveModel(hand, state, sceneAt(state, shown ?? state.events.length), state.toAct === null ? null : { seat: state.toAct, ms: 800, key: 'k' });
  };

  it('shows amounts in big blinds, actions as "raise to" totals, and only your own cards', () => {
    const m = model(play(threeHanded(), R(750)));
    expect(m.pot).toBe(9);
    expect(m.seats.map((s) => [s.name, s.label, s.stack, s.bet, s.action, s.tag, s.active])).toEqual([
      ['You', 'BTN', 92.5, 7.5, 'Raise 7.5bb', undefined, false],
      ['Ava', 'SB', 99.5, 0.5, undefined, 'TAG', true],
      ['Bruno', 'BB', 99, 1, undefined, 'Nit', false],
    ]);
    expect(m.seats[0].live.cards).toEqual([{ rank: 'A', suit: 's' }, { rank: 'A', suit: 'h' }]);
    expect(m.seats.slice(1).map((s) => s.live.cards)).toEqual(['down', 'down']);
    expect(m.seats[1].live.timer).toEqual({ ms: 800, key: 'k' });
    // The small blind gets the first card.
    expect(m.seats.map((s) => s.live.dealt)).toEqual([2, 0, 1]);
  });

  it('shows chips in a Sit & Go', () => {
    const m = model(play(threeHanded([1500, 1500, 1500], { game: 'sng', smallBlind: 10, bigBlind: 20 }), R(1250)));
    expect([m.unit, m.chipUnit, m.pot, m.seats[0].action]).toEqual(['', 20, 1280, 'Raise 1,250']);
  });

  it('slides folded cards away once, then the seat has none', () => {
    const one = play(threeHanded(), R(250), F);
    expect(model(one).seats[1].live.cards).toBe('out');
    expect(model(play(one, C)).seats[1].live.cards).toBeUndefined();
  });

  it('names the winner, their hand and the five cards', () => {
    const m = model(play(threeHanded(), R(10_000), C, F));
    expect(m.result).toEqual({ title: 'You win 201bb', detail: 'Pair of aces' });
    expect(m.seats[0].live).toMatchObject({ winner: true, hand: 'Pair', used: [true, true] });
    expect(m.seats[1].live).toMatchObject({ hand: 'Pair' });
    expect(m.usedBoard).toEqual([true, false, true, false, true]);
    expect(m.toWinners).toEqual([{ seatId: 'hero', amount: 201 }]);
  });

  it('calls a split pot a split pot', () => {
    // Both play the straight on the board.
    const board = [c(4, 0), c(5, 1), c(6, 2), c(7, 3), c(8, 1)];
    const hand = play(threeHanded(undefined, { cards: [c(0, 0), c(1, 1), c(0, 1), c(1, 2), c(10, 0), c(10, 1), ...board] }), R(10_000), C, F);
    expect(resultText(hand, sceneAt(handState(hand), 99)).title).toBe('Split pot: You, Ava');
  });

  it('shows who sits there between hands, without the players who are out', () => {
    const session = newCash('s', 1);
    session.seats[2].stack = 0;
    const m = emptyModel(session, { game: 'cash', bigBlind: 100 });
    expect(m.seats).toHaveLength(5);
    expect(m.seats[0]).toMatchObject({ name: 'You', stack: 100 });
  });
});

describe('winningCards', () => {
  it('picks the five that count', () => {
    expect(winningCards([c(12, 0), c(12, 1)], BOARD).sort()).toEqual([c(12, 0), c(12, 1), c(9, 2), c(8, 1), c(5, 0)].sort());
    expect(winningCards([c(12, 0), c(12, 1)], BOARD.slice(0, 3))).toEqual([]);
  });
});
