import { describe, expect, it } from 'vitest';
import { getLesson } from '../learn/lessons';
import { advanceRun, answerRun, createQuizRun } from '../learn/quiz';
import { seededRandom } from '../poker/testUtils';
import {
  DEFAULT_SETTINGS,
  LEGACY_STORAGE_KEYS,
  MAX_TRAINER_SESSIONS,
  STORAGE_KEY,
  defaultData,
  exportPayload,
  loadFromStorage,
  parseAppData,
  parseTrainerSnapshot,
} from './persistence';
import type { AppData, TrainerSnapshot } from './types';

const snapshot = (key: string, updatedAt: number, extra: Partial<TrainerSnapshot> = {}): TrainerSnapshot => ({
  key,
  spotId: 'vsOpen:BTN:CO',
  hand: 'A5s',
  cards: [
    { rank: 'A', suit: 'h' },
    { rank: '5', suit: 'h' },
  ],
  hands: 12,
  score: 9.5,
  dealCount: 12,
  updatedAt,
  ...extra,
});

const sample = (): AppData => ({
  ...defaultData(),
  rating: 1042.5,
  bestStreak: 7,
  lessons: { rfi: { bestScore: 4.5, attempts: 2, lastPlayed: 5 } },
  quizzes: { rfi: advanceRun(answerRun(createQuizRun(getLesson('rfi')!, seededRandom(1), 3), { result: 'correct', action: 'fold', ratingDelta: 2 }), 4) },
  trainer: { mixed: snapshot('mixed', 9, { answer: { action: 'raise', ratingDelta: 3.1 } }) },
  history: [
    {
      id: 'a',
      ts: 1,
      spotId: 'RFI:UTG',
      spotType: 'RFI',
      hero: 'UTG',
      hand: 'AA',
      action: 'raise',
      result: 'correct',
      ratingDelta: 3,
    },
    {
      id: 'b',
      ts: 2,
      spotId: 'bbVsLimp:BB:SB',
      spotType: 'bbVsLimp',
      hero: 'BB',
      villain: 'SB',
      hand: '72o',
      action: 'check',
      result: 'correct',
      ratingDelta: 1,
      source: 'lesson',
      lessonId: 'limpers',
    },
  ],
});

/** Exactly what v1 of the app saved. */
const v1Data = (settings: Record<string, unknown>) => ({
  version: 1,
  settings,
  rating: 1100,
  bestStreak: 4,
  history: [
    { id: 'x', ts: 10, spotId: 'vsOpen:BTN:CO', spotType: 'vsOpen', hero: 'BTN', villain: 'CO', hand: 'A5s', action: 'raise', result: 'correct', ratingDelta: 5 },
  ],
});

