/**
 * Tiny global store backed by localStorage. React components subscribe via useAppData().
 */
import { useSyncExternalStore } from 'react';
import { recordQuiz } from '../learn/progress';
import type { HistoryRecord } from '../poker/history';
import { bestStreak as computeBestStreak, currentStreak } from '../poker/stats';
import { MAX_HISTORY, defaultData, loadFromStorage, saveToStorage } from './persistence';
import type { AppData, Settings } from './types';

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

export function recordAnswer(record: HistoryRecord): void {
  const history = [...state.history, record].slice(-MAX_HISTORY);
  setState({
    ...state,
    history,
    rating: Math.round((state.rating + record.ratingDelta) * 10) / 10,
    bestStreak: Math.max(state.bestStreak, currentStreak(history)),
  });
}

/** Save a finished lesson quiz (best score is kept). */
export function recordLessonQuiz(lessonId: string, score: number): void {
  setState({ ...state, lessons: recordQuiz(state.lessons, lessonId, score) });
}

/** Clears history, rating and lesson progress but keeps settings. */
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
