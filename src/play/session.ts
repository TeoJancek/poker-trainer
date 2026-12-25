/**
 * Cash and Sit & Go sessions: who sits where with how many chips, blinds, dealing the next hand and what
 * happens after one. Pure; the store saves the result and the Play screen drives it.
 *
 * A session's `hand` is the hand in progress. finishHand() moves the chips and the button and removes it.
 */
import { shuffledDeck } from '../engine/deck';
import type { CardId, GameState } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { newBots, replacementBot } from './bots';
import { handState } from './table';
import { HERO_ID, HERO_SEAT, type CashResult, type CashSession, type HandRecord, type PlaySeat, type PlaySession, type SngResult, type SngSession } from './types';

export const TABLE_SIZE = 6;

// ───────────── Cash ─────────────

export const CASH_SMALL_BLIND = 50;
export const CASH_BIG_BLIND = 100;
/** 100bb. */
export const CASH_BUY_IN = 100 * CASH_BIG_BLIND;
/** Bots top up below this, and leave with a big win (somebody new takes the seat), so stacks stay near 100bb. */
const BOT_TOP_UP_BELOW = 60 * CASH_BIG_BLIND;
const BOT_LEAVES_ABOVE = 250 * CASH_BIG_BLIND;

// ───────────── Sit & Go ─────────────

export const SNG_STACK = 1500;
export const HANDS_PER_LEVEL = 8;
/** [small blind, big blind]. The last level stays. */
export const SNG_LEVELS: readonly [number, number][] = [
  [10, 20],
  [15, 30],
  [25, 50],
  [50, 100],
  [75, 150],
  [100, 200],
  [150, 300],
  [200, 400],
  [300, 600],
  [500, 1000],
  [800, 1600],
  [1500, 3000],
];
export const SNG_BUY_IN = 100;
/** Share of the prize pool by place. */
export const SNG_PAYOUTS: readonly number[] = [0.65, 0.35];

export const sngPrize = (place: number): number => Math.round(SNG_BUY_IN * TABLE_SIZE * (SNG_PAYOUTS[place - 1] ?? 0));

export interface BlindLevel {
  /** From 1. */
  level: number;
  smallBlind: number;
  bigBlind: number;
  /** Hands left at this level, the next one included; null on the last level. */
  handsLeft: number | null;
  next?: readonly [number, number];
}

/** The blinds of the hand after `handsPlayed` finished hands. */
export function blindLevel(handsPlayed: number): BlindLevel {
  const index = Math.min(SNG_LEVELS.length - 1, Math.floor(handsPlayed / HANDS_PER_LEVEL));
  const [smallBlind, bigBlind] = SNG_LEVELS[index];
  const next = SNG_LEVELS[index + 1];
  return { level: index + 1, smallBlind, bigBlind, handsLeft: next ? HANDS_PER_LEVEL - (handsPlayed % HANDS_PER_LEVEL) : null, ...(next ? { next } : {}) };
}

export const blindsOf = (session: PlaySession): { smallBlind: number; bigBlind: number } =>
  session.game === 'cash' ? { smallBlind: CASH_SMALL_BLIND, bigBlind: CASH_BIG_BLIND } : blindLevel(session.hands);

// ───────────── Sessions ─────────────

const hero = (stack: number): PlaySeat => ({ id: HERO_ID, name: 'You', stack });

const base = (id: string, now: number, stack: number, random: RandomFn) => ({
  id,
  startedAt: now,
  updatedAt: now,
  seats: [hero(stack), ...newBots(TABLE_SIZE - 1, stack, random)],
  button: Math.floor(random() * TABLE_SIZE),
  hands: 0,
});

export const newCash = (id: string, now: number, random: RandomFn = Math.random): CashSession => ({ ...base(id, now, CASH_BUY_IN, random), game: 'cash', bought: CASH_BUY_IN });
export const newSng = (id: string, now: number, random: RandomFn = Math.random): SngSession => ({ ...base(id, now, SNG_STACK, random), game: 'sng', out: [] });

export const heroStack = (session: PlaySession): number => session.seats[HERO_SEAT].stack;

/** Between hands: hero needs chips to go on (cash), or the tournament is over (Sit & Go). */
export const canDeal = (session: PlaySession): boolean => !session.hand && heroStack(session) > 0 && session.seats.filter((s) => s.stack > 0).length > 1 && !(session.game === 'sng' && session.place);

/** Puts the next hand on the table. `deck` is only for tests. */
export function dealHand<T extends PlaySession>(session: T, id: string, now: number, deck: CardId[] = shuffledDeck()): T {
  if (!canDeal(session)) return session;
  const seats = session.seats.filter((s) => s.stack > 0).map((s) => ({ ...s }));
  const { smallBlind, bigBlind } = blindsOf(session);
  const hand: HandRecord = {
    id,
    sessionId: session.id,
    ts: now,
    game: session.game,
    number: session.hands + 1,
    seats,
    button: seats.findIndex((s) => s.id === session.seats[session.button].id),
    smallBlind,
    bigBlind,
    cards: deck.slice(0, seats.length * 2 + 5),
    actions: '',
    decisions: [],
  };
  return { ...session, hand, updatedAt: now };
}

