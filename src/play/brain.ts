/** What the play worker does: a bot's move, and the coach's grade. Same hand, same answer. */
import { botAction } from '../bots';
import type { GameAction } from '../engine/types';
import { gradeDecision } from '../live';
import { seedFrom, seededRng } from '../postflop/random';
import { decodeActions, handState, legalize, viewOf } from './table';
import type { HandRecord, LiveGrade } from './types';

/** The move of the bot whose turn it is. Always legal. */
export function botMove(hand: HandRecord): GameAction {
  const view = viewOf(hand, handState(hand));
  const style = view.styles[view.seat];
  if (!style) throw new Error('It’s not a bot’s turn');
  const random = seededRng(seedFrom(`${hand.id}:${hand.actions}`));
  return legalize(botAction(view, style, random), view.legal);
}

/** Grades the action at `index`. */
export function gradeMove(hand: HandRecord, index: number): LiveGrade {
  const before = { ...hand, actions: hand.actions.split(' ').slice(0, index).join(' ') };
  return gradeDecision(viewOf(before, handState(before)), decodeActions(hand.actions)[index]);
}
