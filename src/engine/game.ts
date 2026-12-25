/**
 * No-Limit Hold'em rules for a single hand. Pure: applyAction returns a new state and never touches its input.
 *
 * Rule choices:
 *  - Seat i is dealt deck[2i] and deck[2i + 1]; the board starts at deck[2n].
 *  - Antes go in before the blinds and don't count towards the street total.
 *  - A blind posted short doesn't lower the price: others still owe the full big blind. The exception is
 *    when everyone else is all-in: then a player only has to match the largest of those bets.
 *  - Reopening (TDA "Re-Opening the Bet"): a player who already acted may raise again only when facing at
 *    least a full raise more than they put in. Several short all-ins can add up to that. The minimum
 *    raise stays the last full raise size, added to the current bet.
 *  - Folding is only offered when there's something to call, and raising only when someone could call it.
 */
import { evaluate } from './evaluator';
import type { GameAction, GameState, HandConfig, HandEvent, LegalActions, PlayerState, Pot, Street } from './types';

function checkChips(name: string, amount: number, min: number): void {
  if (!Number.isSafeInteger(amount) || amount < min) throw new Error(`${name} must be a whole number of at least ${min}, got ${amount}`);
}

function checkConfig(config: HandConfig): void {
  const { players, button, deck } = config;
  if (players.length < 2 || players.length > 10) throw new Error(`Need 2 to 10 players, got ${players.length}`);
  if (!Number.isInteger(button) || button < 0 || button >= players.length) throw new Error(`Invalid button seat: ${button}`);
  for (const player of players) checkChips(`Stack of ${player.name}`, player.stack, 1);
  checkChips('Big blind', config.bigBlind, 1);
  checkChips('Small blind', config.smallBlind, 0);
  if (config.smallBlind > config.bigBlind) throw new Error('The small blind is larger than the big blind');
  checkChips('Ante', config.ante ?? 0, 0);
  const valid = deck.every((card) => Number.isInteger(card) && card >= 0 && card < 52);
  if (!valid || deck.length !== 52 || new Set(deck).size !== 52) throw new Error('The deck must hold 52 distinct cards');
}

/** The n seats clockwise from `seat`, starting with the one after it and ending with `seat` itself. */
function seatsAfter(seat: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => (seat + 1 + i) % n);
}

/** Heads-up the button is the small blind. */
export function blindSeats(playerCount: number, button: number): { smallBlind: number; bigBlind: number } {
  const smallBlind = playerCount === 2 ? button : (button + 1) % playerCount;
  return { smallBlind, bigBlind: (smallBlind + 1) % playerCount };
}

/** Everything bet so far, including the current street. */
export function potTotal(state: GameState): number {
  return state.players.reduce((sum, p) => sum + p.totalBet, 0);
}

function canStillBet(player: PlayerState): boolean {
  return !player.folded && !player.allIn;
}

/** Street total this seat must reach to stay in. */
function priceFor(state: GameState, seat: number): number {
  const others = state.players.filter((p) => p.seat !== seat && !p.folded);
  if (others.some(canStillBet)) return state.currentBet;
  return Math.min(state.currentBet, Math.max(...others.map((p) => p.streetBet)));
}

/** First seat clockwise after `from` that still has a decision on this street, or null. */
function nextToAct(state: GameState, from: number): number | null {
  const alone = state.players.filter(canStillBet).length === 1;
  for (const seat of seatsAfter(from, state.players.length)) {
    const player = state.players[seat];
    if (!canStillBet(player)) continue;
    const owes = player.streetBet < priceFor(state, seat);
    // With nobody left to bet against, only an unpaid bet needs an answer.
    if (owes || (!alone && !state.acted.includes(seat))) return seat;
  }
  return null;
}

/** Moves up to `amount` chips in front of the player and returns how many there were. */
function putIn(player: PlayerState, amount: number, live = true): number {
  const paid = Math.min(amount, player.stack);
  player.stack -= paid;
  player.totalBet += paid;
  if (live) player.streetBet += paid;
  if (player.stack === 0) player.allIn = true;
  return paid;
}

function copyState(state: GameState): GameState {
  return {
    ...state,
    board: [...state.board],
    players: state.players.map((p) => ({ ...p, hole: [...p.hole] })),
    acted: [...state.acted],
    events: [...state.events],
  };
}

/** Everything below works on a draft that the public functions have just created. */