describe('persistence', () => {
  it('round-trips v3 data (quiz in progress, trainer session) through export/import', () => {
    const data = sample();
    expect(parseAppData(JSON.parse(exportPayload(data)))).toEqual(data);
  });

  it('accepts raw stored data too', () => {
    const data = sample();
    expect(parseAppData(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });

  it('drops invalid records and repairs settings', () => {
    const raw = { ...sample(), history: [...sample().history, { id: 1 }], settings: { spotTypes: ['nope'], dealing: 'x', mode: 'pro' } };
    const parsed = parseAppData(raw);
    expect(parsed.history).toHaveLength(2);
    expect(parsed.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('rejects files that are not progress files', () => {
    expect(() => parseAppData([])).toThrow();
    expect(() => parseAppData({ version: 4, history: [] })).toThrow();
    expect(() => parseAppData({ version: 1 })).toThrow();
  });

  it('falls back to defaults on corrupt storage', () => {
    expect(loadFromStorage({ getItem: () => '{not json' })).toEqual(defaultData());
    expect(loadFromStorage(undefined)).toEqual(defaultData());
  });
});

describe('migration from v1', () => {
  const fullV1 = { spotTypes: ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'], positions: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], dealing: 'realistic', fourColorDeck: true };

  it('keeps history, rating, streak and settings, and adds the new fields', () => {
    const migrated = parseAppData(v1Data(fullV1));
    expect(migrated.version).toBe(3);
    expect(migrated.history).toHaveLength(1);
    expect(migrated.history[0].spotId).toBe('vsOpen:BTN:CO');
    expect(migrated.rating).toBe(1100);
    expect(migrated.bestStreak).toBe(4);
    expect(migrated.lessons).toEqual({});
    expect(migrated.settings).toMatchObject({ mode: 'standard', dealing: 'realistic', fourColorDeck: true, unlockAllLessons: false });
  });

  it('maps a narrowed v1 selection to Custom mode', () => {
    const migrated = parseAppData(v1Data({ ...fullV1, spotTypes: ['RFI'], positions: ['BTN'] }));
    expect(migrated.settings).toMatchObject({ mode: 'custom', spotTypes: ['RFI'], positions: ['BTN'] });
  });

  it('migrates v1 export files', () => {
    const file = { app: 'preflop-trainer', exportedAt: '2026-12-01', data: v1Data(fullV1) };
    expect(parseAppData(file).history).toHaveLength(1);
  });

  it('reads the legacy storage key when there is no v2 data yet', () => {
    const store: Record<string, string> = { [LEGACY_STORAGE_KEYS[0]]: JSON.stringify(v1Data(fullV1)) };
    const loaded = loadFromStorage({ getItem: (k) => store[k] ?? null });
    expect(loaded.version).toBe(3);
    expect(loaded.rating).toBe(1100);
  });

  it('prefers v2 data over the legacy key', () => {
    const store: Record<string, string> = {
      [STORAGE_KEY]: JSON.stringify(sample()),
      [LEGACY_STORAGE_KEYS[0]]: JSON.stringify(v1Data(fullV1)),
    };
    expect(loadFromStorage({ getItem: (k) => store[k] ?? null }).rating).toBe(1042.5);
  });
});

describe('migration from v2', () => {
  const v2 = {
    version: 2,
    settings: { ...DEFAULT_SETTINGS, mode: 'advanced', unlockAllLessons: true },
    rating: 1180,
    bestStreak: 11,
    lessons: { 'positions-grid': { bestScore: 5, attempts: 1, lastPlayed: 1 }, rfi: { bestScore: 3.5, attempts: 3, lastPlayed: 2 } },
    history: [{ id: 'q', ts: 3, spotId: 'RFI:CO', spotType: 'RFI', hero: 'CO', hand: 'A5s', action: 'raise', result: 'correct', ratingDelta: 2, source: 'lesson', lessonId: 'rfi' }],
  };

  it('keeps lesson scores, history, rating and settings; starts with no quiz or session in progress', () => {
    const migrated = parseAppData(v2);
    expect(migrated.version).toBe(3);
    expect(migrated.lessons).toEqual(v2.lessons);
    expect(migrated.history[0]).toMatchObject({ source: 'lesson', lessonId: 'rfi' });
    expect(migrated.rating).toBe(1180);
    expect(migrated.settings).toMatchObject({ mode: 'advanced', unlockAllLessons: true });
    expect(migrated.quizzes).toEqual({});
    expect(migrated.trainer).toEqual({});
  });

  it('reads v2 data saved under the current key', () => {
    const store: Record<string, string> = { [STORAGE_KEY]: JSON.stringify(v2) };
    expect(loadFromStorage({ getItem: (k) => store[k] ?? null }).lessons.rfi.bestScore).toBe(3.5);
  });
});

describe('saved trainer sessions', () => {
  it('restores the hand on screen, whether it was answered, and the session tally', () => {
    const snap = snapshot('k', 5, { answer: { action: 'call', ratingDelta: -4 } });
    expect(parseTrainerSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
  });

  it('rejects broken sessions and clamps impossible tallies', () => {
    expect(parseTrainerSnapshot({ ...snapshot('k', 1), spotId: 'nope' })).toBeNull();
    expect(parseTrainerSnapshot({ ...snapshot('k', 1), cards: [{ rank: 'A', suit: 'h' }] })).toBeNull();
    expect(parseTrainerSnapshot({ ...snapshot('k', 1), score: 50 })?.score).toBe(12);
  });

  it(`keeps only the ${MAX_TRAINER_SESSIONS} most recent sessions`, () => {
    const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, snapshot(`k${i}`, i)]));
    const data = parseAppData({ version: 3, history: [], trainer: many });
    expect(Object.keys(data.trainer).sort()).toEqual(['k3', 'k4', 'k5', 'k6', 'k7', 'k8']);
  });
});
