/**
 * Versioned save format + validation/migration for localStorage and JSON export/import. Pure (no DOM).
 *
 * Versions:
 *   1 — v1 app: settings {spotTypes, positions, dealing, fourColorDeck}, history, rating, bestStreak.
 *       Stored under "preflop-trainer:v1".
 *   2 — adds settings.mode, settings.unlockAllLessons, lessons progress, history.source/lessonId.
 *       Stored under "preflop-trainer:data".
 *   3 — adds quizzes (lesson quizzes in progress) and trainer (saved trainer sessions). Same key.
 *       Older versions migrate with no quiz or session in progress.
 */
import { getLesson } from '../learn/lessons';
import type { LessonProgress, LessonProgressMap } from '../learn/progress';
import type { QuizAnswer, QuizItem, QuizRun } from '../learn/quiz';
import { ALL_HANDS, RANKS, SUITS, type Card } from '../poker/cards';
import { DEALING_MODES } from '../poker/dealer';
import { RESULTS } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { isTrainingMode, type TrainingMode } from '../poker/modes';
import { POSITIONS, isPosition, type Position } from '../poker/positions';
import { START_RATING } from '../poker/rating';
import { ACTION_KINDS, CORE_SPOT_TYPES, SPOT_TYPES, getSpot, type SpotType } from '../poker/spots';
import { DATA_VERSION, type AppData, type Settings, type TrainerSnapshot } from './types';

export const STORAGE_KEY = 'preflop-trainer:data';
/** Keys used by older versions; read once and migrated (left in place as a backup). */
export const LEGACY_STORAGE_KEYS = ['preflop-trainer:v1'];
export const EXPORT_APP_ID = 'preflop-trainer';
/** Older answers are dropped beyond this many to keep localStorage small (~2–3 MB max). */
export const MAX_HISTORY = 20000;
/** Saved trainer sessions kept (one per drill, most recent first). */
export const MAX_TRAINER_SESSIONS = 6;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'standard',
  spotTypes: [...SPOT_TYPES],
  positions: [...POSITIONS],
  dealing: 'close',
  fourColorDeck: false,
  unlockAllLessons: false,
};

export function defaultData(): AppData {
  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS, spotTypes: [...DEFAULT_SETTINGS.spotTypes], positions: [...DEFAULT_SETTINGS.positions] },
    history: [],
    rating: START_RATING,
    bestStreak: 0,
    lessons: {},
    quizzes: {},
    trainer: {},
  };
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const includes = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

/** v1 had no modes: full core selection → Standard, anything narrower → Custom. */
function inferModeFromV1(spotTypes: SpotType[], positions: Position[]): TrainingMode {
  const allCore = CORE_SPOT_TYPES.every((t) => spotTypes.includes(t));
  return allCore && positions.length === POSITIONS.length ? 'standard' : 'custom';
}

function parseSettings(raw: unknown, version: number): Settings {
  if (!isObject(raw)) return defaultData().settings;
  const spotTypes = Array.isArray(raw.spotTypes)
    ? raw.spotTypes.filter((t): t is SpotType => includes(SPOT_TYPES, t))
    : [...DEFAULT_SETTINGS.spotTypes];
  const positions = Array.isArray(raw.positions)
    ? raw.positions.filter((p): p is Position => typeof p === 'string' && isPosition(p))
    : [...DEFAULT_SETTINGS.positions];
  const types = spotTypes.length ? spotTypes : [...DEFAULT_SETTINGS.spotTypes];
  const pos = positions.length ? positions : [...DEFAULT_SETTINGS.positions];
  const mode = isTrainingMode(raw.mode) ? raw.mode : version < 2 ? inferModeFromV1(types, pos) : DEFAULT_SETTINGS.mode;
  return {
    mode,
    spotTypes: types,
    positions: pos,
    dealing: includes(DEALING_MODES, raw.dealing) ? raw.dealing : DEFAULT_SETTINGS.dealing,
    fourColorDeck: typeof raw.fourColorDeck === 'boolean' ? raw.fourColorDeck : DEFAULT_SETTINGS.fourColorDeck,
    unlockAllLessons: typeof raw.unlockAllLessons === 'boolean' ? raw.unlockAllLessons : DEFAULT_SETTINGS.unlockAllLessons,
  };
}

