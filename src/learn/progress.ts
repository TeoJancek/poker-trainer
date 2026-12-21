/** Lesson quiz scoring, unlocking and completion. Pure functions. */
import { RESULT_SCORE, type Result } from '../poker/grading';

export const QUIZ_LENGTH = 5;
/** A lesson counts as completed with at least this score (mixed answers count ½). */
export const PASS_SCORE = 3;

export interface LessonProgress {
  /** Best quiz score, 0..QUIZ_LENGTH (half points possible). */
  bestScore: number;
  attempts: number;
  /** Unix ms of the last attempt. */
  lastPlayed: number;
}

export type LessonProgressMap = Record<string, LessonProgress>;

export function quizScore(results: readonly Result[]): number {
  return results.reduce((sum, r) => sum + RESULT_SCORE[r], 0);
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export function isPassed(score: number): boolean {
  return score >= PASS_SCORE;
}

export function isCompleted(progress: LessonProgress | undefined): boolean {
  return progress !== undefined && isPassed(progress.bestScore);
}

/** Record a finished quiz; keeps the best score. Returns a new map. */
export function recordQuiz(map: LessonProgressMap, lessonId: string, score: number, now = Date.now()): LessonProgressMap {
  const prev = map[lessonId];
  return {
    ...map,
    [lessonId]: {
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      attempts: (prev?.attempts ?? 0) + 1,
      lastPlayed: now,
    },
  };
}

/** Lessons unlock in order: the first is always open, each next one once the previous is completed. */
export function isUnlocked(lessonIds: readonly string[], index: number, map: LessonProgressMap, unlockAll: boolean): boolean {
  if (unlockAll || index <= 0) return true;
  return isCompleted(map[lessonIds[index - 1]]);
}

export function completionPercent(lessonIds: readonly string[], map: LessonProgressMap): number {
  if (lessonIds.length === 0) return 0;
  return Math.round((lessonIds.filter((id) => isCompleted(map[id])).length / lessonIds.length) * 100);
}

/** Index of the lesson to continue with: the first one not completed (or the last). */
export function continueIndex(lessonIds: readonly string[], map: LessonProgressMap): number {
  const i = lessonIds.findIndex((id) => !isCompleted(map[id]));
  return i === -1 ? lessonIds.length - 1 : i;
}
