/**
 * What the table shows at one moment of a hand. The engine jumps from an action straight to the next decision;
 * the table shows everything in between, one beat at a time: a bet, the chips going in, the next card, the
 * cards turned over, the pot going to the winner. A scene is the hand after its first `shown` events. Pure.
 */
import { evaluate } from '../../engine/evaluator';
import type { CardId, GameState, HandEvent, HandValue, Street } from '../../engine/types';
import type { HandRecord, PlaySpeed } from '../../play/types';
import { seedFrom, seededRng } from '../../postflop/random';

type ActionEvent = Extract<HandEvent, { type: 'action' }>;

export interface SceneSeat {
  stack: number;
  /** In front of the seat on this street. */
  bet: number;
  folded: boolean;
  allIn: boolean;
  /** What they did last; cleared on a new street unless they are all-in. */
  last?: ActionEvent;
  /** Hole cards face up. */
  revealed: boolean;
  /** Their hand at the showdown. */
  value?: HandValue;
  /** Chips won so far (refunds not included). */
  won: number;
}

export interface Scene {
  seats: SceneSeat[];
  street: Street;
  board: CardId[];
  /** Board cards that were there before the last beat. */
  boardSeen: number;
  /** In the middle; the bets in front of the seats are not included. */
  pot: number;
  /** One entry per pot when an all-in split it, main pot first. */
  pots: number[];
  /** Bets that went to the middle in the last beat. */
  collected: { seat: number; amount: number }[];
  /** Everything has been paid out. */
  paid: boolean;
}

/** The blinds are on the table from the start. */
export const postCount = (events: readonly HandEvent[]): number => {
  const first = events.findIndex((e) => e.type !== 'post');
  return first < 0 ? events.length : first;
};

/** −1 when nobody has acted. */
export const lastActionIndex = (events: readonly HandEvent[]): number => events.reduce((last, e, i) => (e.type === 'action' ? i : last), -1);

/** The end of the next beat after `shown` events: the showdown is one beat, and so is paying the pots. */
export function nextBeat(events: readonly HandEvent[], shown: number): number {
  const posts = postCount(events);
  if (shown < posts) return posts;
  let end = shown;
  // An uncalled bet goes back while the next thing happens.
  if (events[end]?.type === 'refund') end++;
  const type = events[end]?.type;
  if (type !== undefined) end++;
  while ((type === 'show' || type === 'win') && events[end]?.type === type) end++;
  return Math.min(end, events.length);
}

/** Where the beat that ends at `shown` started. */
function beatStart(events: readonly HandEvent[], shown: number): number {
  let from = 0;
  for (let to = nextBeat(events, 0); to < shown; to = nextBeat(events, to)) from = to;
  return from;
}

/** The pots in the middle: a new one starts above every all-in that others have bet past. */
function splitPots({ config }: GameState, inMiddle: readonly number[], seats: readonly SceneSeat[]): number[] {
  const top = Math.max(...inMiddle);
  const allIn = inMiddle.filter((chips, seat) => !seats[seat].folded && chips === config.players[seat].stack);
  const levels = [...new Set(allIn)].filter((level) => level < top).sort((a, b) => a - b);
  let from = 0;
  return [...levels, top].map((level) => {
    const amount = inMiddle.reduce((sum, chips) => sum + Math.max(0, Math.min(chips, level) - from), 0);
    from = level;
    return amount;
  }).filter((amount) => amount > 0);
}

