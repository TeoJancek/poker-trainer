/**
 * Versioned save format + validation/migration for localStorage and JSON export/import. Pure (no DOM).
 *
 * Versions:
 *   1 — v1 app: settings {spotTypes, positions, dealing, fourColorDeck}, history, rating, bestStreak.
 *       Stored under "preflop-trainer:v1".
 *   2 — adds settings.mode, settings.unlockAllLessons, lessons progress, history.source/lessonId.
 *       Stored under "preflop-trainer:data".
 */
import type { LessonProgress, LessonProgressMap } from '../learn/progress';
import { DEALING_MODES } from '../poker/dealer';
import { RESULTS } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { isTrainingMode, type TrainingMode } from '../poker/modes';
import { POSITIONS, isPosition, type Position } from '../poker/positions';
import { START_RATING } from '../poker/rating';
import { ACTION_KINDS, CORE_SPOT_TYPES, SPOT_TYPES, type SpotType } from '../poker/spots';
import { DATA_VERSION, type AppData, type Settings } from './types';

export const STORAGE_KEY = 'preflop-trainer:data';
/** Keys used by older versions; read once and migrated (left in place as a backup). */
export const LEGACY_STORAGE_KEYS = ['preflop-trainer:v1'];
export const EXPORT_APP_ID = 'preflop-trainer';
/** Older answers are dropped beyond this many to keep localStorage small (~2–3 MB max). */
export const MAX_HISTORY = 20000;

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

/**
 * Validate unknown JSON (from storage or an imported file) and migrate it to the current version.
 * Throws a readable error if it's unusable.
 */
export function parseAppData(raw: unknown): AppData {
  if (!isObject(raw)) throw new Error('Not a progress file.');
  const data = isObject(raw.data) && raw.app === EXPORT_APP_ID ? raw.data : raw;
  const version = data.version;
  if (version !== 1 && version !== 2) throw new Error(`Unsupported progress version: ${String(version)}`);
  if (!Array.isArray(data.history)) throw new Error('Progress file has no history.');
  const history = data.history.map(parseRecord).filter((r): r is HistoryRecord => r !== null);
  return {
    version: DATA_VERSION,
    settings: parseSettings(data.settings, version),
    history: history.slice(-MAX_HISTORY),
    rating: typeof data.rating === 'number' && Number.isFinite(data.rating) ? data.rating : START_RATING,
    bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
    lessons: version >= 2 ? parseLessons(data.lessons) : {},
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
