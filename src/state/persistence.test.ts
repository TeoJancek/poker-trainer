import { describe, expect, it } from 'vitest';
import { createCheckupRun } from '../coach/checkup';
import { analyzeLeaks } from '../coach/leaks';
import { getLesson } from '../learn/lessons';
import { advanceRun, answerRun, createQuizRun } from '../learn/quiz';
import { depthOf } from '../poker/history';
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
  it('round-trips current data (quiz in progress, trainer session) through export/import', () => {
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
    expect(() => parseAppData({ version: 9, history: [] })).toThrow();
    expect(() => parseAppData({ version: 1 })).toThrow();
  });

  it('starts empty, without a problem, when nothing is saved', () => {
    expect(loadFromStorage(undefined)).toEqual({ data: defaultData(), problem: null, raw: null });
    expect(loadFromStorage({ getItem: () => null })).toEqual({ data: defaultData(), problem: null, raw: null });
  });

  it('reports saved progress it cannot use instead of treating it as empty', () => {
    const load = (raw: string) => loadFromStorage({ getItem: () => raw });
    const newer = JSON.stringify({ version: 9, hands: 'some future shape' });
    expect(load(newer)).toEqual({ data: defaultData(), problem: 'newer', raw: newer });
    for (const raw of ['{not json', 'null', '{"version":4}', '{"version":"5","history":[]}']) {
      expect(load(raw)).toEqual({ data: defaultData(), problem: 'unreadable', raw });
    }
  });

  it('does not fall back to old v1 data when the current save cannot be used', () => {
    const store: Record<string, string> = { [STORAGE_KEY]: '{not json', [LEGACY_STORAGE_KEYS[0]]: JSON.stringify(v1Data({})) };
    expect(loadFromStorage({ getItem: (k) => store[k] ?? null })).toMatchObject({ problem: 'unreadable', data: { history: [] } });
  });

  it('reports storage the browser refuses to read', () => {
    const getItem = () => {
      throw new Error('denied');
    };
    expect(loadFromStorage({ getItem })).toMatchObject({ problem: 'unreadable', raw: null });
  });
});

