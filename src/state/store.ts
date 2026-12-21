/**
 * Tiny global store backed by localStorage. React components subscribe via useAppData().
 */
import { useSyncExternalStore } from 'react';
import { evaluateBadges } from '../coach/badges';
import { answerCheckupRun, createCheckupRun, currentCheckupItem, isCheckupComplete } from '../coach/checkup';
import { buildDailyRun, dailySummary, isDailyStale } from '../coach/daily';
import { toLocalDate } from '../coach/dates';
import { advanceDeckRun, answerDeckRun, deckScore, finishDeckRun, isDeckAnswered } from '../coach/deckRun';
import { analyzeLeaks } from '../coach/leaks';
import { addMistake, applyReview, buildReviewRun, passesReview, reviewCardId } from '../coach/review';
import { MAX_REPORTS, type CheckupKind, type CheckupScope, type DeckRun, type LocalDate } from '../coach/types';
import { getLesson } from '../learn/lessons';
import { recordQuiz } from '../learn/progress';
import { advanceRun, answerRun, createQuizRun, finishRun, runScore, type QuizAnswer } from '../learn/quiz';
import { closeness } from '../poker/dealer';
import { grade, type Result } from '../poker/grading';
import type { HistoryRecord, HistorySource } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { getSpot, type ActionKind } from '../poker/spots';
import { bestStreak as computeBestStreak, currentStreak } from '../poker/stats';
import { MAX_HISTORY, defaultData, loadFromStorage, pruneTrainerSessions, saveToStorage } from './persistence';
import type { AppData, Settings, TrainerSnapshot } from './types';

const storage = typeof window !== 'undefined' ? window.localStorage : undefined;

// Badges you already qualify for (e.g. after migrating older data) are awarded on load.
let state: AppData = withBadges(loadFromStorage(storage));
const listeners = new Set<() => void>();

/** Badges are re-checked on every change (cheap) and never removed. */
function withBadges(data: AppData, now = Date.now()): AppData {
  const badges = evaluateBadges(
    { totalHands: data.history.length, reports: data.reports, lessons: data.lessons, dailyDays: data.daily.days, today: toLocalDate(now) },
    data.badges,
    now,
  );
  return badges === data.badges ? data : { ...data, badges };
}

