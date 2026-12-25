/** BOT CONTRACT (implemented in phase 2). */
import type { CardId, GameAction, HandEvent, LegalActions, PlayerState, Street } from '../engine/types';

export const BOT_STYLES = ['nit', 'tag', 'lag', 'station'] as const;
export type BotStyle = (typeof BOT_STYLES)[number];

/** Everything a bot may know: its own cards and public information, never another player's hole cards. */
export interface BotView {
  seat: number;
  hole: [CardId, CardId];
  board: CardId[];
  street: Street;
  pot: number;
  button: number;
  bigBlind: number;
  players: Omit<PlayerState, 'hole'>[];
  events: HandEvent[];
  legal: LegalActions;
}

export interface Bot {
  style: BotStyle;
  name: string;
  /** Always resolves to a legal action, in at most ~1s. */
  decide(view: BotView, random: () => number): Promise<GameAction>;
}
