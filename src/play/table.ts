/** Between saved hands and the engine: rebuild a hand step by step, and show each player only what they may see. */
import type { BotStyle, TableView } from '../bots/types';
import { applyAction, createHand, legalActions, potTotal } from '../engine/game';
import type { CardId, GameAction, GameState, HandConfig, LegalActions } from '../engine/types';
import { POSITIONS, type Position } from '../poker/positions';
import type { HandRecord } from './types';

const CODES = { fold: 'f', check: 'x', call: 'c', bet: 'b', raise: 'r' } as const;

export const encodeAction = (a: GameAction): string => (a.type === 'bet' || a.type === 'raise' ? `${CODES[a.type]}${a.to}` : CODES[a.type]);

export function decodeActions(text: string): GameAction[] {
  if (!text) return [];
  return text.split(' ').map((code): GameAction => {
    if (code === 'f') return { type: 'fold' };
    if (code === 'x') return { type: 'check' };
    if (code === 'c') return { type: 'call' };
    const to = Number(code.slice(1));
    if ((code[0] !== 'b' && code[0] !== 'r') || !Number.isSafeInteger(to) || to <= 0) throw new Error(`Unknown action: ${code}`);
    return { type: code[0] === 'b' ? 'bet' : 'raise', to };
  });
}

export function handConfig(hand: HandRecord): HandConfig {
  const dealt = new Set(hand.cards);
  // The rest of the deck is never reached; the engine only wants it complete.
  const rest: CardId[] = [];
  for (let c = 0; c < 52; c++) if (!dealt.has(c)) rest.push(c);
  return {
    players: hand.seats.map(({ id, name, stack }) => ({ id, name, stack })),
    button: hand.button,
    smallBlind: hand.smallBlind,
    bigBlind: hand.bigBlind,
    deck: [...hand.cards, ...rest],
  };
}

/** The state after the blinds, then after each action. Throws when the record isn't a possible hand. */
export function handStates(hand: HandRecord): GameState[] {
  const states = [createHand(handConfig(hand))];
  for (const action of decodeActions(hand.actions)) states.push(applyAction(states[states.length - 1], action));
  return states;
}

export const handState = (hand: HandRecord): GameState => {
  let state = createHand(handConfig(hand));
  for (const action of decodeActions(hand.actions)) state = applyAction(state, action);
  return state;
};

export const withAction = (hand: HandRecord, action: GameAction): HandRecord => ({ ...hand, actions: hand.actions ? `${hand.actions} ${encodeAction(action)}` : encodeAction(action) });

/** What the player to act knows. Throws when the hand is over. */
export function viewOf(hand: HandRecord, state: GameState): TableView {
  const legal = legalActions(state);
  if (!legal) throw new Error('The hand is over');
  return {
    game: hand.game,
    seat: legal.seat,
    hole: [...state.players[legal.seat].hole],
    board: [...state.board],
    street: state.street,
    pot: potTotal(state),
    button: hand.button,
    smallBlind: hand.smallBlind,
    bigBlind: hand.bigBlind,
    players: state.players.map(({ hole: _hidden, ...player }) => player),
    styles: hand.seats.map((s): BotStyle | null => s.style ?? null),
    events: state.events,
    legal,
  };
}

/** The nearest legal action: sizes are moved into range, and what isn't possible becomes a check, call or fold. */
export function legalize(action: GameAction, legal: LegalActions): GameAction {
  const passive: GameAction = legal.canCheck ? { type: 'check' } : { type: 'fold' };
  switch (action.type) {
    case 'fold':
    case 'check':
      return passive;
    case 'call':
      return legal.call ? { type: 'call' } : passive;
    default: {
      const type = legal.raise ? 'raise' : legal.bet ? 'bet' : null;
      if (!type) return legal.call ? { type: 'call' } : passive;
      const { min, max } = legal[type]!;
      const to = Number.isFinite(action.to) ? Math.round(action.to) : min;
      return { type, to: Math.min(max, Math.max(min, to)) };
    }
  }
}

/** Position per seat. With fewer players the early positions go first; heads-up the button is also the small blind. */
export function seatPositions(count: number, button: number): Position[] {
  if (count === 2) return button === 0 ? ['BTN', 'BB'] : ['BB', 'BTN'];
  // From the button: BTN, SB, BB, then the earliest seat that is left.
  const order: Position[] = ['BTN', 'SB', 'BB', ...POSITIONS.slice(6 - count, 3)];
  return Array.from({ length: count }, (_, seat) => order[(seat - button + count) % count]);
}
