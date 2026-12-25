/** Placeholder until the bots are in: checks when it's free, else folds. */
import type { GameAction } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import type { BotStyle, TableView } from './types';

/** What a bot does. The caller makes sure the result is legal (play/table.ts legalize). */
export function botAction(view: TableView, _style: BotStyle, _random: RandomFn): GameAction {
  return view.legal.canCheck ? { type: 'check' } : { type: 'fold' };
}
