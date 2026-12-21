/**
 * Elo-style rating. Each hand is treated as an "opponent" whose rating is its difficulty:
 * obvious hands = 800, borderline hands = 1100. Correct = 1, Mixed = ½, Mistake = 0.
 * Calibration: random clicking settles around 900–1000; ~95% accuracy reaches ~1500+.
 */
import { RESULT_SCORE, type Result } from './grading';

export const START_RATING = 1000;
export const K_FACTOR = 24;

/** closeness (0..1, see dealer.closeness) → difficulty rating. */
export function difficultyFor(closeness: number): number {
  return Math.round(800 + Math.min(1, Math.max(0, closeness)) * 300);
}

export function expectedScore(rating: number, difficulty: number): number {
  return 1 / (1 + Math.pow(10, (difficulty - rating) / 400));
}

export function ratingDelta(rating: number, difficulty: number, result: Result): number {
  const delta = K_FACTOR * (RESULT_SCORE[result] - expectedScore(rating, difficulty));
  return Math.round(delta * 10) / 10;
}