/** The next seat clockwise that still has chips. */
function nextButton(seats: readonly PlaySeat[], from: number): number {
  for (let i = 1; i <= seats.length; i++) if (seats[(from + i) % seats.length].stack > 0) return (from + i) % seats.length;
  return from;
}

export interface FinishedHand<T extends PlaySession> {
  session: T;
  hand: HandRecord;
}

/** Books a hand that is over: chips, button, and in a Sit & Go who is out. Returns null while it's still being played. */
export function finishHand<T extends PlaySession>(session: T, now: number, random: RandomFn = Math.random): FinishedHand<T> | null {
  const { hand, ...rest } = session;
  if (!hand) return null;
  const state: GameState = handState(hand);
  if (!state.result) return null;
  const { net } = state.result;
  const after = new Map(hand.seats.map((s, i) => [s.id, s.stack + net[i]]));
  let seats = session.seats.map((s) => ({ ...s, stack: after.get(s.id) ?? s.stack }));
  const next = { ...rest, hands: session.hands + 1, updatedAt: now };
  const done: HandRecord = { ...hand, net: net[HERO_SEAT] };

  if (session.game === 'cash') {
    seats = seats.map((s) => {
      if (!s.style) return s;
      return s.stack < BOT_TOP_UP_BELOW ? { ...s, stack: CASH_BUY_IN } : s;
    });
    // One at a time, so that two newcomers never get the same name.
    for (const s of seats) if (s.style && s.stack > BOT_LEAVES_ABOVE) seats = seats.map((x) => (x.id === s.id ? replacementBot(seats, s, CASH_BUY_IN, random) : x));
    const button = nextButton(seats.map((s) => ({ ...s, stack: 1 })), session.button); // nobody leaves a cash table
    return { session: { ...next, seats, button } as unknown as T, hand: done };
  }

  // Out together: whoever started the hand with fewer chips finishes lower. A tie goes hero's way.
  const busted = hand.seats.filter((s) => after.get(s.id) === 0).sort((a, b) => a.stack - b.stack || Number(a.id === HERO_ID) - Number(b.id === HERO_ID));
  const out = [...session.out, ...busted.map((s) => s.id)];
  const left = seats.filter((s) => s.stack > 0);
  const heroOut = out.indexOf(HERO_ID);
  // Heads-up the button pays the small blind. Whoever just paid the big blind gets it, so nobody pays that twice in a row.
  const bigBlind = hand.seats[(hand.button + (hand.seats.length === 2 ? 1 : 2)) % hand.seats.length].id;
  const button = left.length === 2 && after.get(bigBlind)! > 0 ? seats.findIndex((s) => s.id === bigBlind) : nextButton(seats, session.button);
  const place = heroOut >= 0 ? TABLE_SIZE - heroOut : left.length === 1 ? 1 : undefined;
  return { session: { ...next, seats, out, button, ...(place ? { place } : {}) } as unknown as T, hand: done };
}

/** Back to 100bb between hands: a rebuy after going broke, or a top-up. */
export function buyChips(session: CashSession, now: number): CashSession {
  const missing = CASH_BUY_IN - heroStack(session);
  if (session.hand || missing <= 0) return session;
  return { ...session, bought: session.bought + missing, seats: session.seats.map((s, i) => (i === HERO_SEAT ? { ...s, stack: CASH_BUY_IN } : s)), updatedAt: now };
}

/** Chips hero is up or down in this session (before the hand in progress). */
export const cashNet = (session: CashSession): number => heroStack(session) - session.bought;

/** For the log, when hero leaves. A hand in progress is given up: what's already in the pot is lost. */
export function cashResult(session: CashSession, now: number): CashResult {
  let net = cashNet(session);
  if (session.hand) net -= handState(session.hand).players[HERO_SEAT].totalBet;
  return { id: session.id, ts: now, hands: session.hands, net };
}

export const sngResult = (session: SngSession, now: number): SngResult | null =>
  session.place ? { id: session.id, ts: now, hands: session.hands, place: session.place, prize: sngPrize(session.place) } : null;

// ───────────── Statistics ─────────────

/** bb/100 is shown from here on: before this, one pot makes it thousands. */
export const MIN_HANDS_FOR_RATE = 20;

export interface CashStats {
  sessions: number;
  hands: number;
  /** Big blinds won. */
  net: number;
  /** Big blinds won per 100 hands; null before the first hand. */
  per100: number | null;
}

export function cashStats(results: readonly Pick<CashResult, 'hands' | 'net'>[]): CashStats {
  const hands = results.reduce((sum, r) => sum + r.hands, 0);
  const net = results.reduce((sum, r) => sum + r.net, 0) / CASH_BIG_BLIND;
  return { sessions: results.length, hands, net, per100: hands ? (net / hands) * 100 : null };
}

export interface SngStats {
  played: number;
  wins: number;
  /** Top 2. */
  cashed: number;
  /** Prizes minus buy-ins, in play money. */
  net: number;
  averagePlace: number | null;
}

export function sngStats(results: readonly SngResult[]): SngStats {
  const played = results.length;
  return {
    played,
    wins: results.filter((r) => r.place === 1).length,
    cashed: results.filter((r) => r.prize > 0).length,
    net: results.reduce((sum, r) => sum + r.prize - SNG_BUY_IN, 0),
    averagePlace: played ? results.reduce((sum, r) => sum + r.place, 0) / played : null,
  };
}