export function sceneAt(state: GameState, shown: number): Scene {
  const { events, config, result } = state;
  const end = Math.max(postCount(events), Math.min(shown, events.length));
  const start = beatStart(events, end);
  const lastAction = lastActionIndex(events);
  const seats: SceneSeat[] = config.players.map((p) => ({ stack: p.stack, bet: 0, folded: false, allIn: false, revealed: false, won: 0 }));
  const inMiddle = seats.map(() => 0);
  const board: CardId[] = [];
  let boardSeen = 0;
  let street: Street = 'preflop';
  let collected: Scene['collected'] = [];

  const collect = (index: number) => {
    const bets = seats.flatMap(({ bet }, seat) => (bet > 0 ? [{ seat, amount: bet }] : []));
    for (const { seat, amount } of bets) inMiddle[seat] += amount;
    for (const seat of seats) seat.bet = 0;
    if (index >= start && bets.length) collected = bets;
  };

  for (let i = 0; i < end; i++) {
    const event = events[i];
    if (i === start) boardSeen = board.length;
    if (event.type === 'street') {
      collect(i);
      street = event.street;
      board.push(...event.cards);
      for (const seat of seats) if (!seat.allIn) seat.last = undefined;
      continue;
    }
    if (event.type === 'win' || event.type === 'show') collect(i);
    const seat = seats[event.seat];
    switch (event.type) {
      case 'post':
        seat.stack -= event.amount;
        if (event.kind === 'ante') inMiddle[event.seat] += event.amount;
        else seat.bet += event.amount;
        break;
      case 'action':
        seat.last = event;
        seat.folded = event.action === 'fold';
        seat.stack -= event.added;
        if (event.added > 0) seat.bet = event.to;
        break;
      case 'refund': {
        const fromBet = Math.min(seat.bet, event.amount);
        seat.stack += event.amount;
        seat.bet -= fromBet;
        inMiddle[event.seat] -= event.amount - fromBet;
        break;
      }
      case 'show':
        seat.revealed = true;
        seat.value = event.value;
        break;
      case 'win':
        seat.won += event.amount;
        seat.stack += event.amount;
        break;
    }
    seat.allIn = !seat.folded && seat.stack === 0 && seat.won === 0;
  }

  // All-in and called: the cards are turned over before the rest of the board comes.
  const runout = result?.showdown === true && end > lastAction + 1;
  if (runout) for (const seat of seats) if (!seat.folded) seat.revealed = true;

  return {
    seats,
    street,
    board,
    boardSeen,
    pot: inMiddle.reduce((sum, chips) => sum + chips, 0),
    pots: splitPots(state, inMiddle, seats),
    collected,
    paid: end === events.length && result !== undefined,
  };
}

/** The best five of a seat's seven cards (all combinations that tie with the best one use the first found). */
export function winningCards(hole: readonly CardId[], board: readonly CardId[]): CardId[] {
  const all = [...hole, ...board];
  if (all.length < 7) return [];
  const best = evaluate(all);
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      const five = all.filter((_, i) => i !== a && i !== b);
      if (evaluate(five) === best) return five;
    }
  }
  return [];
}

// ───────────── Pace ─────────────

const PACE = {
  normal: { deal: 900, street: 750, runout: 1150, show: 750, paid: 1000, fold: 550, think: [600, 500] },
  fast: { deal: 420, street: 300, runout: 550, show: 320, paid: 450, fold: 240, think: [190, 110] },
} as const satisfies Record<PlaySpeed, Record<string, number | readonly [number, number]>>;

/** How long the table stands still before the next beat. */
export function beatDelay(events: readonly HandEvent[], shown: number, speed: PlaySpeed): number {
  const pace = PACE[speed];
  if (shown < postCount(events)) return pace.deal;
  const next = events[shown]?.type === 'refund' ? events[shown + 1] : events[shown];
  const last = events[shown - 1]?.type;
  switch (next?.type) {
    case 'street':
      return last === 'street' ? pace.runout : pace.street;
    case 'show':
      return last === 'street' ? pace.runout : pace.show;
    case 'win':
      return last === 'show' ? pace.paid : pace.fold;
    default:
      return 0;
  }
}

/** A bot's thinking time. It varies from decision to decision, but says nothing about their cards. */
export function thinkTime(hand: Pick<HandRecord, 'id' | 'actions'>, speed: PlaySpeed): number {
  const [least, spread] = PACE[speed].think;
  return Math.round(least + spread * seededRng(seedFrom(`${hand.id}:${hand.actions}:think`))());
}

/** How long the result stays before the next hand is dealt. */
export function resultTime(speed: PlaySpeed, { showdown, mistake }: { showdown: boolean; mistake: boolean }): number {
  if (speed === 'fast') return mistake ? 3200 : showdown ? 2200 : 1200;
  return mistake ? 6000 : showdown ? 4500 : 2500;
}
