/**
 * What changed between two versions of the progress, and putting those changes on top of another version.
 * Used for the journal (changes that weren't saved yet when the app closed) and when two tabs save at once.
 *
 * Answers and reports are added when they aren't there yet, so applying the same changes twice is harmless.
 */
import { MAX_REPORTS } from '../coach/types';
import { MAX_HISTORY, defaultData, parseAppData, pruneTrainerSessions } from './persistence';
import { MAX_POSTFLOP_RECORDS, prunePostflopSessions } from './postflopData';
import { MAX_HANDS, MAX_SESSION_LOG, type PlayData } from '../play/types';
import type { AppData } from './types';

/** Everything that is stored by key: changed entry by entry. */
const entries = (d: AppData) => ({
  lessons: d.lessons,
  quizzes: d.quizzes,
  trainer: d.trainer,
  badges: d.badges,
  cards: d.review.cards,
  days: d.daily.days,
  sessions: d.postflop.sessions,
});
type EntryMaps = ReturnType<typeof entries>;
const MAPS = ['lessons', 'quizzes', 'trainer', 'badges', 'cards', 'days', 'sessions'] as const satisfies readonly (keyof EntryMaps)[];

/** Everything that is replaced as a whole. */
const PARTS = ['settings', 'checkup', 'reviewRun', 'dailyRun', 'cash', 'sng'] as const;
type Part = (typeof PARTS)[number];
const part = (d: AppData, p: Part): unknown => (p === 'dailyRun' ? d.daily.run : p === 'cash' || p === 'sng' ? d.play[p] : d[p]);

export interface Changes {
  /** Holds only what is new or changed; the rest is empty. */
  data: AppData;
  parts: Part[];
  removed: Partial<Record<keyof EntryMaps, string[]>>;
}

function compose(from: AppData, maps: EntryMaps, parts: Record<Part, unknown>, rest: Partial<AppData> & { records: AppData['postflop']['records']; retired: number; played: Pick<PlayData, 'hands' | 'cashLog' | 'sngLog'> }): AppData {
  const { records, retired, played, ...fields } = rest;
  const { checkup: _checkup, reviewRun: _reviewRun, ...base } = from;
  return {
    ...base,
    ...fields,
    settings: parts.settings as AppData['settings'],
    ...(parts.checkup ? { checkup: parts.checkup as AppData['checkup'] } : {}),
    ...(parts.reviewRun ? { reviewRun: parts.reviewRun as AppData['reviewRun'] } : {}),
    lessons: maps.lessons,
    quizzes: maps.quizzes,
    trainer: pruneTrainerSessions(maps.trainer),
    badges: maps.badges,
    review: { cards: maps.cards, retired },
    daily: { days: maps.days, ...(parts.dailyRun ? { run: parts.dailyRun as AppData['daily']['run'] } : {}) },
    postflop: { records, sessions: prunePostflopSessions(Object.values(maps.sessions)) },
    play: { ...played, ...(parts.cash ? { cash: parts.cash as PlayData['cash'] } : {}), ...(parts.sng ? { sng: parts.sng as PlayData['sng'] } : {}) },
  };
}

const partsOf = (pick: (p: Part) => unknown) => Object.fromEntries(PARTS.map((p) => [p, pick(p)])) as Record<Part, unknown>;

/** The items added at the end since `before` (lists only grow at the end and lose their oldest items). */
function added<T extends { id: string }>(before: readonly T[], after: readonly T[]): T[] {
  if (!before.length) return [...after];
  const last = before[before.length - 1].id;
  for (let i = after.length - 1; i >= 0; i--) if (after[i].id === last) return after.slice(i + 1);
  return [...after];
}

/** What it takes to get from `before` to `after`, where `after` was made by playing on from `before`. */
export function changesBetween(before: AppData, after: AppData): Changes {
  const empty = defaultData();
  const [old, now, maps] = [entries(before), entries(after), entries(empty)];
  const removed: Changes['removed'] = {};
  for (const name of MAPS) {
    if (old[name] === now[name]) continue;
    const [was, is] = [old[name] as Record<string, unknown>, now[name] as Record<string, unknown>];
    (maps as Record<string, unknown>)[name] = Object.fromEntries(Object.entries(is).filter(([key, value]) => was[key] !== value));
    const gone = Object.keys(was).filter((key) => !(key in is));
    if (gone.length) removed[name] = gone;
  }
  const parts = PARTS.filter((p) => part(before, p) !== part(after, p));
  const data = compose(empty, maps, partsOf((p) => (parts.includes(p) ? part(after, p) : part(empty, p))), {
    history: added(before.history, after.history),
    reports: added(before.reports, after.reports),
    records: added(before.postflop.records, after.postflop.records),
    bestStreak: after.bestStreak,
    rating: after.rating,
    retired: 0,
    played: {
      hands: added(before.play.hands, after.play.hands),
      cashLog: added(before.play.cashLog, after.play.cashLog),
      sngLog: added(before.play.sngLog, after.play.sngLog),
    },
  });
  return { data, parts, removed };
}

function append<T extends { id: string }>(list: readonly T[], more: readonly T[], max: number): { list: T[]; fresh: T[] } {
  const known = new Set(more.length ? list.map((x) => x.id) : []);
  const fresh = more.filter((x) => !known.has(x.id));
  return { list: [...list, ...fresh].slice(-max), fresh };
}

/** `answersOnly`: leave settings, sessions and runs as they are in `base`, because they're likely newer there. */
export function applyChanges(base: AppData, changes: Changes, { answersOnly = false } = {}): AppData {
  const { data } = changes;
  const history = append(base.history, data.history, MAX_HISTORY);
  const [old, now] = [entries(base), entries(data)];
  const maps = answersOnly
    ? old
    : (Object.fromEntries(
        MAPS.map((name) => {
          const gone = new Set(changes.removed[name]);
          return [name, { ...Object.fromEntries(Object.entries(old[name]).filter(([key]) => !gone.has(key))), ...now[name] }];
        }),
      ) as unknown as EntryMaps);
  // A review card only disappears when you've learned it.
  const retired = answersOnly ? 0 : (changes.removed.cards ?? []).filter((id) => id in base.review.cards).length;
  return compose(base, maps, partsOf((p) => part(!answersOnly && changes.parts.includes(p) ? data : base, p)), {
    history: history.list,
    reports: append(base.reports, data.reports, MAX_REPORTS).list,
    records: append(base.postflop.records, data.postflop.records, MAX_POSTFLOP_RECORDS).list,
    rating: Math.round(history.fresh.reduce((sum, r) => sum + r.ratingDelta, base.rating) * 10) / 10,
    bestStreak: Math.max(base.bestStreak, data.bestStreak),
    retired: base.review.retired + retired,
    played: {
      hands: append(base.play.hands, data.play.hands, MAX_HANDS).list,
      cashLog: append(base.play.cashLog, data.play.cashLog, MAX_SESSION_LOG).list,
      sngLog: append(base.play.sngLog, data.play.sngLog, MAX_SESSION_LOG).list,
    },
  });
}

/** Validate stored changes; throws when they're damaged. */
export function parseChanges(raw: { data?: unknown; parts?: unknown; removed?: unknown }): Changes {
  const removed: Changes['removed'] = {};
  const gone = (raw.removed ?? {}) as Record<string, unknown>;
  for (const name of MAPS) {
    const keys = gone[name];
    if (Array.isArray(keys)) removed[name] = keys.filter((k): k is string => typeof k === 'string');
  }
  return { data: parseAppData(raw.data), parts: PARTS.filter((p) => Array.isArray(raw.parts) && raw.parts.includes(p)), removed };
}
