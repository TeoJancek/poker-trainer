import { describe, expect, it } from 'vitest';
import { fullDeck, shuffle } from '../engine/deck';
import type { GameAction } from '../engine/types';
import { seededRng } from '../postflop/random';
import { BOT_STYLES } from '../bots/types';
import { HANDS_PER_LEVEL, SNG_LEVELS, SNG_STACK, blindLevel, buyChips, canDeal, cashNet, cashResult, cashStats, dealHand, finishHand, heroStack, newCash, newSng, sngPrize, sngResult, sngStats } from './session';
import { decodeActions, encodeAction, handState, handStates, legalize, seatPositions, viewOf, withAction } from './table';
import { HERO_ID, type HandRecord, type PlaySession } from './types';

const rng = (seed: number) => seededRng(seed);
const deckOf = (random: () => number) => shuffle(fullDeck(), (max) => Math.floor(random() * max));

/** Plays the hand in progress with random legal actions. */
function playOut(hand: HandRecord, random: () => number, reckless = 0.2): HandRecord {
  for (let i = 0; i < 200; i++) {
    const state = handState(hand);
    if (state.result) return hand;
    const { legal } = viewOf(hand, state);
    const r = random();
    const range = legal.bet ?? legal.raise;
    const wish: GameAction =
      range && r < reckless ? { type: 'raise', to: r < reckless / 2 ? range.max : range.min + Math.floor(random() * (range.max - range.min)) } : r < 0.6 ? { type: 'call' } : { type: legal.canCheck ? 'check' : 'fold' };
    hand = withAction(hand, legalize(wish, legal));
  }
  throw new Error('The hand never ends');
}

function next<T extends PlaySession>(session: T, random: () => number, reckless?: number) {
  const dealt = dealHand(session, `h${session.hands}`, 1, deckOf(random));
  return finishHand({ ...dealt, hand: playOut(dealt.hand!, random, reckless) }, 2, random)!;
}

describe('hand records', () => {
  it('encodes every action and reads it back', () => {
    const actions: GameAction[] = [{ type: 'fold' }, { type: 'check' }, { type: 'call' }, { type: 'bet', to: 250 }, { type: 'raise', to: 1200 }];
    expect(actions.map(encodeAction).join(' ')).toBe('f x c b250 r1200');
    expect(decodeActions('f x c b250 r1200')).toEqual(actions);
    expect(decodeActions('')).toEqual([]);
    for (const bad of ['q', 'b', 'r-5', 'b1.5']) expect(() => decodeActions(bad)).toThrow();
  });

  it('rebuilds a hand step by step', () => {
    const random = rng(3);
    const { hand } = next(newCash('s', 1, random), random);
    const states = handStates(hand);
    expect(states).toHaveLength(decodeActions(hand.actions).length + 1);
    expect(states[states.length - 1].result?.net[0]).toBe(hand.net);
  });

  it('never shows a player the other hole cards', () => {
    const session = dealHand(newCash('s', 1, rng(1)), 'h', 1);
    const view = viewOf(session.hand!, handState(session.hand!));
    expect(JSON.stringify(view.players)).not.toContain('hole');
    expect(view.hole).toEqual(session.hand!.cards.slice(view.seat * 2, view.seat * 2 + 2));
    expect(view.styles[0]).toBeNull();
  });

  it('names positions for every table size', () => {
    expect(seatPositions(6, 0)).toEqual(['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']);
    expect(seatPositions(6, 2)).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB', 'UTG']);
    expect(seatPositions(5, 0)).toEqual(['BTN', 'SB', 'BB', 'HJ', 'CO']);
    expect(seatPositions(4, 0)).toEqual(['BTN', 'SB', 'BB', 'CO']);
    expect(seatPositions(3, 1)).toEqual(['BB', 'BTN', 'SB']);
    expect(seatPositions(2, 1)).toEqual(['BB', 'BTN']);
  });
});

