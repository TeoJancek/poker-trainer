/**
 * Mistake Review: a spaced-repetition deck of exact spot + hand mistakes.
 * OWNER: Agent B. Pure functions.
 *
 * Rules: a wrong answer anywhere adds the card (or resets an existing one) → due tomorrow, step 0.
 * In a review: pass (correct or mixed) → next interval (REVIEW_INTERVALS: 1, 3, 7, 14, 30 days);
 * passing the 30-day step retires the card. Fail → back to step 0 (due tomorrow).
 */
import type { HandClass, RandomFn } from '../poker/cards';
import type { Result } from '../poker/grading';
import type { DeckRun, LocalDate, ReviewCard, ReviewDeck } from './types';

export const reviewCardId = (spotId: string, hand: HandClass): string => `${spotId}|${hand}`;

export const emptyDeck = (): ReviewDeck => ({ cards: {}, retired: 0 });

/** Mixed answers are played sometimes, so they pass a review. */
export const passesReview = (result: Result): boolean => result !== 'mistake';

/** STUB — Agent B implements. */
export function addMistake(deck: ReviewDeck, _spotId: string, _hand: HandClass, _today: LocalDate, _now: number): ReviewDeck {
  return deck;
}

/** STUB — Agent B implements. */
export function applyReview(deck: ReviewDeck, _cardId: string, _passed: boolean, _today: LocalDate, _now: number): ReviewDeck {
  return deck;
}

/** Cards due on or before `today`, most overdue first. */
export function dueCards(deck: ReviewDeck, today: LocalDate): ReviewCard[] {
  return Object.values(deck.cards)
    .filter((c) => c.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.addedAt - b.addedAt);
}

/** A review session over today's due cards (at most `limit`), or undefined when nothing is due. STUB. */
export function buildReviewRun(_deck: ReviewDeck, _today: LocalDate, _random: RandomFn = Math.random, _now: number = Date.now(), _limit = 30): DeckRun | undefined {
  return undefined;
}
