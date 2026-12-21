import { describe, expect, it } from 'vitest';
import { parseHandClass } from '../poker/cards';
import { seededRandom } from '../poker/testUtils';
import { addDays } from './dates';
import {
  addMistake,
  applyReview,
  buildReviewRun,
  deckStats,
  dueCards,
  dueForecast,
  emptyDeck,
  passesReview,
  reviewCardId,
} from './review';
import { REVIEW_INTERVALS, type ReviewDeck } from './types';

const DAY = '2026-12-21';
const NOW = 1_000;

describe('addMistake', () => {
  it('adds a new card due tomorrow at step 0', () => {
    const deck = addMistake(emptyDeck(), 'RFI:UTG', 'K9o', DAY, NOW);
    const card = deck.cards['RFI:UTG|K9o'];
    expect(card).toEqual({ id: 'RFI:UTG|K9o', spotId: 'RFI:UTG', hand: 'K9o', step: 0, due: '2026-12-22', addedAt: NOW, lapses: 0, reviews: 0 });
    expect(reviewCardId('RFI:UTG', 'K9o')).toBe(card.id);
  });

  it('never duplicates: the same spot + hand resets the existing card', () => {
    let deck = addMistake(emptyDeck(), 'RFI:UTG', 'K9o', DAY, NOW);
    deck = applyReview(deck, 'RFI:UTG|K9o', true, '2026-12-22', 2_000); // step 1, due 12-25
    deck = applyReview(deck, 'RFI:UTG|K9o', true, '2026-12-25', 3_000); // step 2
    const reset = addMistake(deck, 'RFI:UTG', 'K9o', '2026-12-26', 4_000);
    expect(Object.keys(reset.cards)).toEqual(['RFI:UTG|K9o']);
    expect(reset.cards['RFI:UTG|K9o']).toMatchObject({ step: 0, due: '2026-12-27', lapses: 1, addedAt: NOW, reviews: 2 });
  });

  it('keeps different hands and spots apart, and is pure', () => {
    const base = emptyDeck();
    const a = addMistake(base, 'RFI:UTG', 'K9o', DAY, NOW);
    const b = addMistake(a, 'RFI:HJ', 'K9o', DAY, NOW);
    const c = addMistake(b, 'RFI:UTG', 'K9s', DAY, NOW);
    expect(Object.keys(c.cards)).toHaveLength(3);
    expect(base.cards).toEqual({});
    expect(Object.keys(a.cards)).toHaveLength(1);
  });
});

describe('applyReview', () => {
  it('climbs the full ladder 1 → 3 → 7 → 14 → 30 days, then retires', () => {
    let deck = addMistake(emptyDeck(), 'bbDefense:BB:BTN', 'K5o', DAY, NOW);
    const id = 'bbDefense:BB:BTN|K5o';
    let today = deck.cards[id].due;
    expect(today).toBe(addDays(DAY, 1));
    const waits: number[] = [];
    for (let i = 1; i < REVIEW_INTERVALS.length; i++) {
      deck = applyReview(deck, id, true, today, NOW + i);
      const card = deck.cards[id];
      expect(card.step).toBe(i);
      expect(card.reviews).toBe(i);
      expect(card.lastReviewedAt).toBe(NOW + i);
      waits.push(REVIEW_INTERVALS[card.step]);
      expect(card.due).toBe(addDays(today, REVIEW_INTERVALS[i]));
      today = card.due;
    }
    expect(waits).toEqual([3, 7, 14, 30]);
    // Passing the 30-day step retires it.
    deck = applyReview(deck, id, true, today, NOW + 99);
    expect(deck.cards[id]).toBeUndefined();
    expect(deck.retired).toBe(1);
  });

  it('a failed review goes back to step 0, due tomorrow, one more lapse', () => {
    let deck = addMistake(emptyDeck(), 'RFI:CO', 'Q8o', DAY, NOW);
    deck = applyReview(deck, 'RFI:CO|Q8o', true, '2026-12-22', 2);
    deck = applyReview(deck, 'RFI:CO|Q8o', true, '2026-12-25', 3);
    expect(deck.cards['RFI:CO|Q8o'].step).toBe(2);
    deck = applyReview(deck, 'RFI:CO|Q8o', false, '2027-01-01', 4);
    expect(deck.cards['RFI:CO|Q8o']).toMatchObject({ step: 0, due: '2027-01-02', lapses: 1, reviews: 3, lastReviewedAt: 4 });
  });

  it('failing at the last step does not retire', () => {
    let deck: ReviewDeck = addMistake(emptyDeck(), 'RFI:CO', 'Q8o', DAY, NOW);
    deck = { ...deck, cards: { 'RFI:CO|Q8o': { ...deck.cards['RFI:CO|Q8o'], step: 4 } } };
    deck = applyReview(deck, 'RFI:CO|Q8o', false, DAY, 5);
    expect(deck.cards['RFI:CO|Q8o'].step).toBe(0);
    expect(deck.retired).toBe(0);
  });

  it('returns the same deck for an unknown card, and never mutates', () => {
    const deck = addMistake(emptyDeck(), 'RFI:CO', 'Q8o', DAY, NOW);
    expect(applyReview(deck, 'nope|AA', true, DAY, 1)).toBe(deck);
    const before = JSON.stringify(deck);
    applyReview(deck, 'RFI:CO|Q8o', true, DAY, 1);
    applyReview(deck, 'RFI:CO|Q8o', false, DAY, 1);
    expect(JSON.stringify(deck)).toBe(before);
  });

  it('mixed answers pass, mistakes fail', () => {
    expect(passesReview('correct')).toBe(true);
    expect(passesReview('mixed')).toBe(true);
    expect(passesReview('mistake')).toBe(false);
  });
});