function setState(next: AppData) {
  state = withBadges(next);
  saveToStorage(storage, state);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAppData(): AppData {
  return state;
}

export function useAppData(): AppData {
  return useSyncExternalStore(subscribe, getAppData, getAppData);
}

export function useSettings(): Settings {
  return useAppData().settings;
}

export function updateSettings(patch: Partial<Settings>): void {
  setState({ ...state, settings: { ...state.settings, ...patch } });
}

/**
 * History, rating, streak and review deck after one more answer (pure).
 * Review answers move their card along the schedule; any other mistake adds (or resets) a card.
 */
function withAnswer(data: AppData, record: HistoryRecord): AppData {
  const history = [...data.history, record].slice(-MAX_HISTORY);
  const today = toLocalDate(record.ts);
  const review =
    record.source === 'review'
      ? applyReview(data.review, reviewCardId(record.spotId, record.hand), passesReview(record.result), today, record.ts)
      : record.result === 'mistake'
        ? addMistake(data.review, record.spotId, record.hand, today, record.ts)
        : data.review;
  return {
    ...data,
    history,
    review,
    rating: Math.round((data.rating + record.ratingDelta) * 10) / 10,
    bestStreak: Math.max(data.bestStreak, currentStreak(history)),
  };
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Grade an answer and build its history record (rating change from the current rating). */
export function gradeAnswer(
  spotId: string,
  hand: string,
  action: ActionKind,
  extra: { source?: HistorySource; lessonId?: string; checkupId?: string } = {},
  now = Date.now(),
): { result: Result; ratingDelta: number; record: HistoryRecord } | null {
  const spot = getSpot(spotId);
  if (!spot || !spot.actions.some((a) => a.kind === action)) return null;
  const result = grade(spot, getFrequencies(spotId, hand), action);
  const delta = ratingDelta(state.rating, difficultyFor(closeness(spot, hand)), result);
  const record: HistoryRecord = {
    id: newId(),
    ts: now,
    spotId,
    spotType: spot.type,
    hero: spot.hero,
    villain: spot.villain,
    hand,
    action,
    result,
    ratingDelta: delta,
    ...extra,
  };
  return { result, ratingDelta: delta, record };
}

export function recordAnswer(record: HistoryRecord): void {
  setState(withAnswer(state, record));
}

// ───────────── Trainer sessions ─────────────

/**
 * Save the trainer session for a drill. Pass `record` when this change is an answer: the answer and
 * the session are saved together, so a reload can never count the same hand twice.
 */
export function saveTrainerSession(snapshot: TrainerSnapshot, record?: HistoryRecord): void {
  const base = record ? withAnswer(state, record) : state;
  setState({ ...base, trainer: pruneTrainerSessions({ ...base.trainer, [snapshot.key]: snapshot }) });
}

// ───────────── Lesson quizzes ─────────────

/** Start (or restart) a lesson's quiz from question 1. */
export function startQuiz(lessonId: string): void {
  const lesson = getLesson(lessonId);
  if (!lesson) return;
  setState({ ...state, quizzes: { ...state.quizzes, [lessonId]: createQuizRun(lesson) } });
}

/** Answer the current question; hand questions also go into history (with source "lesson"). */
export function answerQuiz(lessonId: string, answer: QuizAnswer, record?: HistoryRecord): void {
  const run = state.quizzes[lessonId];
  if (!run) return;
  const next = answerRun(run, answer);
  if (next === run) return; // already answered
  const base = record ? withAnswer(state, record) : state;
  setState({ ...base, quizzes: { ...base.quizzes, [lessonId]: next } });
}

export function advanceQuiz(lessonId: string): void {
  const run = state.quizzes[lessonId];
  if (run) setState({ ...state, quizzes: { ...state.quizzes, [lessonId]: advanceRun(run) } });
}

/** Finish the quiz and save its score (best score is kept). The finished run stays for the result screen. */
export function finishQuiz(lessonId: string): void {
  const run = state.quizzes[lessonId];
  if (!run || run.finished) return;
  const done = finishRun(run);
  if (!done.finished) return;
  setState({
    ...state,
    quizzes: { ...state.quizzes, [lessonId]: done },
    lessons: recordQuiz(state.lessons, lessonId, runScore(done)),
  });
}

// ───────────── Checkup ─────────────

export function startCheckup(kind: CheckupKind, scope: CheckupScope = 'core'): void {
  setState({ ...state, checkup: createCheckupRun(kind, scope, Math.random, Date.now(), newId()) });
}

/** Answer the hand on screen (no feedback). Saved immediately, so the checkup can be resumed. */
export function answerCheckup(action: ActionKind): void {
  const run = state.checkup;
  const item = run && currentCheckupItem(run);
  if (!run || !item) return;
  const now = Date.now();
  const graded = gradeAnswer(item.spotId, item.hand, action, { source: 'checkup', checkupId: run.id }, now);
  if (!graded) return;
  const next = answerCheckupRun(run, { action, result: graded.result, ratingDelta: graded.ratingDelta, ts: now }, now);
  setState({ ...withAnswer(state, graded.record), checkup: next });
}

/** All hands answered → generate and save the leak report; the run is cleared. Returns the report id. */
export function finishCheckup(): string | undefined {
  const run = state.checkup;
  if (!run || !isCheckupComplete(run)) return undefined;
  const report = analyzeLeaks({ run, history: state.history, now: Date.now(), previous: state.reports.slice(-1) });
  const { checkup: _done, ...rest } = state;
  setState({ ...rest, reports: [...state.reports, report].slice(-MAX_REPORTS) });
  return report.id;
}

/** Throw the checkup away (answers already in history stay there). */
export function abandonCheckup(): void {
  const { checkup: _dropped, ...rest } = state;
  setState(rest);
}

// ───────────── Review sessions & the Daily Drill ─────────────

const deckRunOf = (kind: DeckRun['kind']): DeckRun | undefined => (kind === 'daily' ? state.daily.run : state.reviewRun);

function withDeckRun(data: AppData, run: DeckRun): AppData {
  return run.kind === 'daily' ? { ...data, daily: { ...data.daily, run } } : { ...data, reviewRun: run };
}

/** Start a review session over today's due cards. Returns false when nothing is due. */
export function startReview(today: LocalDate = toLocalDate()): boolean {
  const run = buildReviewRun(state.review, today, Math.random, Date.now());
  if (!run) return false;
  setState({ ...state, reviewRun: { ...run, id: newId() } });
  return true;
}

export function clearReviewRun(): void {
  const { reviewRun: _dropped, ...rest } = state;
  setState(rest);
}

/**
 * Make sure there's a Daily Drill for `today`. A run from an earlier day is replaced. Call it when the
 * Daily screen opens (not on every render): a drill started before midnight can still be finished
 * while it stays on screen, and counts for the day it was built.
 */
export function ensureDailyRun(today: LocalDate = toLocalDate()): void {
  if (!isDailyStale(state.daily.run, today)) return;
  const latest = state.reports[state.reports.length - 1];
  const run = buildDailyRun({ deck: state.review, report: latest, history: state.history, today, random: Math.random, now: Date.now() });
  setState({ ...state, daily: { ...state.daily, run } });
}

/** Answer the hand on screen of a review session or the daily drill (feedback is shown after). */
export function answerDeck(kind: DeckRun['kind'], action: ActionKind): void {
  const run = deckRunOf(kind);
  if (!run || run.finished || isDeckAnswered(run)) return;
  const item = run.items[run.position];
  const now = Date.now();
  const source: HistorySource = item.origin === 'review' ? 'review' : 'daily';
  const graded = gradeAnswer(item.spotId, item.hand, action, { source }, now);
  if (!graded) return;
  const next = answerDeckRun(run, { action, result: graded.result, ratingDelta: graded.ratingDelta, ts: now }, now);
  setState(withDeckRun(withAnswer(state, graded.record), next));
}

export function advanceDeck(kind: DeckRun['kind']): void {
  const run = deckRunOf(kind);
  if (run) setState(withDeckRun(state, advanceDeckRun(run)));
}

/** Finish after the last answer. The daily drill is then recorded as completed for its day. */
export function finishDeck(kind: DeckRun['kind']): void {
  const run = deckRunOf(kind);
  if (!run || run.finished) return;
  const done = finishDeckRun(run);
  if (!done.finished) return;
  let next = withDeckRun(state, done);
  if (kind === 'daily') {
    const day = { score: deckScore(done), total: done.items.length, completedAt: Date.now(), summary: dailySummary(done, state.history) };
    next = { ...next, daily: { ...next.daily, days: { ...next.daily.days, [done.date]: day } } };
  }
  setState(next);
}

/** Clears history, rating, lesson progress, quizzes and sessions but keeps settings. */
export function resetProgress(): void {
  setState({ ...defaultData(), settings: state.settings });
}

export function replaceAll(data: AppData): void {
  setState({ ...data, bestStreak: Math.max(data.bestStreak, computeBestStreak(data.history)) });
}

// Keep tabs in sync if the app is open twice.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', () => {
    state = loadFromStorage(storage);
    listeners.forEach((l) => l());
  });
}
