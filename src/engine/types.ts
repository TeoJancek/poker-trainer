/**
 * ENGINE CONTRACT — cards as numbers, game state, actions, results and hand history.
 * Pure data (JSON-safe). No React, no DOM. Play money only.
 *
 * Amounts are INTEGER chips. The caller picks the scale: cash hands use CHIPS_PER_BB per big blind,
 * a Sit & Go uses its real chip counts.
 */

/** 0..51: `rank * 4 + suit`, rank 0 = Two … 12 = Ace, suit 0..3 = s h d c (the order of SUITS). */
export type CardId = number;

/** Chips per big blind for cash hands and drills (so 0.01bb is the smallest unit). */
export const CHIPS_PER_BB = 100;

export const HAND_RANK_NAMES = [
  'High card',
  'Pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
] as const;
/** Index into HAND_RANK_NAMES. A royal flush is an ace-high straight flush. */
export type HandRankCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Comparable strength of the best 5 of 5–7 cards: higher wins, equal ties.
 * Layout: category << 20 | five 4-bit ranks (most significant first), so `value >> 20` is the category.
 */
export type HandValue = number;

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export const STREETS: readonly Street[] = ['preflop', 'flop', 'turn', 'river'];

export interface PlayerConfig {
  id: string;
  name: string;
  /** Chips before posting. Must be > 0. */
  stack: number;
}

export interface HandConfig {
  /** 2–10 players in clockwise seat order. */
  players: PlayerConfig[];
  /** Seat index of the dealer button. Heads-up, the button posts the small blind and acts first preflop. */
  button: number;
  smallBlind: number;
  bigBlind: number;
  ante?: number;
  /** A full shuffled deck (52 distinct ids). Hole cards are dealt from the front, then the board (no burn cards). */
  deck: CardId[];
}

/** `to` is always the TOTAL put in on this street ("raise to"), never the amount added. */
export type GameAction = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'bet'; to: number } | { type: 'raise'; to: number };

export interface LegalActions {
  seat: number;
  canFold: boolean;
  canCheck: boolean;
  /** Set when there's something to call: chips to add (capped by the stack) and whether that is all-in. */
  call?: { amount: number; to: number; allIn: boolean };
  /** Opening bet range, as street totals. `min` equals `max` when only an all-in is possible. */
  bet?: { min: number; max: number };
  /** Raise range, as street totals. Missing when a short all-in didn't reopen the betting. */
  raise?: { min: number; max: number };
}

export interface PlayerState {
  seat: number;
  id: string;
  name: string;
  stack: number;
  hole: [CardId, CardId];
  folded: boolean;
  allIn: boolean;
  /** Put in on the current street. */
  streetBet: number;
  /** Put in over the whole hand (blinds and antes included). */
  totalBet: number;
}

export interface Pot {
  amount: number;
  /** Seats that can win it. */
  eligible: number[];
}

/** What happened, in order. Enough to replay the hand. */
export type HandEvent =
  | { type: 'post'; seat: number; kind: 'ante' | 'sb' | 'bb'; amount: number; allIn: boolean }
  | {
      type: 'action';
      seat: number;
      street: Street;
      action: GameAction['type'];
      /** Street total after the action, and the chips this action added. */
      to: number;
      added: number;
      allIn: boolean;
    }
  /** An uncalled bet goes back before the pots are paid. */
  | { type: 'refund'; seat: number; amount: number }
  | { type: 'street'; street: 'flop' | 'turn' | 'river'; cards: CardId[] }
  | { type: 'show'; seat: number; value: HandValue }
  | { type: 'win'; seat: number; amount: number; pot: number };

export interface HandResult {
  pots: Pot[];
  /** Chips won per seat (refunds not included). */
  winnings: number[];
  /** Stack change per seat over the hand; always sums to 0. */
  net: number[];
  showdown: boolean;
}

export interface GameState {
  config: HandConfig;
  street: Street;
  board: CardId[];
  players: PlayerState[];
  /** Seat to act, or null when the hand is over. */
  toAct: number | null;
  /** Highest street total to match. */
  currentBet: number;
  /** Size of the last full bet/raise: the next raise must add at least this much. */
  lastRaise: number;
  /** Seats that acted since the last full bet/raise (they can only call or fold a short all-in). */
  acted: number[];
  events: HandEvent[];
  /** Set when the hand is over. */
  result?: HandResult;
}

/** A finished hand as saved for the replayer (phase 2 stores the last 200). */
export interface HandHistory {
  id: string;
  ts: number;
  game: 'cash' | 'sng';
  config: HandConfig;
  heroSeat: number;
  events: HandEvent[];
  result: HandResult;
}