/** A deck with cards due on the given dates (addedAt = index, for tie-breaking). */
function deckWith(entries: [spotId: string, hand: string, due: string][]): ReviewDeck {
  const deck = emptyDeck();
  entries.forEach(([spotId, hand, due], i) => {
    const id = reviewCardId(spotId, hand);
    deck.cards[id] = { id, spotId, hand, step: 0, due, addedAt: i, lapses: 0, reviews: 0 };
  });
  return deck;
}

describe('dueCards / buildReviewRun', () => {
  const deck = deckWith([
    ['RFI:UTG', 'A9o', '2026-12-21'],
    ['RFI:HJ', 'K9o', '2026-12-10'],
    ['RFI:CO', 'Q8o', '2026-12-25'],
    ['RFI:BTN', 'J5o', '2026-12-10'],
    ['gone:XX', 'AA', '2026-12-01'],
  ]);

  it('lists due cards most overdue first (ties: oldest added first)', () => {
    expect(dueCards(deck, DAY).map((c) => c.id)).toEqual(['gone:XX|AA', 'RFI:HJ|K9o', 'RFI:BTN|J5o', 'RFI:UTG|A9o']);
    expect(dueCards(deck, '2026-12-01').map((c) => c.id)).toEqual(['gone:XX|AA']);
  });

  it('deals the due cards as a review run, skipping removed spots', () => {
    const run = buildReviewRun(deck, DAY, seededRandom(1), 42)!;
    expect(run).toMatchObject({ kind: 'review', date: DAY, answers: [], position: 0, finished: false, startedAt: 42, updatedAt: 42 });
    expect(run.items.map((i) => i.reviewCardId)).toEqual(['RFI:HJ|K9o', 'RFI:BTN|J5o', 'RFI:UTG|A9o']);
    for (const item of run.items) {
      expect(item.origin).toBe('review');
      expect(item.reviewCardId).toBe(reviewCardId(item.spotId, item.hand));
      const info = parseHandClass(item.hand);
      expect(item.cards.map((c) => c.rank).sort()).toEqual([info.high, info.low].sort());
      expect(item.cards[0].suit === item.cards[1].suit).toBe(info.suited);
    }
  });

  it('respects the limit and returns undefined when nothing is due', () => {
    expect(buildReviewRun(deck, DAY, seededRandom(1), 1, 2)!.items).toHaveLength(2);
    expect(buildReviewRun(deck, '2026-12-09', seededRandom(1), 1)).toBeUndefined(); // only the removed spot
    expect(buildReviewRun(emptyDeck(), DAY)).toBeUndefined();
  });

  it('is deterministic for a seeded random', () => {
    expect(buildReviewRun(deck, DAY, seededRandom(7), 1)).toEqual(buildReviewRun(deck, DAY, seededRandom(7), 1));
  });
});

describe('deckStats / dueForecast', () => {
  it('counts due, total, retired and the next due date', () => {
    const deck = { ...deckWith([
      ['RFI:UTG', 'A9o', '2026-12-21'],
      ['RFI:HJ', 'K9o', '2026-12-10'],
      ['RFI:CO', 'Q8o', '2026-12-28'],
      ['RFI:BTN', 'J5o', '2026-12-24'],
    ]), retired: 3 };
    expect(deckStats(deck, DAY)).toEqual({ due: 2, total: 4, retired: 3, nextDue: '2026-12-24' });
    expect(deckStats(emptyDeck(), DAY)).toEqual({ due: 0, total: 0, retired: 0 });
    expect(dueForecast(deck, DAY, 4).map((d) => d.count)).toEqual([2, 0, 0, 1]);
    expect(dueForecast(deck, DAY, 4)[3].date).toBe('2026-12-24');
  });
});

describe('a card answered twice in one day', () => {
  it('moves up only once (Review session, then the same card in the Daily Drill)', () => {
    const today = '2026-12-21';
    let deck = addMistake(emptyDeck(), 'RFI:CO', 'K8o', '2026-12-20', 1);
    deck = applyReview(deck, 'RFI:CO|K8o', true, today, 2);
    expect(deck.cards['RFI:CO|K8o']).toMatchObject({ step: 1, due: '2026-12-24' });
    deck = applyReview(deck, 'RFI:CO|K8o', true, today, 3);
    expect(deck.cards['RFI:CO|K8o']).toMatchObject({ step: 1, due: '2026-12-24', reviews: 2 });
    deck = applyReview(deck, 'RFI:CO|K8o', false, today, 4);
    expect(deck.cards['RFI:CO|K8o']).toMatchObject({ step: 0, due: '2026-12-22' });
  });
});
