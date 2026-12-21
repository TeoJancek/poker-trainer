import { describe, expect, it } from 'vitest';
import { START_RATING, difficultyFor, ratingDelta } from './rating';

describe('rating', () => {
  it('goes up on correct and down on mistakes', () => {
    for (const c of [0, 0.6, 1]) {
      expect(ratingDelta(START_RATING, difficultyFor(c), 'correct')).toBeGreaterThan(0);
      expect(ratingDelta(START_RATING, difficultyFor(c), 'mistake')).toBeLessThan(0);
    }
  });
  it('settles a random clicker near the starting rating', () => {
    // on a borderline hand a random click is roughly 1/3 correct, 1/3 mixed, 1/3 mistake (score ½)
    let rating = START_RATING;
    for (let i = 0; i < 300; i++) {
      const result = (['correct', 'mixed', 'mistake'] as const)[i % 3];
      rating += ratingDelta(rating, difficultyFor(1), result);
    }
    expect(rating).toBeGreaterThan(1000);
    expect(rating).toBeLessThan(1200);
  });

  it('rewards hard hands more and punishes easy mistakes more', () => {
    expect(ratingDelta(1000, difficultyFor(1), 'correct')).toBeGreaterThan(ratingDelta(1000, difficultyFor(0), 'correct'));
    expect(ratingDelta(1000, difficultyFor(0), 'mistake')).toBeLessThan(ratingDelta(1000, difficultyFor(1), 'mistake'));
  });
});