describe('migration from v1', () => {
  const fullV1 = { spotTypes: ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'], positions: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], dealing: 'realistic', fourColorDeck: true };

  it('keeps history, rating, streak and settings, and adds the new fields', () => {
    const migrated = parseAppData(v1Data(fullV1));
    expect(migrated.version).toBe(8);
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
    expect(loaded.data.version).toBe(8);
    expect(loaded.data.rating).toBe(1100);
  });

  it('prefers v2 data over the legacy key', () => {
    const store: Record<string, string> = {
      [STORAGE_KEY]: JSON.stringify(sample()),
      [LEGACY_STORAGE_KEYS[0]]: JSON.stringify(v1Data(fullV1)),
    };
    expect(loadFromStorage({ getItem: (k) => store[k] ?? null }).data.rating).toBe(1042.5);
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
    expect(migrated.version).toBe(8);
    expect(migrated.lessons).toEqual(v2.lessons);
    expect(migrated.history[0]).toMatchObject({ source: 'lesson', lessonId: 'rfi' });
    expect(migrated.rating).toBe(1180);
    expect(migrated.settings).toMatchObject({ mode: 'advanced', unlockAllLessons: true });
    expect(migrated.quizzes).toEqual({});
    expect(migrated.trainer).toEqual({});
  });

  it('reads v2 data saved under the current key', () => {
    const store: Record<string, string> = { [STORAGE_KEY]: JSON.stringify(v2) };
    expect(loadFromStorage({ getItem: (k) => store[k] ?? null }).data.lessons.rfi.bestScore).toBe(3.5);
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

describe('migration to v4 (the coach)', () => {
  const DAY = 86_400_000;
  const now = new Date(2026, 11, 21, 12).getTime();
  const rec = (id: string, ts: number, extra: Record<string, unknown> = {}) => ({
    id, ts, spotId: 'bbDefense:BB:BTN', spotType: 'bbDefense', hero: 'BB', villain: 'BTN', hand: 'K5s', action: 'fold', result: 'mistake', ratingDelta: -5, ...extra,
  });
  const v3 = {
    version: 3,
    settings: { ...DEFAULT_SETTINGS, mode: 'advanced' },
    rating: 1234.5,
    bestStreak: 21,
    lessons: { rfi: { bestScore: 5, attempts: 2, lastPlayed: 9 } },
    quizzes: { rfi: advanceRun(answerRun(createQuizRun(getLesson('rfi')!, seededRandom(2), 3), { result: 'correct', action: 'raise', ratingDelta: 1 }), 4) },
    trainer: { mixed: snapshot('mixed', 9) },
    history: [
      rec('old', now - 30 * DAY),
      rec('a', now - 2 * DAY),
      rec('b', now - DAY), // same spot + hand as "a": one card
      rec('c', now - DAY, { spotId: 'RFI:BTN', spotType: 'RFI', hero: 'BTN', villain: undefined, hand: 'Q8o', action: 'raise', result: 'correct' }),
      rec('d', now - 1000, { spotId: 'RFI:CO', spotType: 'RFI', hero: 'CO', villain: undefined, hand: 'K8o', action: 'raise' }),
    ],
  };

  it('keeps history, rating, streaks, lesson scores, quiz and trainer resume state', () => {
    const m = parseAppData(JSON.parse(JSON.stringify(v3)), now);
    expect(m.version).toBe(8);
    expect(m.history.map((r) => r.id)).toEqual(['old', 'a', 'b', 'c', 'd']);
    expect(m.rating).toBe(1234.5);
    expect(m.bestStreak).toBe(21);
    expect(m.lessons).toEqual(v3.lessons);
    expect(m.quizzes.rfi.position).toBe(1);
    expect(m.trainer.mixed.hand).toBe('A5s');
    expect(m.settings.mode).toBe('advanced');
    expect(m.reports).toEqual([]);
    expect(m.daily).toEqual({ days: {} });
    expect(m.badges).toEqual({});
    expect(m.checkup).toBeUndefined();
  });

  it('seeds the review deck with recent distinct mistakes, due today', () => {
    const m = parseAppData(v3, now);
    expect(Object.keys(m.review.cards).sort()).toEqual(['RFI:CO|K8o', 'bbDefense:BB:BTN|K5s']);
    expect(Object.values(m.review.cards).every((c) => c.due === '2026-12-21' && c.step === 0)).toBe(true);
  });

  it('round-trips v4 coach data through export/import', () => {
    const data: AppData = {
      ...defaultData(),
      history: [rec('x', now, { source: 'checkup', checkupId: 'c1' }) as never],
      checkup: {
        id: 'c1', kind: 'quick', scope: 'core', startedAt: 1, updatedAt: 2,
        items: [{ spotId: 'RFI:CO', hand: 'K8o', cards: [{ rank: 'K', suit: 's' }, { rank: '8', suit: 'h' }] }, { spotId: 'RFI:BTN', hand: 'Q8o', cards: [{ rank: 'Q', suit: 's' }, { rank: '8', suit: 'h' }] }],
        answers: [{ action: 'raise', result: 'mistake', ratingDelta: -4, ts: 2 }],
      },
      reports: [
        {
          id: 'r1', createdAt: 5, date: '2026-12-20', checkupId: 'c0', kind: 'full', scope: 'core', reliability: 'normal', checkupHands: 60, score: 71,
          overallAccuracy: 72, trainingHands: 12, verdict: 'Solid.', notEnoughData: false,
          leaks: [{
            id: 'handGroup=suitedKingQueen|spotType=bbDefense', filter: { spotType: 'bbDefense', handGroup: 'suitedKingQueen' }, severity: 'big', severityScore: 3,
            direction: 'tooTight', mixed: true, title: 'Suited kings', sentence: 'You fold…', hands: 9, accuracy: 33, gap: 39, correctCount: 3,
            examples: [{ spotId: 'bbDefense:BB:BTN', hand: 'K5s', action: 'fold', result: 'mistake' }],
            drill: { spotTypes: ['bbDefense'], positions: [], hands: ['K5s', 'K4s'] }, lessonId: 'bb-defense',
          }],
          strengths: [{ id: 'handGroup=pairBig', filter: { handGroup: 'pairBig' }, title: 'Big pairs', sentence: 'Great.', hands: 10, accuracy: 100 }],
          slices: [{ key: 'spotType=RFI', filter: { spotType: 'RFI' }, hands: 15, checkupHands: 15, trainingHands: 0, score: 12, accuracy: 80, directions: { tooTight: 1, tooLoose: 2, tooPassive: 0, tooAggressive: 0 }, cost: 1.2 }],
        },
      ],
      review: { retired: 3, cards: { 'RFI:CO|K8o': { id: 'RFI:CO|K8o', spotId: 'RFI:CO', hand: 'K8o', step: 2, due: '2026-12-25', addedAt: 1, lastReviewedAt: 4, lapses: 1, reviews: 3 } } },
      reviewRun: {
        id: 'rv', kind: 'review', date: '2026-12-21', position: 0, finished: false, startedAt: 1, updatedAt: 1, answers: [],
        items: [{ spotId: 'RFI:CO', hand: 'K8o', cards: [{ rank: 'K', suit: 's' }, { rank: '8', suit: 'h' }], origin: 'review', reviewCardId: 'RFI:CO|K8o' }],
      },
      daily: {
        run: {
          id: 'd', kind: 'daily', date: '2026-12-21', position: 0, finished: false, startedAt: 1, updatedAt: 2,
          answers: [{ action: 'fold', result: 'correct', ratingDelta: 1, ts: 2 }],
          items: [{ spotId: 'RFI:BTN', hand: 'Q8o', cards: [{ rank: 'Q', suit: 's' }, { rank: '8', suit: 'h' }], origin: 'leak', target: 'BTN opens', leakId: 'l1' }],
        },
        days: { '2026-12-20': { score: 8, total: 10, completedAt: 3, summary: '8/10' } },
      },
      badges: { firstCheckup: 5, hands100: 6 },
    };
    expect(parseAppData(JSON.parse(exportPayload(data)), now)).toEqual(data);
  });

  it('drops broken coach data instead of failing the whole file', () => {
    const m = parseAppData({ version: 4, history: [], checkup: { id: 'x', kind: 'full', items: [{ spotId: 'nope' }], answers: [] }, reports: [{ id: 1 }], review: { cards: { a: { spotId: 'RFI:CO', hand: 'ZZ', due: '2026-01-01' } } }, daily: { days: { bad: {}, '2026-12-01': { score: 9, total: 10 } } }, badges: { firstCheckup: 1, fake: 2 } }, now);
    expect(m.checkup).toBeUndefined();
    expect(m.reports).toEqual([]);
    expect(m.review.cards).toEqual({});
    expect(Object.keys(m.daily.days)).toEqual(['2026-12-01']);
    expect(m.badges).toEqual({ firstCheckup: 1 });
  });
});

describe('migration to v5 (postflop)', () => {
  const cbet = 'pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:x';
  const { postflop: _postflop, ...v4 } = { ...sample(), version: 4, badges: { hands100: 6 }, reports: [], review: { retired: 2, cards: { 'RFI:CO|K8o': { id: 'RFI:CO|K8o', spotId: 'RFI:CO', hand: 'K8o', step: 2, due: '2026-12-25', addedAt: 1, lapses: 1, reviews: 3 } } } };
  const { sound: _sound, ...v4Settings } = v4.settings;

  it('keeps everything in a v4 save and export file, and adds empty postflop data and default sounds', () => {
    const saved = JSON.parse(JSON.stringify({ ...v4, settings: v4Settings }));
    const expected = { ...v4, version: 8, settings: DEFAULT_SETTINGS, postflop: { records: [], sessions: {} }, play: { hands: [], cashLog: [], sngLog: [] }, openLessons: ['positions-grid', 'rfi', 'sizing'] };
    expect(parseAppData(saved)).toEqual(expected);
    expect(parseAppData({ app: 'preflop-trainer', exportedAt: '2026-12-01', data: saved })).toEqual(expected);
  });

  it('round-trips postflop answers, sessions, review cards, daily items, quiz questions and sound settings', () => {
    const cards: AppData['trainer'][string]['cards'] = [{ rank: 'A', suit: 'h' }, { rank: 'K', suit: 'd' }];
    const data: AppData = {
      ...sample(),
      settings: { ...DEFAULT_SETTINGS, sound: { enabled: true, volume: 0.8, ui: false, game: true } },
      postflop: {
        records: [{ id: 'p', ts: 3, scenarioId: cbet, group: 'air', choice: 'b33', best: 'b33', result: 'correct', equity: 0.44, source: 'daily' }],
        sessions: { k: { key: 'k', scenarioId: cbet, choice: 'check', hands: 3, score: 1.5, dealCount: 2, updatedAt: 9 } },
      },
      review: { retired: 0, cards: { [`${cbet}|AKo`]: { id: `${cbet}|AKo`, spotId: cbet, hand: 'AKo', step: 0, due: '2026-12-25', addedAt: 1, lapses: 0, reviews: 0 } } },
      daily: {
        days: {},
        run: {
          id: 'd', kind: 'daily', date: '2026-12-25', position: 0, finished: false, startedAt: 1, updatedAt: 1,
          items: [{ spotId: cbet, hand: 'AKo', cards, origin: 'leak', target: 'Flop c-bets' }],
          answers: [{ action: 'raise', choice: 'b33', result: 'correct', ratingDelta: 0, ts: 4 }],
        },
      },
    };
    expect(parseAppData(JSON.parse(exportPayload(data)))).toEqual(data);
    const quiz = createQuizRun(getLesson('postflop-cbet')!, seededRandom(1), 3);
    expect(parseAppData({ ...data, quizzes: { 'postflop-cbet': quiz } }).quizzes['postflop-cbet']).toEqual(quiz);
  });

  it('drops broken postflop data and clamps the volume', () => {
    const m = parseAppData({ version: 5, history: [], settings: { sound: { volume: 7, ui: 'x' } }, postflop: { records: [{ scenarioId: cbet }, 3], sessions: { a: { key: 'a', scenarioId: 'pf1:nope' } } } });
    expect(m.postflop).toEqual({ records: [], sessions: {} });
    expect(m.settings.sound).toEqual({ enabled: true, volume: 1, ui: true, game: true });
  });

  it('keeps everything from version 6 and starts play mode empty', () => {
    const { play: _none, ...now } = sample();
    const { play: _settings, ...settings } = now.settings;
    const v6 = { ...now, version: 6, settings, openLessons: ['rfi'] };
    expect(parseAppData(JSON.parse(JSON.stringify(v6)))).toEqual({ ...now, version: 8, settings: { ...settings, play: { speed: 'normal', coach: true } }, openLessons: ['rfi'], play: { hands: [], cashLog: [], sngLog: [] } });
  });
});

describe('migration to v8 (stack depths)', () => {
  const answer = { id: 'a', ts: 5, spotId: 'RFI:CO', spotType: 'RFI', hero: 'CO', hand: 'K9s', action: 'raise', result: 'correct', ratingDelta: 3 } as const;

  it('keeps everything from version 7, reads old answers as 100bb and accepts the export file', () => {
    const { train, ...settings } = sample().settings;
    const { stack: _stack, ...oldTrain } = train;
    const v7 = JSON.parse(JSON.stringify({ ...sample(), version: 7, history: [answer], settings: { ...settings, train: { ...oldTrain, preflop: 'RFI' } } }));
    const expected = { ...sample(), version: 8, history: [answer], settings: { ...settings, train: { ...train, preflop: 'RFI', stack: 100 } } };
    const data = parseAppData(v7);
    expect(data).toEqual(expected);
    expect(depthOf(data.history[0])).toBe(100);
    expect(parseAppData({ app: 'preflop-trainer', exportedAt: '2026-12-01', data: v7 })).toEqual(expected);
  });

  it('round-trips short-stack answers, checkups, reports, cards and the chosen stack', () => {
    const run = createCheckupRun('quick', 'all', seededRandom(2), 7, 'c', 15);
    const answered = { ...run, answers: run.items.map(() => ({ action: 'fold' as const, result: 'mistake' as const, ratingDelta: -1, ts: 8 })) };
    const data: AppData = {
      ...sample(),
      history: [
        { ...answer, spotId: 'vsAllin:BB:SB@10', spotType: 'vsAllin', hero: 'BB', villain: 'SB', hand: 'K5o', action: 'call', stack: 10 },
        { ...answer, id: 'b', spotId: 'RFI:CO@25', stack: 25 },
        { ...answer, id: 'c', stack: 100 },
      ],
      settings: { ...DEFAULT_SETTINGS, train: { ...DEFAULT_SETTINGS.train, stack: 15 } },
      checkup: run,
      reports: [analyzeLeaks({ run: answered, history: [], now: 9 })],
      review: { retired: 0, cards: { 'RFI:CO@10|K9s': { id: 'RFI:CO@10|K9s', spotId: 'RFI:CO@10', hand: 'K9s', step: 0, due: '2026-12-25', addedAt: 1, lapses: 0, reviews: 0 } } },
    };
    expect(data.reports[0]).toMatchObject({ stack: 15 });
    expect(parseAppData(JSON.parse(exportPayload(data)))).toEqual(JSON.parse(JSON.stringify(data)));
  });

  it('replaces an unknown stack by the default', () => {
    const m = parseAppData({ version: 8, history: [{ ...answer, stack: 33 }], settings: { train: { stack: 33 } } });
    expect(m.settings.train.stack).toBe(100);
    expect(m.history).toEqual([answer]);
  });
});
