/**
 * The coach for one question: reads the hand and board, estimates both ranges from the action so far
 * (villain.ts), puts a rough EV and a grade on every option (evaluateOptions.ts) and explains them
 * (explain.ts). Pure and deterministic: all randomness is seeded from the scenario id.
 * Heuristic advice for learning, NOT solver output.
 */
import { evaluateOptions } from './evaluateOptions';
import { explain } from './explain';
import { seedFrom, seededRng } from './random';
import { readBoard, readHand } from './reading';
import { parseScenario, situationOf } from './scenario';
import type { ScenarioAnalysis } from './types';
import { playLine } from './villain';

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;
const share = (x: number) => round(Math.min(1, Math.max(0, x)), 3);

/** Throws on an invalid id. */
export function analyze(scenarioId: string): ScenarioAnalysis {
  const scenario = parseScenario(scenarioId);
  if (!scenario) throw new Error(`Invalid scenario: ${scenarioId}`);
  const { matchup, role, hole, board, line } = scenario;
  const spot = situationOf(scenario);
  const random = seededRng(seedFrom(scenarioId));
  const hand = readHand(hole, board);
  const texture = readBoard(board);
  const state = playLine(matchup, role, board, line, hole, random);
  const numbers = evaluateOptions(hole, board, spot, state, hand, texture, random);
  const context = { spot, hand, texture, numbers };
  return {
    scenarioId,
    equity: share(numbers.equity),
    ...(numbers.potOdds === undefined ? {} : { potOdds: share(numbers.potOdds) }),
    hand,
    texture,
    rangeEquity: share(state.heroStrength.average),
    options: numbers.options.map((o) => ({
      choice: o.choice,
      result: o.result,
      ev: round(o.ev, 1) + 0,
      ...(o.foldFrequency === undefined ? {} : { foldFrequency: share(o.foldFrequency), equityWhenCalled: share(o.equityWhenCalled!) }),
      explanation: explain(o, context),
    })),
    best: numbers.best,
  };
}
