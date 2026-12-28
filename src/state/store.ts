/**
 * Tiny global store backed by IndexedDB (see database.ts). React components subscribe via useAppData().
 */
import { useSyncExternalStore } from 'react';
import { evaluateBadges } from '../coach/badges';
import { answerCheckupRun, createCheckupRun, currentCheckupItem, isCheckupCandidate, isCheckupComplete } from '../coach/checkup';
import { buildDailyRun, dailySummary, isDailyStale } from '../coach/daily';
import { toLocalDate } from '../coach/dates';
import { advanceDeckRun, answerDeckRun, deckScore, finishDeckRun, isDeckAnswered } from '../coach/deckRun';
import { analyzeLeaks, previousReport } from '../coach/leaks';
import { addMistake, applyReview, buildReviewRun, passesReview, reviewCardId } from '../coach/review';
import { MAX_REPORTS, type CheckupKind, type CheckupScope, type DeckRun, type LocalDate } from '../coach/types';
import { getLesson } from '../learn/lessons';
import { recordQuiz } from '../learn/progress';
import { advanceRun, answerRun, createQuizRun, finishRun, runScore, type QuizAnswer } from '../learn/quiz';
import { cryptoRandom } from '../engine/deck';
import { buyChips, canDeal, cashResult, dealHand, finishHand, newCash, newSng, sngResult } from '../play/session';
import { MAX_HANDS, MAX_SESSION_LOG, type Decision, type HandRecord, type PlayGame, type PlaySession } from '../play/types';
import { closeness } from '../poker/dealer';
import { grade, type Result } from '../poker/grading';
import { depthOf, type HistoryRecord, type HistorySource } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { getSpot, type ActionKind } from '../poker/spots';
import { bestStreak as computeBestStreak, currentStreak } from '../poker/stats';
import { openDatabase, type Database } from './database';
import { applyChanges, changesBetween } from './changes';
import { clearJournal, replayJournal, writeJournal } from './journal';
import {
  DATABASE_MARKER,
  LEGACY_STORAGE_KEYS,
  MAX_HISTORY,
  STORAGE_KEY,
  defaultData,
  loadFromStorage,
  pruneTrainerSessions,
  readSavedText,
  saveToStorage,
  type StorageProblem,
  type StorageRead,
} from './persistence';
import { scenarioHand } from '../postflop/scenario';
import type { PostflopChoice, PostflopRecord, PostflopSnapshot, ScenarioAnalysis } from '../postflop/types';
import { MAX_POSTFLOP_RECORDS, prunePostflopSessions } from './postflopData';
import { DATA_VERSION, type AppData, type Settings, type TrainerSnapshot } from './types';

function openStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined; // the browser blocks site data
  }
}

const storage = openStorage();

/** Defaults until initStore() has read the saved progress (main.tsx waits for it before rendering). */
let state: AppData = defaultData();
let problem: StorageProblem | null = null;
/** Where progress is saved. localStorage is only used when the browser has no IndexedDB. */
let backend: { kind: 'none' } | { kind: 'local' } | { kind: 'database'; db: Database } = { kind: 'none' };
/** The saved text and revision as this tab last read or wrote them. */
let lastRaw: string | null = null;
let lastRev: number | null = null;
/** The progress in the last save, to tell what changed since. null: the save is about to be replaced (import, reset). */
let saved: AppData | null = null;
/** There are changes that aren't in the save yet. */
let unsaved = false;
let saving: Promise<void> | null = null;
/** After a failed save: try again after this long, a bit later every time. */
const RETRY_MS = { first: 2000, max: 60_000 };
let retryDelay = RETRY_MS.first;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const tabId = newId();
const channel = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel('streetwise') : undefined;
const listeners = new Set<() => void>();

