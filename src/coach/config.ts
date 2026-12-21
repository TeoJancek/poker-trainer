/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  LEAK FINDER KNOBS — thresholds and weights. Tweak freely; tests in      │
 * │  leaks.test.ts describe what each one does.                              │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

/** Weight of one checkup answer (blind, no feedback → the most honest signal). */
export const CHECKUP_WEIGHT = 1;
/**
 * Weight of one training answer (trainer, lesson quizzes, daily drill). Only the FIRST answer to
 * each spot type in a session counts (before that session's feedback taught you the answer).
 * Review-deck answers never count (they are hands you were already shown).
 */
export const TRAINING_WEIGHT = 0.5;
/** Training answers older than this many days are ignored by the leak finder. */
export const TRAINING_WINDOW_DAYS = 30;
/** A new session starts after this many minutes without an answer. */
export const SESSION_GAP_MINUTES = 30;

/** A slice needs at least this many (weighted) hands before it can be called a leak or strength. */
export const MIN_GROUP_HANDS = 8;
/**
 * Leak rule: a slice is a leak when its accuracy is at least this many percentage points below your
 * overall accuracy. 15 pp is roughly two standard errors for an 8–10 hand sample around 70–80%
 * accuracy, so random noise rarely trips it, while a real leak (e.g. 50% vs 80%) always does.
 */
export const LEAK_GAP_PP = 15;
/** Strength rule: at least this accurate (and at least as good as overall). */
export const STRENGTH_MIN_ACCURACY = 85;
/** At most this many leaks / strengths in a report. */
export const MAX_LEAKS = 6;
export const MAX_STRENGTHS = 3;