function parseRecord(raw: unknown): HistoryRecord | null {
  if (!isObject(raw)) return null;
  const { id, ts, spotId, spotType, hero, villain, hand, action, result, ratingDelta, source, lessonId } = raw;
  if (
    typeof id !== 'string' ||
    typeof ts !== 'number' ||
    typeof spotId !== 'string' ||
    !includes(SPOT_TYPES, spotType) ||
    typeof hero !== 'string' ||
    !isPosition(hero) ||
    typeof hand !== 'string' ||
    !includes(ACTION_KINDS, action) ||
    !includes(RESULTS, result)
  ) {
    return null;
  }
  const rec: HistoryRecord = {
    id,
    ts,
    spotId,
    spotType,
    hero,
    hand,
    action,
    result,
    ratingDelta: typeof ratingDelta === 'number' ? ratingDelta : 0,
  };
  if (typeof villain === 'string' && isPosition(villain)) rec.villain = villain;
  if (source === 'lesson') rec.source = 'lesson';
  if (typeof lessonId === 'string') rec.lessonId = lessonId;
  return rec;
}

function parseLessons(raw: unknown): LessonProgressMap {
  if (!isObject(raw)) return {};
  const map: LessonProgressMap = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!isObject(value) || typeof value.bestScore !== 'number') continue;
    const p: LessonProgress = {
      bestScore: value.bestScore,
      attempts: typeof value.attempts === 'number' ? value.attempts : 1,
      lastPlayed: typeof value.lastPlayed === 'number' ? value.lastPlayed : 0,
    };
    map[id] = p;
  }
  return map;
}

function parseCards(raw: unknown): [Card, Card] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const cards = raw.map((c) => (isObject(c) && includes(RANKS, c.rank) && includes(SUITS, c.suit) ? { rank: c.rank, suit: c.suit } : null));
  return cards[0] && cards[1] ? [cards[0], cards[1]] : null;
}

function parseQuizItem(raw: unknown): QuizItem | null {
  if (!isObject(raw)) return null;
  if (raw.kind === 'choice') return { kind: 'choice' };
  if (raw.kind !== 'hand' || typeof raw.spotId !== 'string' || !getSpot(raw.spotId)) return null;
  if (typeof raw.hand !== 'string' || !ALL_HANDS.includes(raw.hand)) return null;
  const cards = parseCards(raw.cards);
  return cards ? { kind: 'hand', spotId: raw.spotId, hand: raw.hand, cards } : null;
}

function parseQuizAnswer(raw: unknown): QuizAnswer | null {
  if (!isObject(raw) || !includes(RESULTS, raw.result)) return null;
  const a: QuizAnswer = { result: raw.result };
  if (includes(ACTION_KINDS, raw.action)) a.action = raw.action;
  if (typeof raw.ratingDelta === 'number') a.ratingDelta = raw.ratingDelta;
  if (typeof raw.choice === 'number') a.choice = raw.choice;
  return a;
}

/**
 * A saved quiz run is kept only if it still fits its lesson (same number and kinds of questions)
 * and is internally consistent; otherwise it's dropped (the lesson's best score is unaffected).
 */
export function parseQuizRun(raw: unknown): QuizRun | null {
  if (!isObject(raw) || typeof raw.lessonId !== 'string') return null;
  const lesson = getLesson(raw.lessonId);
  if (!lesson || !Array.isArray(raw.items) || !Array.isArray(raw.answers)) return null;
  const items = raw.items.map(parseQuizItem);
  if (items.length !== lesson.questions.length) return null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || (item.kind === 'choice') !== (lesson.questions[i].kind === 'choice')) return null;
  }
  const answers = raw.answers.map(parseQuizAnswer);
  if (answers.some((a) => a === null) || answers.length > items.length) return null;
  const position = typeof raw.position === 'number' ? raw.position : -1;
  const finished = raw.finished === true;
  if (!Number.isInteger(position) || position < 0 || position >= items.length) return null;
  if (answers.length !== position && answers.length !== position + 1) return null;
  if (finished && answers.length !== items.length) return null;
  const startedAt = typeof raw.startedAt === 'number' ? raw.startedAt : 0;
  return {
    lessonId: lesson.id,
    items: items as QuizItem[],
    answers: answers as QuizAnswer[],
    position,
    finished,
    startedAt,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : startedAt,
  };
}

