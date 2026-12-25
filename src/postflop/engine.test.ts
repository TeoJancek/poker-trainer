/** The drills do their own chip maths (scenario.ts). Replays them in the real engine to prove they agree. */
import { describe, expect, it } from 'vitest';
import { applyAction, createHand, legalActions, potTotal } from '../engine/game';
import { CHIPS_PER_BB, type GameAction, type GameState } from '../engine/types';
import { POSITIONS } from '../poker/positions';
import { OPEN_SIZE, STACK_BB } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import { dealScenario } from './drill';
import { bettingTotal, matchupPositions, parseScenario, situationOf } from './scenario';
import type { PostflopChoice, PostflopScenario } from './types';

const chips = (bb: number) => Math.round(bb * CHIPS_PER_BB);

function toFlop(s: PostflopScenario): GameState {
  const { pfr, caller } = matchupPositions(s.matchup);
  const used = new Set([...s.hole, ...s.board]);
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
  const hero = POSITIONS.indexOf(s.role === 'pfr' ? pfr : caller);
  const holes = POSITIONS.map((_, i) => (i === hero ? s.hole : [rest.pop()!, rest.pop()!]));
  let state = createHand({
    players: POSITIONS.map((p) => ({ id: p, name: p, stack: chips(STACK_BB) })),
    button: POSITIONS.indexOf('BTN'),
    smallBlind: chips(0.5),
    bigBlind: chips(1),
    deck: [...holes.flat(), ...s.board, ...rest],
  });
  while (state.street === 'preflop') {
    const seat = POSITIONS[state.toAct!];
    state = applyAction(state, seat === pfr ? { type: 'raise', to: chips(OPEN_SIZE) } : seat === caller ? { type: 'call' } : { type: 'fold' });
  }
  return state;
}

function play(state: GameState, choice: PostflopChoice): GameState {
  const me = state.players[state.toAct!];
  const facing = Math.max(...state.players.map((p) => p.streetBet)) / CHIPS_PER_BB;
  const middle = (potTotal(state) - state.players.reduce((sum, p) => sum + p.streetBet, 0)) / CHIPS_PER_BB;
  const action: GameAction =
    choice === 'fold' || choice === 'check' || choice === 'call'
      ? { type: choice }
      : { type: facing > 0 ? 'raise' : 'bet', to: chips(bettingTotal(choice, middle, facing, me.streetBet / CHIPS_PER_BB, me.stack / CHIPS_PER_BB)) };
  return applyAction(state, action);
}

describe('drill scenarios in the engine', () => {
  it('have the same pot, stacks and turn, and every button is a legal action', () => {
    const random = seededRandom(11);
    for (let i = 0; i < 300; i++) {
      const id = dealScenario({ drills: [], matchups: [] }, random);
      const s = parseScenario(id)!;
      const spot = situationOf(s);
      const state = s.line.flat().reduce(play, toFlop(s));
      const hero = state.players[state.toAct!];
      expect(hero.id, id).toBe(spot.hero);
      expect(state.street, id).toBe(spot.street);
      expect(state.board, id).toEqual(s.board);
      expect(hero.stack, id).toBe(chips(spot.heroStack));
      expect(potTotal(state), id).toBe(chips(spot.pot));
      expect(legalActions(state)!.call?.amount ?? 0, id).toBe(chips(spot.toCall));
      for (const o of spot.options) expect(() => play(state, o.choice), `${id} ${o.choice}`).not.toThrow();
    }
  });
});
