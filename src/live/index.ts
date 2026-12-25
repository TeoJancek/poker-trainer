/**
 * The live coach: grades one decision of a hand at the table. Coach advice from charts, simple models and equity
 * against estimated ranges, not solver output. Pure and deterministic: the randomness is seeded from the view.
 */
import type { TableView } from '../bots/types';
import type { GameAction } from '../engine/types';
import type { LiveGrade } from '../play/types';
import { gradePostflop } from './postflop';
import { gradePreflop } from './preflop';

/** Grades what the player to act did (`view` is from just before the action). */
export function gradeDecision(view: TableView, action: GameAction): LiveGrade {
  return view.street === 'preflop' ? gradePreflop(view, action) : gradePostflop(view, action);
}