/** Badges are re-checked on every change (cheap) and never removed. */
function withBadges(data: AppData, now = Date.now()): AppData {
  const badges = evaluateBadges(
    { totalHands: data.history.length + data.postflop.records.length, reports: data.reports, lessons: data.lessons, dailyDays: data.daily.days, today: toLocalDate(now) },
    data.badges,
    now,
  );
  return badges === data.badges ? data : { ...data, badges };
}

/** Saved progress this version can't read is never overwritten: changes then only last until the app is closed. */
const isSavingPaused = () => problem === 'newer' || problem === 'unreadable' || problem === 'unavailable';

const notify = () => listeners.forEach((l) => l());

function setState(next: AppData) {
  state = withBadges(next);
  save();
  notify();
}

function save() {
  if (isSavingPaused()) return;
  clearTimeout(retryTimer);
  if (backend.kind === 'local') {
    ({ problem, raw: lastRaw } = saveToStorage(storage, state, lastRaw));
    unsaved = problem === 'save-failed';
    if (unsaved) retryLater();
  } else if (backend.kind === 'database') {
    unsaved = true;
    if (saved) writeJournal(storage, tabId, lastRev, saved, state);
    saving ??= writeToDatabase(backend.db).finally(() => (saving = null));
  }
}

function retrySave() {
  if (!unsaved || saving) return;
  const before = problem;
  save();
  if (problem !== before) notify();
}

function retryLater() {
  retryTimer = setTimeout(retrySave, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_MS.max);
}

/** Writes the latest state; changes made while a write is running are written together afterwards. */
async function writeToDatabase(db: Database): Promise<void> {
  while (unsaved && !isSavingPaused()) {
    const before = problem;
    const writing = state;
    const replacing = saved === null;
    try {
      const written = await db.write(JSON.stringify(writing), DATA_VERSION, lastRev, replacing);
      if (written.conflict) {
        mergeWithOtherTab(written.conflict);
      } else {
        problem = null;
        retryDelay = RETRY_MS.first;
        lastRev = written.rev;
        // An import or reset during this write still has to replace it.
        if (saved || replacing) saved = writing;
        if (state === writing) {
          unsaved = false;
          clearJournal(storage, tabId);
        } else if (saved) {
          writeJournal(storage, tabId, lastRev, saved, state);
        }
        markDatabaseUsed();
        channel?.postMessage('saved');
      }
    } catch {
      problem = 'save-failed'; // what was saved before is still there
      retryLater();
      if (problem !== before) notify();
      return;
    }
    if (problem !== before) notify();
  }
}

/** Another tab saved first: put our changes on top of its progress instead of overwriting it. */
function mergeWithOtherTab(theirs: { text: string; rev: number }) {
  const read = readSavedText(theirs.text);
  if (read.problem) {
    problem = read.problem;
    lastRaw = theirs.text;
    return;
  }
  lastRev = theirs.rev;
  if (!saved) return; // replaced meanwhile (import, reset): nothing to keep
  state = withBadges(applyChanges(read.data, changesBetween(saved, state)));
  saved = read.data;
  writeJournal(storage, tabId, lastRev, saved, state);
  notify();
}

function markDatabaseUsed() {
  try {
    if (storage?.getItem(DATABASE_MARKER) === null) storage.setItem(DATABASE_MARKER, '1');
  } catch {
    // Full or blocked: only the "IndexedDB failed" check gets weaker.
  }
}

function databaseWasUsed(): boolean {
  try {
    return storage?.getItem(DATABASE_MARKER) != null;
  } catch {
    return false;
  }
}

function applyRead(read: StorageRead) {
  problem = read.problem;
  lastRaw = read.raw;
  if (problem) return;
  saved = read.data;
  // Badges you already qualify for (e.g. after migrating older data) are awarded on load.
  state = withBadges(read.data);
}

