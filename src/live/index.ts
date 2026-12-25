/** Placeholder until the live coach is in. */
import type { TableView } from '../bots/types';
import type { GameAction } from '../engine/types';
import type { LiveGrade } from '../play/types';

/** Grades what the player to act did (`view` is from just before the action). */
export function gradeDecision(_view: TableView, _action: GameAction): LiveGrade {
  return { result: 'correct', basis: 'equity', best: '', explanation: '', cost: 0 };
}
