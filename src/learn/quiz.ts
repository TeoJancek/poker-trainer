/**
 * Lesson quiz runs: build a run from a lesson's question list, answer, advance, finish.
 * A run is plain JSON so it can be saved (localStorage) and resumed exactly where it was left.
 * Pure functions — the store wires them to app state.
 */
import { dealCardsForHand, type Card, type HandClass, type RandomFn } from '../poker/cards';
import { deal } from '../poker/dealer';
import { spotsForDrill } from '../poker/drill';
import { grade, type Result } from '../poker/grading';
import { getFrequencies } from '../poker/ranges';
import { getSpot, type ActionKind } from '../poker/spots';
import type { PostflopChoice } from '../postflop/types';
import type { Lesson, QuizQuestion } from './lessons';
import { quizScore } from './progress';

/** A question as dealt for one run (hands and cards fixed, so a resumed quiz shows the same cards). */
export type QuizItem = { kind: 'hand'; spotId: string; hand: HandClass; cards: [Card, Card] } | { kind: 'choice' } | { kind: 'postflop'; scenarioId: string };

export interface QuizAnswer {
  result: Result;
  /** Hand questions: the action taken and its rating change. */
  action?: ActionKind;
  ratingDelta?: number;
  /** Multiple choice: the option picked. */
  choice?: number;
  /** Postflop questions: what you did. */
  postflopChoice?: PostflopChoice;
}

export interface QuizRun {
  lessonId: string;
  items: QuizItem[];
  /** One per answered question, in order. */
  answers: QuizAnswer[];
  /** The question on screen (0-based). When answers.length > position, its feedback is showing. */
  position: number;
  finished: boolean;
  startedAt: number;
  updatedAt: number;
}

/** Deal a fresh run: hand questions get cards, random questions get a hand from their drill. */
export function createQuizRun(lesson: Lesson, random: RandomFn = Math.random, now = Date.now()): QuizRun {
  const items = lesson.questions.map((q): QuizItem => {
    if (q.kind === 'choice') return { kind: 'choice' };
    if (q.kind === 'postflop') return { kind: 'postflop', scenarioId: q.scenarioId };
    if (q.kind === 'hand') return { kind: 'hand', spotId: q.spotId, hand: q.hand, cards: dealCardsForHand(q.hand, random) };
    const d = deal(spotsForDrill(q.drill), 'close', random, { pureOnly: q.drill.pureOnly });
    return { kind: 'hand', spotId: d.spot.id, hand: d.hand, cards: d.cards };
  });
  return { lessonId: lesson.id, items, answers: [], position: 0, finished: false, startedAt: now, updatedAt: now };
}

export const isAnswered = (run: QuizRun): boolean => run.answers.length > run.position;
export const isLastQuestion = (run: QuizRun): boolean => run.position >= run.items.length - 1;
export const runScore = (run: QuizRun): number => quizScore(run.answers.map((a) => a.result));
/** "Question 3/5" — 1-based number of the question on screen. */
export const questionNumber = (run: QuizRun): number => Math.min(run.position + 1, run.items.length);

/** Grade a hand question (same rules as the trainer). */
export function gradeHand(spotId: string, hand: HandClass, action: ActionKind): Result {
  const spot = getSpot(spotId);
  if (!spot) return 'mistake';
  return grade(spot, getFrequencies(spotId, hand), action);
}

export function gradeChoice(question: Extract<QuizQuestion, { kind: 'choice' }>, choice: number): Result {
  return choice === question.answer ? 'correct' : 'mistake';
}

/** Record the answer to the current question. Ignored if it's already answered (no double counting). */
export function answerRun(run: QuizRun, answer: QuizAnswer, now = Date.now()): QuizRun {
  if (run.finished || isAnswered(run)) return run;
  return { ...run, answers: [...run.answers, answer], updatedAt: now };
}

/** Move on to the next question (only once the current one is answered). */
export function advanceRun(run: QuizRun, now = Date.now()): QuizRun {
  if (run.finished || !isAnswered(run) || isLastQuestion(run)) return run;
  return { ...run, position: run.position + 1, updatedAt: now };
}

/** Mark the run finished (after the last answer). */
export function finishRun(run: QuizRun, now = Date.now()): QuizRun {
  if (run.finished || run.answers.length < run.items.length) return run;
  return { ...run, finished: true, updatedAt: now };
}

/** The most recently touched unfinished run, if any (for "Resume quiz" cards). */
export function latestUnfinished(runs: Record<string, QuizRun>): QuizRun | undefined {
  return Object.values(runs)
    .filter((r) => !r.finished)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}
