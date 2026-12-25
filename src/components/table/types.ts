/**
 * TABLE CONTRACT — one view model for every table: preflop spots, postflop drills and (phase 2) live play.
 * All amounts are in display units (bb for cash and drills), already rounded by the caller.
 */
import type { Card } from '../../poker/cards';

export interface TableSeat {
  /** Stable key, also the short label in the seat ("BTN"). */
  id: string;
  label: string;
  stack: number;
  /** Chips in front of the player on this street. */
  bet: number;
  folded: boolean;
  /** Short action label, e.g. "Raise", "Bet", "Call", "Check". */
  action?: string;
  /** Colour of the action chip: calls/checks green, bets/raises orange. */
  actionTone?: 'passive' | 'aggressive';
  /** It's this seat's turn (highlight ring). */
  active?: boolean;
  /** Bot name and style tag. */
  name?: string;
  tag?: string;
  /** Live tables only (see LiveTable). */
  live?: LiveSeat;
}

/** What a seat shows in a hand that is really being played. */
export interface LiveSeat {
  /** Hole cards: turned over, face down, or none (folded long ago). `out` = just folded, sliding away. */
  cards?: [Card, Card] | 'down' | 'out';
  /** Which of the two cards count in the winning hand; only set for winners. */
  used?: [boolean, boolean];
  /** Their hand at the showdown, in a word or two: "Two pair". */
  hand?: string;
  /** Gets (a part of) the pot. */
  winner?: boolean;
  /** Their turn: the ring fills in this many ms. `key` restarts it. */
  timer?: { ms: number; key: string };
  /** Place in the dealing order, for the deal animation. */
  dealt: number;
}

/** Chips on their way between a seat and the pot. */
export interface ChipMove {
  seatId: string;
  amount: number;
}

export interface TableModel {
  /** Clockwise. The hero seat is drawn at the bottom. */
  seats: TableSeat[];
  heroId: string;
  dealerId: string;
  /** Chips already in the middle (bets in front of seats not included). */
  pot: number;
  /** Shown under "Pot" (pot + bets on this street) when set. */
  totalPot?: number;
  /** 0–5 community cards. Undefined = preflop: the pot takes the middle. */
  board?: Card[];
  /** Board cards already seen before this view: only later ones animate in. */
  boardSeen?: number;
  unit?: 'bb' | '';
}

/** A hand being played: everything above, plus what moves. Every seat has `live`. */
export interface LiveTableModel extends TableModel {
  seats: (TableSeat & { live: LiveSeat })[];
  board: Card[];
  /** One amount per pot when an all-in split it, main pot first. */
  pots?: number[];
  /** Chip pictures count in this many chips (a big blind), so a Sit & Go's 1,500 isn't a tower of black chips. */
  chipUnit: number;
  /** Bets sliding to the middle, then the pot sliding to the winners. */
  toPot: ChipMove[];
  toWinners: ChipMove[];
  /** Board cards of the winning hand. */
  usedBoard?: boolean[];
  /** The result in the middle: "Bruno wins 12.5bb", "Two pair, kings and fives". */
  result?: { title: string; detail?: string };
}

export interface TableViewProps {
  model: TableModel;
  fourColor: boolean;
  /** Restarts the deal animations. */
  dealKey?: string | number;
}

/** One button of the action bar. */
export interface BarAction {
  id: string;
  label: string;
  /** Second line, e.g. "adds 3bb" or "1.8bb". */
  detail?: string;
  tone: 'fold' | 'check' | 'call' | 'raise' | 'allin';
  /** Keyboard shortcut (one upper-case character), shown on devices with a mouse. */
  shortcut?: string;
  /** Read by screen readers instead of label + detail. */
  ariaLabel?: string;
}

export interface ActionBarProps {
  actions: BarAction[];
  onAction: (id: string) => void;
  disabled?: boolean;
}
