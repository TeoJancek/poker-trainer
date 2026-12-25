/**
 * Rebuilds a saved hand step by step from its config and events.
 */
import { applyAction, createHand } from './game';
import type { GameAction, GameState, HandConfig, HandEvent } from './types';

/** The state after the blinds, then after each player action. Posts, streets and payouts follow from the rules. */
export function replayHand(config: HandConfig, events: readonly HandEvent[]): GameState[] {
  const states = [createHand(config)];
  for (const event of events) {
    if (event.type !== 'action') continue;
    const action: GameAction =
      event.action === 'bet' || event.action === 'raise' ? { type: event.action, to: event.to } : { type: event.action };
    states.push(applyAction(states[states.length - 1], action));
  }
  return states;
}
