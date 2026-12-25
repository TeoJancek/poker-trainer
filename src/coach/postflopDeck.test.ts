import { describe, expect, it } from 'vitest';
import { seededRandom } from '../poker/testUtils';
import { dealScenario } from '../postflop/drill';
import { isScenarioId, parseScenario, scenarioHand, situationOf } from '../postflop/scenario';
import type { PostflopRecord } from '../postflop/types';
import { buildDailyRun } from './daily';
import { spotTitle } from './postflopDeck';
import { addMistake, applyReview, buildReviewRun, emptyDeck, reviewCardId } from './review';

const now = new Date(2026, 11, 25, 12).getTime();
const today = '2026-12-25';

/** Folds every river bet that should be called. */
function riverFolds(n: number): PostflopRecord[] {
  const random = seededRandom(5);
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    ts: now - i * 60_000,
    scenarioId: dealScenario({ drills: ['river'], matchups: [], facingBet: true }, random),
    group: 'topPair',
    choice: 'fold',
    best: 'call',
    result: 'mistake',
    equity: 0.5,
  }));
}

describe('postflop in the Daily Drill', () => {
  const build = (postflop: PostflopRecord[]) => buildDailyRun({ deck: emptyDeck(), history: [], postflop, today, random: seededRandom(1), now });

  it('stays preflop until there are enough postflop answers', () => {
    expect(build([]).items.some((i) => isScenarioId(i.spotId))).toBe(false);
    expect(build(riverFolds(9)).items.some((i) => isScenarioId(i.spotId))).toBe(false);
  });

  it('then mixes in about a third, aimed at the leak', () => {
    const run = build(riverFolds(20));
    const postflop = run.items.filter((i) => isScenarioId(i.spotId));
    expect(run.items).toHaveLength(10);
    expect(postflop.length).toBeGreaterThanOrEqual(3);
    expect(postflop.length).toBeLessThanOrEqual(5);
    for (const item of postflop) {
      expect(item.origin).toBe('leak');
      expect(situationOf(parseScenario(item.spotId)!)).toMatchObject({ street: 'river' });
      expect(situationOf(parseScenario(item.spotId)!).toCall).toBeGreaterThan(0);
    }
  });
});

describe('postflop review cards', () => {
  it('come back as the same question and move along the schedule', () => {
    const id = 'pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d3s:x-b33-c/x-b75-c/x';
    const hand = scenarioHand(id);
    const deck = addMistake(emptyDeck(), id, hand, today, now);
    const run = buildReviewRun(deck, '2026-12-26', seededRandom(1), now)!;
    expect(run.items).toEqual([{ spotId: id, hand: 'AKo', cards: [{ rank: 'A', suit: 'h' }, { rank: 'K', suit: 'd' }], origin: 'review', reviewCardId: reviewCardId(id, hand) }]);
    expect(applyReview(deck, reviewCardId(id, hand), true, '2026-12-26', now).cards[reviewCardId(id, hand)].step).toBe(1);
    expect(spotTitle(id)).toBe('BTN vs BB · river');
  });
});