/** Load the saved progress, moving it from localStorage (version 4 and older) the first time. */
export async function initStore(): Promise<void> {
  try {
    const db = await openDatabase();
    const found = await db.read();
    backend = { kind: 'database', db };
    lastRev = found?.rev ?? null;
    applyRead(found ? readSavedText(found.text) : loadFromStorage(storage)); // an old copy stays where it is, as a backup
    const restored = !problem && saved ? replayJournal(storage, saved, lastRev) : null;
    if (restored) state = withBadges(restored);
    if (restored || (!found && lastRaw !== null)) save();
    lastRaw = problem ? lastRaw : null;
  } catch {
    if (databaseWasUsed()) {
      problem = 'unavailable';
    } else {
      backend = { kind: 'local' };
      applyRead(loadFromStorage(storage));
    }
  }
  notify();
}

/** Resolves once every change so far is saved (or has failed: see getStorageProblem). */
export async function savesSettled(): Promise<void> {
  while (saving) await saving;
}

/** Import and reset are off while there is saved progress they would wipe without us having seen it. */
export const canReplaceProgress = () => problem !== 'newer' && problem !== 'unavailable';

/** Replace everything because the user asked to (import, reset). This may replace damaged progress, but never newer progress. */
function replaceState(next: AppData) {
  if (!canReplaceProgress()) return;
  problem = null;
  saved = null;
  clearJournal(storage);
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
    stack: spot.stack,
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

/** Forget a saved session. Its answers stay in your history. */
export function endTrainerSession(key: string): void {
  const { [key]: ended, ...trainer } = state.trainer;
  if (ended) setState({ ...state, trainer });
}

export function endPostflopSession(key: string): void {
  const { [key]: ended, ...sessions } = state.postflop.sessions;
  if (ended) setState({ ...state, postflop: { ...state.postflop, sessions } });
}

// ───────────── Postflop ─────────────

/** Rough preflop equivalent of a postflop choice (deck answers need an ActionKind). */
export const coarseAction = (choice: PostflopChoice): ActionKind =>
  choice === 'fold' || choice === 'check' || choice === 'call' || choice === 'allin' ? choice : 'raise';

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

// ───────────── Play mode ─────────────

const withSession = (data: AppData, session: PlaySession): AppData => ({ ...data, play: { ...data.play, [session.game]: session } });

/** Sit down at a new table. A cash session in progress is booked first; an unfinished Sit & Go is dropped. */
export function startPlay(game: PlayGame): void {
  leavePlay(game);
  const now = Date.now();
  setState(withSession(state, game === 'cash' ? newCash(newId(), now, cryptoRandom) : newSng(newId(), now, cryptoRandom)));
}

/** Deal the next hand. Does nothing while one is in progress or when hero has no chips. */
export function dealPlayHand(game: PlayGame): void {
  const session = state.play[game];
  if (session && canDeal(session)) setState(withSession(state, dealHand(session, newId(), Date.now())));
}

/** Save how far the hand in progress is. Only needed when hero is asked something: the bots play the same again. */
export function savePlayHand(hand: HandRecord): void {
  const session = state.play[hand.game];
  if (session?.hand?.id === hand.id) setState(withSession(state, { ...session, hand, updatedAt: Date.now() }));
}

/** One graded decision counts like other training, unless it was an obvious hand played well. */
/** `id` is the same in every tab that finishes this hand, so an answer is never counted twice. */
function withPlayDecision(data: AppData, id: string, { grade: g }: Decision, now: number): AppData {
  const t = g.training;
  if (t?.kind === 'preflop') {
    const spot = getSpot(t.spotId);
    const graded = gradeAnswer(t.spotId, t.hand, t.action, { source: 'play' }, now);
    if (!spot || !graded || (graded.result !== 'mistake' && !isCheckupCandidate(spot, t.hand))) return data;
    return withAnswer(data, { ...graded.record, id });
  }
  if (t?.kind === 'postflop') {
    const { kind: _kind, ...answer } = t;
    return withPostflopAnswer(data, { id, ts: now, source: 'play', ...answer, equity: Math.round(t.equity * 100) / 100 });
  }
  return data;
}

/**
 * Book a hand that is over: chips move, the hand goes into the review and its decisions into the coach,
 * all in one save. `hand` holds every action and grade. Returns false when it isn't the hand in progress or isn't over.
 */
export function finishPlayHand(hand: HandRecord): boolean {
  const session = state.play[hand.game];
  if (session?.hand?.id !== hand.id) return false;
  const now = Date.now();
  const done = finishHand({ ...session, hand }, now, cryptoRandom);
  if (!done) return false;
  let next = withSession(state, done.session);
  for (const decision of done.hand.decisions) next = withPlayDecision(next, `${hand.id}:${decision.index}`, decision, now);
  const result = done.session.game === 'sng' ? sngResult(done.session, now) : null;
  setState({
    ...next,
    play: {
      ...next.play,
      hands: [...next.play.hands, done.hand].slice(-MAX_HANDS),
      sngLog: result ? [...next.play.sngLog, result].slice(-MAX_SESSION_LOG) : next.play.sngLog,
    },
  });
  return true;
}

/** Cash: back to 100bb between hands. */
export function buyPlayChips(): void {
  const { cash } = state.play;
  if (cash) setState(withSession(state, buyChips(cash, Date.now())));
}

/** Leave the table. A cash session with hands goes into the results; its hands stay in the review. */
export function leavePlay(game: PlayGame): void {
  const session = state.play[game];
  if (!session) return;
  const { [game]: _left, ...play } = state.play;
  const result = session.game === 'cash' && session.hands > 0 ? cashResult(session, Date.now()) : null;
  setState({ ...state, play: { ...play, cashLog: result ? [...play.cashLog, result].slice(-MAX_SESSION_LOG) : play.cashLog } });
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

export function startCheckup(kind: CheckupKind, scope: CheckupScope = 'core', stack: Depth = DEFAULT_DEPTH): void {
  setState({ ...state, checkup: createCheckupRun(kind, scope, Math.random, Date.now(), newId(), stack) });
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
  const previous = previousReport(state.reports, depthOf(run));
  const report = analyzeLeaks({ run, history: state.history, now: Date.now(), previous: previous ? [previous] : [] });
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
  const run = buildDailyRun({ deck: state.review, reports: state.reports, history: state.history, postflop: state.postflop.records, today, random: Math.random, now: Date.now() });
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

/** Answer a postflop item of a review session or the daily drill. Your rating doesn't change. */
export function answerPostflopDeck(kind: DeckRun['kind'], analysis: ScenarioAnalysis, choice: PostflopChoice): void {
  const run = deckRunOf(kind);
  if (!run || run.finished || isDeckAnswered(run)) return;
  const item = run.items[run.position];
  const now = Date.now();
  const record = item.spotId === analysis.scenarioId && postflopRecord(analysis, choice, { source: item.origin === 'review' ? 'review' : 'daily' }, now);
  if (!record) return;
  const next = answerDeckRun(run, { action: coarseAction(choice), choice, result: record.result, ratingDelta: 0, ts: now }, now);
  setState(withDeckRun(withPostflopAnswer(state, record), next));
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
    if (backend.kind !== 'local') return;
    if (e.key !== null && ![STORAGE_KEY, ...LEGACY_STORAGE_KEYS].includes(e.key)) return;
    // If the other tab saved something we can't read, keep showing what we have.
    applyRead(loadFromStorage(storage));
    notify();
  });
}
channel?.addEventListener('message', () => {
  // With changes of our own, saving them picks up the other tab's.
  if (backend.kind !== 'database' || unsaved) return;
  void backend.db.read().then((found) => {
    if (!found || unsaved || found.rev <= (lastRev ?? 0)) return;
    lastRev = found.rev;
    applyRead(readSavedText(found.text));
    lastRaw = problem ? lastRaw : null;
    notify();
  }, () => {});
});
// Coming back to the app is a good moment to try a failed save again.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', retrySave);
