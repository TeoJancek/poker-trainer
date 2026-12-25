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
  /** Phase 2: bot name and style tag. */
  name?: string;
  tag?: string;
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