/** Gives back what nobody else matched, so it never shows up as a pot. */
function refundUncalled(state: GameState): void {
  let top: PlayerState | undefined;
  for (const p of state.players) if (!p.folded && (!top || p.totalBet > top.totalBet)) top = p;
  if (!top) return;
  const matched = Math.max(...state.players.filter((p) => p !== top).map((p) => p.totalBet));
  const amount = top.totalBet - matched;
  if (amount <= 0) return;
  top.stack += amount;
  top.totalBet -= amount;
  // An ante that a shorter ante didn't match can be part of the refund.
  top.streetBet = Math.max(0, top.streetBet - amount);
  top.allIn = false;
  state.events.push({ type: 'refund', seat: top.seat, amount });
}

/** One pot per distinct all-in level. Chips from folded players stay in as dead money. */
function buildPots(players: readonly PlayerState[]): Pot[] {
  const live = players.filter((p) => !p.folded);
  const levels = [...new Set(live.map((p) => p.totalBet))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let previous = 0;
  levels.forEach((level, i) => {
    // The last pot also takes anything a folded player put in above every live player.
    const cap = i === levels.length - 1 ? Infinity : level;
    const amount = players.reduce((sum, p) => sum + Math.max(0, Math.min(p.totalBet, cap) - previous), 0);
    if (amount > 0) pots.push({ amount, eligible: live.filter((p) => p.totalBet >= level).map((p) => p.seat) });
    previous = level;
  });
  return pots;
}

/** Pays the pots and closes the hand. */
function settle(state: GameState, showdown: boolean): void {
  const { players, config } = state;
  const pots = buildPots(players);
  const fromButton = seatsAfter(config.button, players.length);
  const values = new Map<number, number>();
  if (showdown) {
    for (const seat of fromButton) {
      if (players[seat].folded) continue;
      const value = evaluate([...players[seat].hole, ...state.board]);
      values.set(seat, value);
      state.events.push({ type: 'show', seat, value });
    }
  }
  const winnings = players.map(() => 0);
  pots.forEach((pot, index) => {
    const best = Math.max(...pot.eligible.map((seat) => values.get(seat) ?? 0));
    const winners = fromButton.filter((seat) => pot.eligible.includes(seat) && (values.get(seat) ?? 0) === best);
    const share = Math.floor(pot.amount / winners.length);
    const oddChips = pot.amount % winners.length;
    winners.forEach((seat, i) => {
      const amount = share + (i < oddChips ? 1 : 0);
      // A tiny pot split many ways can leave someone without a chip.
      if (amount === 0) return;
      winnings[seat] += amount;
      players[seat].stack += amount;
      state.events.push({ type: 'win', seat, amount, pot: index });
    });
  });
  state.toAct = null;
  state.result = { pots, winnings, net: players.map((p, seat) => p.stack - config.players[seat].stack), showdown };
}

const NEXT_STREET = { preflop: 'flop', flop: 'turn', turn: 'river' } as const satisfies Partial<Record<Street, Street>>;

function dealNextStreet(state: GameState): void {
  if (state.street === 'river') return;
  const street = NEXT_STREET[state.street];
  const start = state.players.length * 2 + state.board.length;
  const cards = state.config.deck.slice(start, start + (street === 'flop' ? 3 : 1));
  state.street = street;
  state.board.push(...cards);
  state.currentBet = 0;
  state.lastRaise = state.config.bigBlind;
  state.acted = [];
  for (const player of state.players) player.streetBet = 0;
  state.events.push({ type: 'street', street, cards });
}

/** Hands the turn to the next player after `from`, or finishes the street and, if need be, the hand. */
function advance(state: GameState, from: number): void {
  if (state.players.filter((p) => !p.folded).length === 1) {
    refundUncalled(state);
    settle(state, false);
    return;
  }
  state.toAct = nextToAct(state, from);
  if (state.toAct !== null) return;

  const bettingOver = state.street === 'river' || state.players.filter(canStillBet).length < 2;
  if (!bettingOver) {
    dealNextStreet(state);
    state.toAct = nextToAct(state, state.config.button);
    return;
  }
  refundUncalled(state);
  while (state.street !== 'river') dealNextStreet(state);
  settle(state, true);
}

/** Deals the hole cards and posts antes and blinds. The hand can already be over if everyone is all-in. */
export function createHand(config: HandConfig): GameState {
  checkConfig(config);
  const { deck, button, smallBlind, bigBlind, ante = 0 } = config;
  const n = config.players.length;
  const state: GameState = {
    config,
    street: 'preflop',
    board: [],
    players: config.players.map(({ id, name, stack }, seat) => ({
      seat,
      id,
      name,
      stack,
      hole: [deck[seat * 2], deck[seat * 2 + 1]],
      folded: false,
      allIn: false,
      streetBet: 0,
      totalBet: 0,
    })),
    toAct: null,
    currentBet: bigBlind,
    lastRaise: bigBlind,
    acted: [],
    events: [],
  };

  const post = (seat: number, kind: 'ante' | 'sb' | 'bb', due: number) => {
    const player = state.players[seat];
    const amount = putIn(player, due, kind !== 'ante');
    if (amount > 0) state.events.push({ type: 'post', seat, kind, amount, allIn: player.allIn });
  };
  for (const seat of seatsAfter(button, n)) post(seat, 'ante', ante);
  const blinds = blindSeats(n, button);
  post(blinds.smallBlind, 'sb', smallBlind);
  post(blinds.bigBlind, 'bb', bigBlind);

  advance(state, blinds.bigBlind);
  return state;
}

/** What the player to act may do, or null when the hand is over. */
export function legalActions(state: GameState): LegalActions | null {
  const seat = state.toAct;
  if (seat === null) return null;
  const player = state.players[seat];
  const price = priceFor(state, seat);
  const owes = price > player.streetBet;
  const legal: LegalActions = { seat, canFold: owes, canCheck: !owes };
  if (owes) {
    const amount = Math.min(price - player.streetBet, player.stack);
    legal.call = { amount, to: player.streetBet + amount, allIn: amount === player.stack };
  }

  const max = player.streetBet + player.stack;
  const someoneCanCall = state.players.some((p) => p.seat !== seat && canStillBet(p));
  if (!someoneCanCall || max <= state.currentBet) return legal;
  if (state.currentBet === 0) {
    legal.bet = { min: Math.min(state.config.bigBlind, max), max };
  } else if (!state.acted.includes(seat) || state.currentBet - player.streetBet >= state.lastRaise) {
    legal.raise = { min: Math.min(state.currentBet + state.lastRaise, max), max };
  }
  return legal;
}

/** Throws unless `to` is a whole number of chips inside the legal range. */
function checkSize(type: 'bet' | 'raise', to: number, range: { min: number; max: number } | undefined): void {
  if (!range) throw new Error(`Illegal action: cannot ${type} here`);
  if (!Number.isInteger(to) || to < range.min || to > range.max) {
    throw new Error(`Illegal action: ${type} to ${to} is outside ${range.min}–${range.max}`);
  }
}

/** The state after the player to act does `action`. Throws an Error when the action isn't legal. */
export function applyAction(state: GameState, action: GameAction): GameState {
  const legal = legalActions(state);
  if (!legal) throw new Error('Illegal action: the hand is over');
  const next = copyState(state);
  const player = next.players[legal.seat];
  let added = 0;

  switch (action.type) {
    case 'fold':
      if (!legal.canFold) throw new Error('Illegal action: cannot fold when checking is free');
      player.folded = true;
      break;
    case 'check':
      if (!legal.canCheck) throw new Error('Illegal action: cannot check when facing a bet');
      break;
    case 'call':
      if (!legal.call) throw new Error('Illegal action: there is nothing to call');
      added = putIn(player, legal.call.amount);
      break;
    case 'bet':
    case 'raise': {
      checkSize(action.type, action.to, legal[action.type]);
      added = putIn(player, action.to - player.streetBet);
      const increase = action.to - next.currentBet;
      next.currentBet = action.to;
      // Only a full bet or raise sets a new minimum and gives everyone a fresh turn.
      if (increase >= next.lastRaise) {
        next.lastRaise = increase;
        next.acted = [];
      }
      break;
    }
    default:
      throw new Error(`Illegal action: unknown type ${(action as { type: string }).type}`);
  }

  if (!next.acted.includes(legal.seat)) next.acted.push(legal.seat);
  const event: HandEvent = {
    type: 'action',
    seat: legal.seat,
    street: next.street,
    action: action.type,
    to: player.streetBet,
    added,
    allIn: player.allIn,
  };
  next.events.push(event);
  advance(next, legal.seat);
  return next;
}
