/**
 * Mistake Review: a spaced-repetition deck of exact spot + hand mistakes.
 * OWNER: Agent B. Pure functions.
 *
 * Rules: a wrong answer anywhere adds the card (or resets an existing one) → due tomorrow, step 0.
 * In a review: pass (correct or mixed) → next interval (REVIEW_INTERVALS: 1, 3, 7, 14, 30 days);
 * passing the 30-day step retires the card. Fail → back to step 0 (due tomorrow).
 */
import { dealCardsForHand, type HandClass, type RandomFn } from '../poker/cards';
import type { Result } from '../poker/grading';
import { getSpot } from '../poker/spots';
import { addDays } from './dates';
import { postflopHand } from './postflopDeck';
import { REVIEW_INTERVALS, type DeckItem, type DeckRun, type LocalDate, type ReviewCard, type ReviewDeck } from './types';

export const reviewCardId = (spotId: string, hand: HandClass): string => `${spotId}|${hand}`;

export const emptyDeck = (): ReviewDeck => ({ cards: {}, retired: 0 });

/** Mixed answers are played sometimes, so they pass a review. */
export const passesReview = (result: Result): boolean => result !== 'mistake';

const LAST_STEP = REVIEW_INTERVALS.length - 1;

/** Due date for a card waiting out interval `step`, counted from `today`. */
const dueAfter = (today: LocalDate, step: number): LocalDate => addDays(today, REVIEW_INTERVALS[step]);

/**
 * A wrong answer: add the spot + hand as a new card (step 0, due tomorrow). If it's already in the
 * deck, no duplicate is made — the existing card goes back to step 0 (due tomorrow) with one more lapse.
 */
export function addMistake(deck: ReviewDeck, spotId: string, hand: HandClass, today: LocalDate, now: number): ReviewDeck {
  const id = reviewCardId(spotId, hand);
  const existing = deck.cards[id];
  const card: ReviewCard = existing
    ? { ...existing, step: 0, due: dueAfter(today, 0), lapses: existing.lapses + 1 }
    : { id, spotId, hand, step: 0, due: dueAfter(today, 0), addedAt: now, lapses: 0, reviews: 0 };
  return { ...deck, cards: { ...deck.cards, [id]: card } };
}

/**
 * The answer to a review card. Passed → the next interval (1 → 3 → 7 → 14 → 30 days); passing the
 * last (30-day) step retires the card. Failed → step 0, due tomorrow, one more lapse.
 * Unknown card → the same deck object.
 */
export function applyReview(deck: ReviewDeck, cardId: string, passed: boolean, today: LocalDate, now: number): ReviewDeck {
  const card = deck.cards[cardId];
  if (!card) return deck;
  // A card that isn't due (e.g. already passed today in Review, then dealt again by the Daily
  // Drill) doesn't move up twice: a pass is only noted. A miss still sends it back to day 1.
  if (passed && card.due > today) return { ...deck, cards: { ...deck.cards, [cardId]: { ...card, reviews: card.reviews + 1, lastReviewedAt: now } } };
  if (passed && card.step >= LAST_STEP) {
    const { [cardId]: _retired, ...cards } = deck.cards;
    return { cards, retired: deck.retired + 1 };
  }
  const reviewed = { ...card, reviews: card.reviews + 1, lastReviewedAt: now };
  const next: ReviewCard = passed
    ? { ...reviewed, step: card.step + 1, due: dueAfter(today, card.step + 1) }
    : { ...reviewed, step: 0, due: dueAfter(today, 0), lapses: card.lapses + 1 };
  return { ...deck, cards: { ...deck.cards, [cardId]: next } };
}

/** Cards due on or before `today`, most overdue first. */
export function dueCards(deck: ReviewDeck, today: LocalDate): ReviewCard[] {
  return Object.values(deck.cards)
    .filter((c) => c.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.addedAt - b.addedAt);
}

/** A due card dealt as a hand (preflop: fresh random suits; postflop: the same cards and board). Undefined if its spot no longer exists. */
export function reviewItem(card: ReviewCard, random: RandomFn = Math.random): DeckItem | undefined {
  if (!getSpot(card.spotId)) {
    const hand = postflopHand(card.spotId);
    return hand && { ...hand, origin: 'review', reviewCardId: card.id };
  }
  return { spotId: card.spotId, hand: card.hand, cards: dealCardsForHand(card.hand, random), origin: 'review', reviewCardId: card.id };
}

/** Due cards whose spot still exists, most overdue first, at most `limit`, dealt as hands. */
export function dueReviewItems(deck: ReviewDeck, today: LocalDate, random: RandomFn = Math.random, limit = Infinity): DeckItem[] {
  const items: DeckItem[] = [];
  for (const card of dueCards(deck, today)) {
    if (items.length >= limit) break;
    const item = reviewItem(card, random);
    if (item) items.push(item);
  }
  return items;
}

/** A review session over today's due cards (at most `limit`), or undefined when nothing is due. */
export function buildReviewRun(deck: ReviewDeck, today: LocalDate, random: RandomFn = Math.random, now: number = Date.now(), limit = 30): DeckRun | undefined {
  const items = dueReviewItems(deck, today, random, limit);
  if (!items.length) return undefined;
  return { id: `review-${today}-${now}`, kind: 'review', date: today, items, answers: [], position: 0, finished: false, startedAt: now, updatedAt: now };
}

export interface DeckStats {
  /** Cards due today (including overdue ones). */
  due: number;
  /** Cards in the deck (due or waiting). */
  total: number;
  /** Cards that passed their 30-day review and left the deck. */
  retired: number;
  /** The earliest due date after today ("next review in 3 days"); undefined when nothing is waiting. */
  nextDue?: LocalDate;
}

export function deckStats(deck: ReviewDeck, today: LocalDate): DeckStats {
  const cards = Object.values(deck.cards);
  let due = 0;
  let nextDue: LocalDate | undefined;
  for (const c of cards) {
    if (c.due <= today) due++;
    else if (!nextDue || c.due < nextDue) nextDue = c.due;
  }
  return { due, total: cards.length, retired: deck.retired, ...(nextDue ? { nextDue } : {}) };
}

/** Cards coming due on each of the next `days` days (index 0 = today, overdue included). */
export function dueForecast(deck: ReviewDeck, today: LocalDate, days = 7): { date: LocalDate; count: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ date: addDays(today, i), count: 0 }));
  for (const c of Object.values(deck.cards)) {
    const i = c.due <= today ? 0 : out.findIndex((d) => d.date === c.due);
    if (i >= 0) out[i].count++;
  }
  return out;
}
