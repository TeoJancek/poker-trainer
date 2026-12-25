import { describe, expect, it } from 'vitest';
import { fullDeck } from './deck';
import { applyAction, createHand } from './game';
import { replayHand } from './replay';
import type { GameAction, HandConfig } from './types';

describe('replayHand', () => {
  it('rebuilds every step after a JSON round trip', () => {
    const config: HandConfig = {
      players: [900, 400, 2000].map((stack, i) => ({ id: `p${i}`, name: `P${i}`, stack })),
      button: 0,
      smallBlind: 50,
      bigBlind: 100,
      ante: 10,
      deck: fullDeck(),
    };
    const actions: GameAction[] = [{ type: 'raise', to: 250 }, { type: 'call' }, { type: 'call' }, { type: 'check' }, { type: 'bet', to: 300 }];
    const steps = [createHand(config)];
    for (const action of actions) steps.push(applyAction(steps[steps.length - 1], action));
    const saved = JSON.parse(JSON.stringify({ config, events: steps[steps.length - 1].events }));
    expect(replayHand(saved.config, saved.events)).toEqual(steps);
  });
});