describe('cash game', () => {
  it('seats five bots with every style, all with 100bb', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { seats } = newCash('s', 1, rng(seed));
      expect(seats).toHaveLength(6);
      expect(seats[0]).toEqual({ id: HERO_ID, name: 'You', stack: 10_000 });
      expect(new Set(seats.map((s) => s.id)).size).toBe(6);
      for (const style of BOT_STYLES) expect(seats.some((s) => s.style === style)).toBe(true);
    }
  });

  it('moves the button, books the chips and keeps the tables near 100bb over many hands', () => {
    const random = rng(7);
    let session = newCash('s', 1, random);
    let net = 0;
    for (let i = 0; i < 150; i++) {
      if (heroStack(session) === 0) {
        expect(canDeal(session)).toBe(false);
        session = buyChips(session, 1);
      }
      const { button } = session;
      const done = next(session, random);
      net += done.hand.net!;
      session = done.session;
      expect(session.button).toBe((button + 1) % 6);
      expect(session.hands).toBe(i + 1);
      expect(cashNet(session)).toBe(net);
      for (const bot of session.seats.slice(1)) expect(bot.stack).toBeGreaterThanOrEqual(6000);
      for (const bot of session.seats.slice(1)) expect(bot.stack).toBeLessThanOrEqual(25_000);
      expect(new Set(session.seats.map((s) => s.name)).size).toBe(6);
    }
    expect(session.bought).toBeGreaterThan(10_000);
    expect(cashResult(session, 5)).toEqual({ id: 's', ts: 5, hands: 150, net });
  });

  it('only buys chips between hands and never above 100bb', () => {
    const session = newCash('s', 1, rng(1));
    expect(buyChips(session, 2)).toBe(session);
    const short = { ...session, seats: session.seats.map((s, i) => (i ? s : { ...s, stack: 4000 })) };
    expect(buyChips(short, 2)).toMatchObject({ bought: 16_000 });
    const dealt = dealHand(short, 'h', 1);
    expect(buyChips(dealt, 2)).toBe(dealt);
    expect(dealHand(dealt, 'again', 1)).toBe(dealt);
  });

  it('counts what is in the pot as lost when you leave in the middle of a hand', () => {
    let session = newCash('s', 1, rng(1));
    session = { ...session, button: 5 }; // hero posts the small blind
    expect(cashResult(dealHand(session, 'h', 1), 2).net).toBe(-50);
  });

  it('adds sessions up in big blinds', () => {
    expect(cashStats([])).toEqual({ sessions: 0, hands: 0, net: 0, per100: null });
    expect(cashStats([{ hands: 50, net: 1000 }, { hands: 150, net: -3000 }])).toEqual({ sessions: 2, hands: 200, net: -20, per100: -10 });
  });
});

