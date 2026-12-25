/** Validation for the version 5 parts of the save: postflop answers, postflop sessions and sound settings. */
import { RESULTS } from '../poker/grading';
import { isScenarioId } from '../postflop/scenario';
import { POSTFLOP_CHOICES, POSTFLOP_GROUPS, type PostflopData, type PostflopRecord, type PostflopSnapshot } from '../postflop/types';
import { DEFAULT_SOUND_SETTINGS, type SoundSettings } from '../sound/types';

/** Older postflop answers are dropped beyond this many. */
export const MAX_POSTFLOP_RECORDS = 5000;
export const MAX_POSTFLOP_SESSIONS = 6;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const includes = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export function parseSound(raw: unknown): SoundSettings {
  const s = { ...DEFAULT_SOUND_SETTINGS };
  if (!isObject(raw)) return s;
  if (typeof raw.enabled === 'boolean') s.enabled = raw.enabled;
  if (typeof raw.ui === 'boolean') s.ui = raw.ui;
  if (typeof raw.game === 'boolean') s.game = raw.game;
  if (typeof raw.volume === 'number' && Number.isFinite(raw.volume)) s.volume = Math.min(1, Math.max(0, raw.volume));
  return s;
}

function parseRecord(raw: unknown): PostflopRecord | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.ts !== 'number' || !isScenarioId(raw.scenarioId)) return null;
  if (!includes(POSTFLOP_GROUPS, raw.group) || !includes(POSTFLOP_CHOICES, raw.choice) || !includes(POSTFLOP_CHOICES, raw.best) || !includes(RESULTS, raw.result)) return null;
  const r: PostflopRecord = {
    id: raw.id,
    ts: raw.ts,
    scenarioId: raw.scenarioId,
    group: raw.group,
    choice: raw.choice,
    best: raw.best,
    result: raw.result,
    equity: Math.min(1, count(raw.equity)),
  };
  if (includes(['lesson', 'review', 'daily', 'play'] as const, raw.source)) r.source = raw.source;
  if (typeof raw.lessonId === 'string') r.lessonId = raw.lessonId;
  return r;
}

function parseSnapshot(raw: unknown): PostflopSnapshot | null {
  if (!isObject(raw) || typeof raw.key !== 'string' || !isScenarioId(raw.scenarioId)) return null;
  const hands = Math.floor(count(raw.hands));
  const s: PostflopSnapshot = {
    key: raw.key,
    scenarioId: raw.scenarioId,
    hands,
    score: Math.min(hands, count(raw.score)),
    dealCount: Math.floor(count(raw.dealCount)),
    updatedAt: count(raw.updatedAt),
  };
  if (includes(POSTFLOP_CHOICES, raw.choice)) s.choice = raw.choice;
  return s;
}

/** Keep only the most recent sessions. */
export function prunePostflopSessions(sessions: readonly PostflopSnapshot[]): Record<string, PostflopSnapshot> {
  const recent = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_POSTFLOP_SESSIONS);
  return Object.fromEntries(recent.map((s) => [s.key, s]));
}

export function parsePostflop(raw: unknown): PostflopData {
  if (!isObject(raw)) return { records: [], sessions: {} };
  const records = Array.isArray(raw.records) ? raw.records.map(parseRecord).filter((r): r is PostflopRecord => r !== null) : [];
  const sessions = isObject(raw.sessions) ? Object.values(raw.sessions).map(parseSnapshot).filter((s): s is PostflopSnapshot => s !== null) : [];
  return { records: records.slice(-MAX_POSTFLOP_RECORDS), sessions: prunePostflopSessions(sessions) };
}
