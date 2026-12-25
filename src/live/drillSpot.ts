/** Recognises hands that are (nearly) a question of the postflop trainer, so they get exactly the same grade. */
import type { TableView } from '../bots/types';
import type { GameAction } from '../engine/types';
import { parseScenario, scenarioId, situationOf } from '../postflop/scenario';
import type { Matchup, PostflopChoice, PostflopLine } from '../postflop/types';
import { chartPositions, preflopLine, startStacks } from './preflopLine';
import { allInTo } from './text';

const FRACTIONS: [PostflopChoice, number][] = [['b33', 0.33], ['b50', 0.5], ['b75', 0.75], ['b100', 1]];

/** The drill size closest to a bet, or null when none is within a quarter of it. */
function snapBet(to: number, pot: number): PostflopChoice | null {
  const ratio = to / pot;
  const [choice, size] = FRACTIONS.reduce((a, b) => (Math.abs(Math.log(ratio / b[1])) < Math.abs(Math.log(ratio / a[1])) ? b : a));
  return Math.abs(ratio / size - 1) <= 0.25 ? choice : null;
}

const snapRaise = (to: number, facing: number): PostflopChoice | null => (to >= 2.25 * facing && to <= 3.75 * facing ? 'raise' : null);

const EARLY = ['UTG', 'HJ', 'CO'];

export interface DrillSpot {
  id: string;
  /** Hero's action as a drill choice. */
  choice: PostflopChoice;
}

export function drillSpot(view: TableView, action: GameAction): DrillSpot | null {
  const { bigBlind, seat, board } = view;
  const positions = chartPositions(view);
  const played = preflopLine(view).steps.filter((s) => s.action !== 'fold');
  if (view.players.length < 4 || played.length !== 2) return null;
  const [open, answer] = played;
  if (open.action !== 'raise' || answer.action !== 'call' || open.allIn || answer.allIn || open.to < 2 * bigBlind || open.to > 3.25 * bigBlind) return null;
  const opener = positions[open.seat];
  const caller = positions[answer.seat];
  const matchup: Matchup | null = caller === 'BB' ? (opener === 'BTN' ? 'BTNvBB' : EARLY.includes(opener) ? 'COvBB' : null) : caller === 'BTN' && opener === 'CO' ? 'COvBTN' : null;
  if (!matchup || (seat !== open.seat && seat !== answer.seat)) return null;
  const start = startStacks(view);
  const effective = Math.min(start[open.seat], start[answer.seat]) / bigBlind;
  if (effective < 70 || effective > 150) return null;

  const line: PostflopLine = [];
  let pot = 0;
  let middle = 0;
  let facing = 0;
  for (const e of view.events) {
    if (e.type === 'street') {
      line.push([]);
      middle = pot;
      facing = 0;
    }
    if (e.type === 'post') pot += e.amount;
    if (e.type !== 'action') continue;
    pot += e.added;
    if (e.street === 'preflop') continue;
    let choice: PostflopChoice | null;
    if (e.action === 'bet' || e.action === 'raise') {
      // An all-in is only the same question with nearly the same stacks.
      if (e.allIn) choice = effective >= 85 && effective <= 115 ? 'allin' : null;
      else choice = facing ? snapRaise(e.to, facing) : snapBet(e.to, middle);
      facing = e.to;
    } else choice = e.action;
    if (!choice) return null;
    line[line.length - 1].push(choice);
  }

  const role = seat === open.seat ? 'pfr' : 'caller';
  const drill = board.length === 5 ? 'river' : board.length === 4 ? 'turn' : role === 'pfr' ? 'cbet' : 'vsCbet';
  const id = scenarioId({ drill, matchup, role, hole: view.hole, board: view.board, line });
  const scenario = parseScenario(id);
  if (!scenario) return null;
  const situation = situationOf(scenario);
  const ratio = situation.pot / (view.pot / bigBlind);
  if (ratio < 0.75 || ratio > 1.33) return null;

  let choice: PostflopChoice | null;
  if (action.type === 'bet' || action.type === 'raise') {
    const villain = view.players[seat === open.seat ? answer.seat : open.seat];
    if (action.to >= 0.95 * Math.min(allInTo(view), villain.streetBet + villain.stack)) choice = 'allin';
    else choice = facing ? snapRaise(action.to, facing) : snapBet(action.to, middle);
  } else choice = action.type;
  return choice && situation.options.some((o) => o.choice === choice) ? { id, choice } : null;
}