describe('Sit & Go', () => {
  it('raises the blinds every few hands and stays on the last level', () => {
    expect(blindLevel(0)).toMatchObject({ level: 1, smallBlind: 10, bigBlind: 20, handsLeft: HANDS_PER_LEVEL, next: [15, 30] });
    expect(blindLevel(HANDS_PER_LEVEL - 1)).toMatchObject({ level: 1, handsLeft: 1 });
    expect(blindLevel(HANDS_PER_LEVEL)).toMatchObject({ level: 2, smallBlind: 15, bigBlind: 30 });
    expect(blindLevel(10_000)).toEqual({ level: SNG_LEVELS.length, smallBlind: 1500, bigBlind: 3000, handsLeft: null });
    for (const [sb, bb] of SNG_LEVELS) expect(sb * 2).toBe(bb);
  });

  it('pays 65% and 35% of the prize pool', () => {
    expect([1, 2, 3, 6].map(sngPrize)).toEqual([390, 210, 0, 0]);
  });

  it('plays to the end: chips never appear or vanish, busted players stay out, every place comes up', () => {
    const places = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const random = rng(seed);
      let session = newSng('s', 1, random);
      let hands = 0;
      while (canDeal(session)) {
        const before = session;
        const done = next(session, random, 0.35);
        session = done.session;
        expect(done.hand.seats.every((s) => s.stack > 0)).toBe(true);
        expect(done.hand.bigBlind).toBe(blindLevel(hands).bigBlind);
        expect(session.seats.reduce((sum, s) => sum + s.stack, 0)).toBe(6 * SNG_STACK);
        expect(session.out.slice(0, before.out.length)).toEqual(before.out);
        expect([...session.out].sort()).toEqual(session.seats.filter((s) => s.stack === 0).map((s) => s.id).sort());
        if (!session.place) expect(session.seats[session.button].stack).toBeGreaterThan(0);
        expect(++hands).toBeLessThan(500);
      }
      const { place } = session;
      expect(place).toBe(heroStack(session) ? 1 : 6 - session.out.indexOf(HERO_ID));
      expect(sngResult(session, 9)).toEqual({ id: 's', ts: 9, hands, place, prize: sngPrize(place!) });
      places.add(place!);
    }
    expect(places.size).toBeGreaterThanOrEqual(4);
  });

  it('ranks players who go out together by the chips they started the hand with', () => {
    const session = newSng('s', 1, rng(1));
    const stacks = [500, 300, 4000, 4200, 0, 0];
    const seats = session.seats.map((s, i) => ({ ...s, stack: stacks[i] }));
    const start = { ...session, seats, out: [seats[4].id, seats[5].id], button: 2 };
    // Seat 2 holds aces and beats kings, queens and nothing.
    const [A, K, Q] = [48, 44, 40];
    const deck = [K, K + 1, Q, Q + 1, A, A + 1, 0, 5, 9, 14, 27, 33, 1];
    const dealt = dealHand(start, 'h', 1, [...deck, ...fullDeck().filter((c) => !deck.includes(c))]);
    // Button (seat 2) shoves, the small blind (3) folds, hero and seat 1 call all-in.
    let hand = dealt.hand!;
    expect(handState(hand).toAct).toBe(1);
    for (const a of [{ type: 'raise', to: 300 }, { type: 'raise', to: 4000 }, { type: 'fold' }, { type: 'call' }] as GameAction[]) hand = withAction(hand, legalize(a, viewOf(hand, handState(hand)).legal));
    const done = finishHand({ ...dealt, hand }, 2)!;
    expect(done.session.out.slice(2)).toEqual([seats[1].id, HERO_ID]);
    expect(done.session.place).toBe(3);
  });

  it('never makes a player pay the big blind twice in a row when two are left', () => {
    // Three players: seat 0 on the button, 1 in the small and 2 in the big blind. Each of them can be the one who goes out.
    for (const loser of [0, 1, 2]) {
      const session = newSng('s', 1, rng(3));
      const seats = session.seats.map((s, i) => ({ ...s, stack: i === loser ? 500 : i < 3 ? 4250 : 0 }));
      const cards = [0, 1, 2].flatMap((i) => (i === loser ? [0, 14] : i === (loser + 1) % 3 ? [48, 49] : [6, 21]));
      const board = [33, 38, 43, 28, 8];
      const dealt = dealHand({ ...session, seats, out: seats.slice(3).map((s) => s.id), button: 0 }, 'h', 1, [...cards, ...board, ...fullDeck().filter((c) => !cards.includes(c) && !board.includes(c))]);
      let hand = dealt.hand!;
      for (let state = handState(hand); state.toAct !== null; state = handState(hand)) {
        const plays = state.toAct === loser || state.toAct === (loser + 1) % 3;
        const { legal } = viewOf(hand, state);
        hand = withAction(hand, legalize(!plays ? { type: 'fold' } : legal.raise && state.toAct === loser ? { type: 'raise', to: 500 } : legal.call ? { type: 'call' } : { type: 'check' }, legal));
      }
      const next = finishHand({ ...dealt, hand }, 2)!.session;
      if (next.seats[loser].stack > 0) continue;
      expect(next.seats.filter((s) => s.stack > 0)).toHaveLength(2);
      const bigBlind = next.seats.findIndex((s, i) => s.stack > 0 && i !== next.button);
      expect(next.seats[next.button].stack).toBeGreaterThan(0);
      expect(bigBlind, `loser ${loser}`).not.toBe(2);
    }
  });

  it('sums up results', () => {
    const r = (place: number) => ({ id: `${place}`, ts: 1, hands: 30, place, prize: sngPrize(place) });
    expect(sngStats([])).toEqual({ played: 0, wins: 0, cashed: 0, net: 0, averagePlace: null });
    expect(sngStats([r(1), r(2), r(5), r(4)])).toEqual({ played: 4, wins: 1, cashed: 2, net: 200, averagePlace: 3 });
  });
});

describe('legalize', () => {
  it('moves sizes into range and replaces what is impossible', () => {
    const facing = { seat: 0, canFold: true, canCheck: false, call: { amount: 100, to: 100, allIn: false }, raise: { min: 200, max: 1000 } };
    expect(legalize({ type: 'raise', to: 150 }, facing)).toEqual({ type: 'raise', to: 200 });
    expect(legalize({ type: 'bet', to: 5000.4 }, facing)).toEqual({ type: 'raise', to: 1000 });
    expect(legalize({ type: 'check' }, facing)).toEqual({ type: 'fold' });
    expect(legalize({ type: 'raise', to: 300 }, { ...facing, raise: undefined })).toEqual({ type: 'call' });
    const open = { seat: 0, canFold: false, canCheck: true, bet: { min: 100, max: 900 } };
    expect(legalize({ type: 'fold' }, open)).toEqual({ type: 'check' });
    expect(legalize({ type: 'call' }, open)).toEqual({ type: 'check' });
    expect(legalize({ type: 'raise', to: NaN }, open)).toEqual({ type: 'bet', to: 100 });
  });
});