function parseQuizzes(raw: unknown): Record<string, QuizRun> {
  if (!isObject(raw)) return {};
  const map: Record<string, QuizRun> = {};
  for (const value of Object.values(raw)) {
    const run = parseQuizRun(value);
    if (run) map[run.lessonId] = run;
  }
  return map;
}

export function parseTrainerSnapshot(raw: unknown): TrainerSnapshot | null {
  if (!isObject(raw) || typeof raw.key !== 'string' || typeof raw.spotId !== 'string' || !getSpot(raw.spotId)) return null;
  if (typeof raw.hand !== 'string' || !ALL_HANDS.includes(raw.hand)) return null;
  const cards = parseCards(raw.cards);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  if (!cards) return null;
  const snap: TrainerSnapshot = {
    key: raw.key,
    spotId: raw.spotId,
    hand: raw.hand,
    cards,
    hands: Math.floor(num(raw.hands)),
    score: num(raw.score),
    dealCount: Math.floor(num(raw.dealCount)),
    updatedAt: num(raw.updatedAt),
  };
  if (snap.score > snap.hands) snap.score = snap.hands;
  const a = raw.answer;
  if (isObject(a) && includes(ACTION_KINDS, a.action)) {
    snap.answer = { action: a.action, ratingDelta: typeof a.ratingDelta === 'number' ? a.ratingDelta : 0 };
  }
  return snap;
}

/** Keep only the most recent MAX_TRAINER_SESSIONS sessions. */
export function pruneTrainerSessions(map: Record<string, TrainerSnapshot>): Record<string, TrainerSnapshot> {
  const recent = Object.values(map)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_TRAINER_SESSIONS);
  return Object.fromEntries(recent.map((s) => [s.key, s]));
}

function parseTrainer(raw: unknown): Record<string, TrainerSnapshot> {
  if (!isObject(raw)) return {};
  const map: Record<string, TrainerSnapshot> = {};
  for (const value of Object.values(raw)) {
    const snap = parseTrainerSnapshot(value);
    if (snap) map[snap.key] = snap;
  }
  return pruneTrainerSessions(map);
}

/**
 * Validate unknown JSON (from storage or an imported file) and migrate it to the current version.
 * Throws a readable error if it's unusable.
 */
export function parseAppData(raw: unknown): AppData {
  if (!isObject(raw)) throw new Error('Not a progress file.');
  const data = isObject(raw.data) && raw.app === EXPORT_APP_ID ? raw.data : raw;
  const version = data.version;
  if (version !== 1 && version !== 2 && version !== 3) throw new Error(`Unsupported progress version: ${String(version)}`);
  if (!Array.isArray(data.history)) throw new Error('Progress file has no history.');
  const history = data.history.map(parseRecord).filter((r): r is HistoryRecord => r !== null);
  return {
    version: DATA_VERSION,
    settings: parseSettings(data.settings, version),
    history: history.slice(-MAX_HISTORY),
    rating: typeof data.rating === 'number' && Number.isFinite(data.rating) ? data.rating : START_RATING,
    bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
    lessons: version >= 2 ? parseLessons(data.lessons) : {},
    quizzes: version >= 3 ? parseQuizzes(data.quizzes) : {},
    trainer: version >= 3 ? parseTrainer(data.trainer) : {},
  };
}

/** JSON payload for "Export progress". */
export function exportPayload(data: AppData, now = new Date()): string {
  return JSON.stringify({ app: EXPORT_APP_ID, exportedAt: now.toISOString(), data }, null, 2);
}

export function exportFileName(now = new Date()): string {
  return `preflop-trainer-progress-${now.toISOString().slice(0, 10)}.json`;
}

/** Load the current data, falling back to (and migrating) older storage keys. */
export function loadFromStorage(storage: Pick<Storage, 'getItem'> | undefined): AppData {
  for (const key of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) {
    try {
      const text = storage?.getItem(key);
      if (text) return parseAppData(JSON.parse(text));
    } catch {
      // corrupt entry — try the next key
    }
  }
  return defaultData();
}

export function saveToStorage(storage: Pick<Storage, 'setItem'> | undefined, data: AppData): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable (e.g. private mode) — progress just won't persist.
  }
}
