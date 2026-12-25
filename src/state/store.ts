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
import { classify } from '../poker/cards';
import { closeness } from '../poker/dealer';
import { grade, type Result } from '../poker/grading';
import type { HistoryRecord, HistorySource } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { getSpot, type ActionKind } from '../poker/spots';
import { bestStreak as computeBestStreak, currentStreak } from '../poker/stats';
import {
  LEGACY_STORAGE_KEYS,
  MAX_HISTORY,
  STORAGE_KEY,
  defaultData,
  loadFromStorage,
  pruneTrainerSessions,
  saveToStorage,
  type StorageProblem,
} from './persistence';
import { idToCard, parseScenario } from '../postflop/scenario';
import type { PostflopChoice, PostflopRecord, PostflopSnapshot, ScenarioAnalysis } from '../postflop/types';
import { MAX_POSTFLOP_RECORDS, prunePostflopSessions } from './postflopData';
import type { AppData, Settings, TrainerSnapshot } from './types';

function openStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined; // the browser blocks site data
  }
}

const storage = openStorage();
const loaded = loadFromStorage(storage);

// Badges you already qualify for (e.g. after migrating older data) are awarded on load.
let state: AppData = withBadges(loaded.data);
let problem: StorageProblem | null = loaded.problem;
/** The stored text as this tab last read or wrote it (see saveToStorage). */
let lastRaw: string | null = loaded.raw;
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

/** Saved progress this version can't read is never overwritten: changes then only last until the app is closed. */
const isSavingPaused = () => problem === 'newer' || problem === 'unreadable';

function setState(next: AppData) {
  state = withBadges(next);
  if (!isSavingPaused()) ({ problem, raw: lastRaw } = saveToStorage(storage, state, lastRaw));
  listeners.forEach((l) => l());
}

/** Replace everything because the user asked to (import, reset). This may replace damaged progress, but never newer progress. */
function replaceState(next: AppData) {
  if (problem === 'newer') return;
  problem = null;
  setState(next);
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

/** Why progress isn't being saved right now, or null when all is well. */
export function getStorageProblem(): StorageProblem | null {
  return problem;
}

export function useStorageProblem(): StorageProblem | null {
  return useSyncExternalStore(subscribe, getStorageProblem, getStorageProblem);
}

/** The saved progress that this version can't read, exactly as stored; null when there is none. */
export function getUnreadableSave(): string | null {
  return isSavingPaused() ? lastRaw : null;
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

// ───────────── Postflop ─────────────

/** Rough preflop equivalent of a postflop choice (deck answers need an ActionKind). */
export const coarseAction = (choice: PostflopChoice): ActionKind =>
  choice === 'fold' || choice === 'check' || choice === 'call' || choice === 'allin' ? choice : 'raise';

/** The hand class of a scenario's hole cards ("AKs"), used as the review card's hand. */
export function scenarioHand(scenarioId: string): string {
  const s = parseScenario(scenarioId);
  if (!s) throw new Error(`Invalid scenario: ${scenarioId}`);
  return classify(idToCard(s.hole[0]), idToCard(s.hole[1]));
}

/** Build the record of a postflop answer from the coach's analysis. */
export function postflopRecord(
  analysis: ScenarioAnalysis,
  choice: PostflopChoice,
  extra: { source?: PostflopRecord['source']; lessonId?: string } = {},
  now = Date.now(),
): PostflopRecord | null {
  const option = analysis.options.find((o) => o.choice === choice);
  if (!option) return null;
  return {
    id: newId(),
    ts: now,
    scenarioId: analysis.scenarioId,
    group: analysis.hand.group,
    choice,
    best: analysis.best,
    result: option.result,
    equity: Math.round(analysis.equity * 100) / 100,
    ...extra,
  };
}

/** Postflop answers have their own history: preflop history, rating and streak don't change. */
function withPostflopAnswer(data: AppData, record: PostflopRecord): AppData {
  const hand = scenarioHand(record.scenarioId);
  const today = toLocalDate(record.ts);
  const review =
    record.source === 'review'
      ? applyReview(data.review, reviewCardId(record.scenarioId, hand), passesReview(record.result), today, record.ts)
      : record.result === 'mistake'
        ? addMistake(data.review, record.scenarioId, hand, today, record.ts)
        : data.review;
  return { ...data, review, postflop: { ...data.postflop, records: [...data.postflop.records, record].slice(-MAX_POSTFLOP_RECORDS) } };
}

/** Save the postflop session; pass `record` when this change is an answer (saved together). */
export function savePostflopSession(snapshot: PostflopSnapshot, record?: PostflopRecord): void {
  const base = record ? withPostflopAnswer(state, record) : state;
  const sessions = prunePostflopSessions(Object.values({ ...base.postflop.sessions, [snapshot.key]: snapshot }));
  setState({ ...base, postflop: { ...base.postflop, sessions } });
}

/** Answer a postflop question in a lesson quiz. */
export function answerPostflopQuiz(lessonId: string, analysis: ScenarioAnalysis, choice: PostflopChoice): void {
  const run = state.quizzes[lessonId];
  const record = postflopRecord(analysis, choice, { source: 'lesson', lessonId });
  if (!run || !record) return;
  const next = answerRun(run, { result: record.result, postflopChoice: choice });
  if (next === run) return; // already answered
  setState({ ...withPostflopAnswer(state, record), quizzes: { ...state.quizzes, [lessonId]: next } });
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

/** Clears history, rating, lesson progress, quizzes and sessions but keeps settings. Does nothing while newer progress is stored. */
export function resetProgress(): void {
  replaceState({ ...defaultData(), settings: state.settings });
}

/** Replaces everything (import). Does nothing while newer progress is stored. */
export function replaceAll(data: AppData): void {
  replaceState({ ...data, bestStreak: Math.max(data.bestStreak, computeBestStreak(data.history)) });
}

// Keep tabs in sync if the app is open twice.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== null && ![STORAGE_KEY, ...LEGACY_STORAGE_KEYS].includes(e.key)) return;
    const next = loadFromStorage(storage);
    problem = next.problem;
    lastRaw = next.raw;
    // If the other tab saved something we can't read, keep showing what we have.
    if (!problem) state = withBadges(next.data);
    listeners.forEach((l) => l());
  });
}
