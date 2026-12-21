/**
 * Versioned save format + validation for localStorage and JSON export/import. Pure (no DOM).
 */
import { DEALING_MODES } from '../poker/dealer';
import { RESULTS } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { POSITIONS, isPosition, type Position } from '../poker/positions';
import { START_RATING } from '../poker/rating';
import { ACTION_KINDS, SPOT_TYPES, type SpotType } from '../poker/spots';
import type { AppData, Settings } from './types';

export const STORAGE_KEY = 'preflop-trainer:v1';
export const EXPORT_APP_ID = 'preflop-trainer';
/** Older answers are dropped beyond this many to keep localStorage small (~2–3 MB max). */
export const MAX_HISTORY = 20000;

export const DEFAULT_SETTINGS: Settings = {
  spotTypes: [...SPOT_TYPES],
  positions: [...POSITIONS],
  dealing: 'close',
  fourColorDeck: false,
};

export function defaultData(): AppData {
  return { version: 1, settings: { ...DEFAULT_SETTINGS }, history: [], rating: START_RATING, bestStreak: 0 };
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const includes = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

function parseSettings(raw: unknown): Settings {
  if (!isObject(raw)) return { ...DEFAULT_SETTINGS };
  const spotTypes = Array.isArray(raw.spotTypes)
    ? raw.spotTypes.filter((t): t is SpotType => includes(SPOT_TYPES, t))
    : DEFAULT_SETTINGS.spotTypes;
  const positions = Array.isArray(raw.positions)
    ? raw.positions.filter((p): p is Position => typeof p === 'string' && isPosition(p))
    : DEFAULT_SETTINGS.positions;
  return {
    spotTypes: spotTypes.length ? spotTypes : [...DEFAULT_SETTINGS.spotTypes],
    positions: positions.length ? positions : [...DEFAULT_SETTINGS.positions],
    dealing: includes(DEALING_MODES, raw.dealing) ? raw.dealing : DEFAULT_SETTINGS.dealing,
    fourColorDeck: typeof raw.fourColorDeck === 'boolean' ? raw.fourColorDeck : DEFAULT_SETTINGS.fourColorDeck,
  };
}

function parseRecord(raw: unknown): HistoryRecord | null {
  if (!isObject(raw)) return null;
  const { id, ts, spotId, spotType, hero, villain, hand, action, result, ratingDelta } = raw;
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
  return rec;
}

/** Validate unknown JSON (from storage or an imported file). Throws a readable error if unusable. */
export function parseAppData(raw: unknown): AppData {
  if (!isObject(raw)) throw new Error('Not a progress file.');
  const data = isObject(raw.data) && raw.app === EXPORT_APP_ID ? raw.data : raw;
  if (data.version !== 1) throw new Error(`Unsupported progress version: ${String(data.version)}`);
  if (!Array.isArray(data.history)) throw new Error('Progress file has no history.');
  const history = data.history.map(parseRecord).filter((r): r is HistoryRecord => r !== null);
  return {
    version: 1,
    settings: parseSettings(data.settings),
    history: history.slice(-MAX_HISTORY),
    rating: typeof data.rating === 'number' && Number.isFinite(data.rating) ? data.rating : START_RATING,
    bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
  };
}

/** JSON payload for "Export progress". */
export function exportPayload(data: AppData, now = new Date()): string {
  return JSON.stringify({ app: EXPORT_APP_ID, exportedAt: now.toISOString(), data }, null, 2);
}

export function exportFileName(now = new Date()): string {
  return `preflop-trainer-progress-${now.toISOString().slice(0, 10)}.json`;
}

export function loadFromStorage(storage: Pick<Storage, 'getItem'> | undefined): AppData {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return text ? parseAppData(JSON.parse(text)) : defaultData();
  } catch {
    return defaultData();
  }
}

export function saveToStorage(storage: Pick<Storage, 'setItem'> | undefined, data: AppData): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable (e.g. private mode) — progress just won't persist.
  }
}
