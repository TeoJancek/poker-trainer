/**
 * A sequence of hands with feedback after each one (review sessions and the daily drill).
 * OWNER: Agent B. Same shape and rules as lesson quiz runs (learn/quiz.ts).
 */
import { RESULT_SCORE } from '../poker/grading';
import type { DeckAnswer, DeckItem, DeckRun } from './types';

export const isDeckAnswered = (run: DeckRun): boolean => run.answers.length > run.position;
export const isLastDeckItem = (run: DeckRun): boolean => run.position >= run.items.length - 1;
export const deckScore = (run: DeckRun): number => run.answers.reduce((s, a) => s + RESULT_SCORE[a.result], 0);

/** Record the answer for the hand on screen (ignored if already answered / finished). */
export function answerDeckRun(run: DeckRun, answer: DeckAnswer, now: number = Date.now()): DeckRun {
  if (run.finished || isDeckAnswered(run)) return run;
  return { ...run, answers: [...run.answers, answer], updatedAt: now };
}

export function advanceDeckRun(run: DeckRun, now: number = Date.now()): DeckRun {
  if (run.finished || !isDeckAnswered(run) || isLastDeckItem(run)) return run;
  return { ...run, position: run.position + 1, updatedAt: now };
}

export function finishDeckRun(run: DeckRun, now: number = Date.now()): DeckRun {
  if (run.finished || run.answers.length < run.items.length) return run;
  return { ...run, finished: true, updatedAt: now };
}

/** The hand on screen (undefined for an empty run). */
export const currentDeckItem = (run: DeckRun): DeckItem | undefined => run.items[run.position];

/** Hands answered so far (for "hand 4 of 10" and progress bars). */
export const deckAnswered = (run: DeckRun): number => run.answers.length;
