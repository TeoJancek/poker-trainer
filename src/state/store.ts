/**
 * Tiny global store backed by localStorage. React components subscribe via useAppData().
 */
import { useSyncExternalStore } from 'react';
import { getLesson } from '../learn/lessons';
import { recordQuiz } from '../learn/progress';
import { advanceRun, answerRun, createQuizRun, finishRun, runScore, type QuizAnswer } from '../learn/quiz';
import type { HistoryRecord } from '../poker/history';
import { bestStreak as computeBestStreak, currentStreak } from '../poker/stats';
import { MAX_HISTORY, defaultData, loadFromStorage, pruneTrainerSessions, saveToStorage } from './persistence';
import type { AppData, Settings, TrainerSnapshot } from './types';

const storage = typeof window !== 'undefined' ? window.localStorage : undefined;

let state: AppData = loadFromStorage(storage);
const listeners = new Set<() => void>();

function setState(next: AppData) {
  state = next;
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

/** History, rating and streak after one more answer (pure). */
function withAnswer(data: AppData, record: HistoryRecord): AppData {
  const history = [...data.history, record].slice(-MAX_HISTORY);
  return {
    ...data,
    history,
    rating: Math.round((data.rating + record.ratingDelta) * 10) / 10,
    bestStreak: Math.max(data.bestStreak, currentStreak(history)),
  };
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
