/** BOT CONTRACT. Bots are pure functions: the same view, style and random numbers give the same action. */
import type { CardId, HandEvent, LegalActions, PlayerState, Street } from '../engine/types';

export const BOT_STYLES = ['nit', 'tag', 'lag', 'station'] as const;
export type BotStyle = (typeof BOT_STYLES)[number];

export const BOT_STYLE_INFO: Record<BotStyle, { tag: string; label: string; description: string }> = {
  nit: { tag: 'Nit', label: 'Nit', description: 'Plays few hands and rarely bluffs. Respect their raises.' },
  tag: { tag: 'TAG', label: 'Tight-aggressive', description: 'Solid: good hands, played with bets and raises.' },
  lag: { tag: 'LAG', label: 'Loose-aggressive', description: 'Plays many hands and bluffs a lot. Call down lighter.' },
  station: { tag: 'Station', label: 'Calling station', description: 'Calls far too much. Bet good hands for value, don’t bluff.' },
};

/**
 * What one player knows when it's their turn: their own cards and what everyone at the table can see.
 * Never another player's hole cards. Used by the bots and by the coach (for hero's decisions).
 */
export interface TableView {
  game: 'cash' | 'sng';
  /** The player this view belongs to; always the one to act. */
  seat: number;
  hole: [CardId, CardId];
  board: CardId[];
  street: Street;
  /** Everything in the middle, this street's bets included. */
  pot: number;
  button: number;
  smallBlind: number;
  bigBlind: number;
  /** Clockwise, only the players dealt into this hand (2–6). `stack` is what's left behind. */
  players: Omit<PlayerState, 'hole'>[];
  /** Style per seat, shown at the table. null = the human. */
  styles: (BotStyle | null)[];
  events: HandEvent[];
  legal: LegalActions;
}
