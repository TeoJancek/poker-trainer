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
 *   4 — the coach: checkup (in progress), reports (leak reports), review (spaced-repetition deck),
 *       reviewRun, daily (daily drill + completed days), badges; history.source gains
 *       "checkup" | "review" | "daily" and history.checkupId. Same key.
 *       Older versions keep everything; the review deck is seeded with your recent mistakes
 *       (last REVIEW_SEED_DAYS days, at most REVIEW_SEED_MAX, due today).
 *   5 — postflop: postflop (answers and trainer sessions), settings.sound; review cards and deck items
 *       may hold postflop scenario ids, quiz items may be postflop questions. Everything else is
 *       unchanged from 4. Stored in IndexedDB (see database.ts); the version 4 text stays under its
 *       old key as a backup.
 *   6 — lesson tracks and the Train hub: openLessons (from older versions: every lesson that was open
 *       then), settings.train (what's picked on the Train screen).
 *   7 — play mode: play (sessions in progress, the last hands with their grades, results), settings.play;
 *       history.source and postflop answers gain "play". Everything else is unchanged from 6.
 *   8 — stack depths: history.stack, checkup.stack and reports[].stack (missing = 100bb, so nothing older changes),
 *       spot ids of 40/25/15/10bb end in "@25", settings.train.stack (the depth picked last).
 */
import { addDays, isLocalDate, toLocalDate } from '../coach/dates';
import { reviewCardId } from '../coach/review';
import {
  BADGE_IDS,
  DIRECTIONS,
  MAX_REPORTS,
  SEVERITIES,
  type CheckupAnswer,
  type CheckupItem,
  type CheckupRun,
  type DailyDayResult,
  type DailyState,
  type DeckAnswer,
  type DeckItem,
  type DeckRun,
  type Direction,
  type EarnedBadges,
  type Leak,
  type LeakExample,
  type LeakReport,
  type ReviewCard,
  type ReviewDeck,
  type SliceFilter,
  type SliceStat,
  type Strength,
} from '../coach/types';
import { isHandGroup } from '../coach/handGroups';
import { getLesson } from '../learn/lessons';
import { isLessonId, lessonsOpenBeforeTracks } from '../learn/tracks';
import type { LessonProgress, LessonProgressMap } from '../learn/progress';
import type { QuizAnswer, QuizItem, QuizRun } from '../learn/quiz';
import { ALL_HANDS, RANKS, SUITS, type Card } from '../poker/cards';
import { DEALING_MODES } from '../poker/dealer';
import { RESULTS } from '../poker/grading';
import { HISTORY_SOURCES, type HistoryRecord } from '../poker/history';
import { isTrainingMode, type TrainingMode } from '../poker/modes';
import { POSITIONS, isPosition, type Position } from '../poker/positions';
import { DEFAULT_DEPTH, isDepth } from '../poker/sizes';
import { START_RATING } from '../poker/rating';
import { ACTION_KINDS, ALL_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPES, getSpot, spotTypesAt, type SpotType } from '../poker/spots';
import { isScenarioId } from '../postflop/scenario';
import { POSTFLOP_CHOICES } from '../postflop/types';
import { DEFAULT_PLAY_SETTINGS } from '../play/types';
import { DEFAULT_SOUND_SETTINGS } from '../sound/types';
import { DEFAULT_TRAIN_CHOICES, parseTrainChoices } from '../train/train';
import { emptyPlay, parsePlay, parsePlaySettings } from './playData';
import { parsePostflop, parseSound } from './postflopData';
import { DATA_VERSION, type AppData, type Settings, type TrainerSnapshot } from './types';

export const STORAGE_KEY = 'preflop-trainer:data';
/** Set in localStorage once progress lives in IndexedDB. If IndexedDB then fails, the old localStorage copy is out of date and must not be used. */
export const DATABASE_MARKER = 'streetwise:database';
/** Keys used by older versions; read once and migrated (left in place as a backup). */
export const LEGACY_STORAGE_KEYS = ['preflop-trainer:v1'];
export const EXPORT_APP_ID = 'preflop-trainer';
/** Older answers are dropped beyond this many to keep saves quick (a full history is ~4.5 MB). */
export const MAX_HISTORY = 20000;
/** Saved trainer sessions kept (one per drill, most recent first). */
export const MAX_TRAINER_SESSIONS = 6;
/** Migration to v4: seed the review deck with mistakes from the last this-many days… */
export const REVIEW_SEED_DAYS = 14;
/** …at most this many (most recent first). */
export const REVIEW_SEED_MAX = 40;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'standard',
  spotTypes: [...SPOT_TYPES],
  positions: [...POSITIONS],
  dealing: 'close',
  fourColorDeck: false,
  unlockAllLessons: false,
  sound: DEFAULT_SOUND_SETTINGS,
  train: DEFAULT_TRAIN_CHOICES,
  play: DEFAULT_PLAY_SETTINGS,
};

export function defaultData(): AppData {
  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS, spotTypes: [...DEFAULT_SETTINGS.spotTypes], positions: [...DEFAULT_SETTINGS.positions], sound: { ...DEFAULT_SOUND_SETTINGS } },
    history: [],
    rating: START_RATING,
    bestStreak: 0,
    lessons: {},
    quizzes: {},
    trainer: {},
    reports: [],
    review: { cards: {}, retired: 0 },
    daily: { days: {} },
    badges: {},
    postflop: { records: [], sessions: {} },
    openLessons: [],
    play: emptyPlay(),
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
    sound: parseSound(raw.sound),
    train: parseTrainChoices(raw.train),
    play: parsePlaySettings(raw.play),
  };
}

function parseRecord(raw: unknown): HistoryRecord | null {
  if (!isObject(raw)) return null;
  const { id, ts, spotId, spotType, hero, villain, hand, action, result, ratingDelta, source, lessonId, checkupId, stack } = raw;
  if (
    typeof id !== 'string' ||
    typeof ts !== 'number' ||
    typeof spotId !== 'string' ||
    !includes(ALL_SPOT_TYPES, spotType) ||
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
  // The spot says it best; without one (a spot that no longer exists) the saved depth counts.
  const depth = getSpot(spotId)?.stack ?? stack;
  if (isDepth(depth) && (depth !== DEFAULT_DEPTH || stack === DEFAULT_DEPTH)) rec.stack = depth;
  if (includes(HISTORY_SOURCES, source)) rec.source = source;
  if (typeof lessonId === 'string') rec.lessonId = lessonId;
  if (typeof checkupId === 'string') rec.checkupId = checkupId;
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
  if (raw.kind === 'postflop') return isScenarioId(raw.scenarioId) ? { kind: 'postflop', scenarioId: raw.scenarioId } : null;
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
  if (includes(POSTFLOP_CHOICES, raw.postflopChoice)) a.postflopChoice = raw.postflopChoice;
  return a;
}

/** "random" questions are dealt as hands. */
const quizKind = (kind: string) => (kind === 'random' ? 'hand' : kind);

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
    if (!item || quizKind(item.kind) !== quizKind(lesson.questions[i].kind)) return null;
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


// ───────────── v4: coach ─────────────

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const isHand = (v: unknown): v is string => typeof v === 'string' && ALL_HANDS.includes(v);

function parseHandItem(raw: unknown, allowPostflop = false): { spotId: string; hand: string; cards: [Card, Card] } | null {
  if (!isObject(raw) || typeof raw.spotId !== 'string' || !isHand(raw.hand)) return null;
  if (!getSpot(raw.spotId) && !(allowPostflop && isScenarioId(raw.spotId))) return null;
  const cards = parseCards(raw.cards);
  return cards ? { spotId: raw.spotId, hand: raw.hand, cards } : null;
}

function parseAnswerBase(raw: unknown): CheckupAnswer | null {
  if (!isObject(raw) || !includes(ACTION_KINDS, raw.action) || !includes(RESULTS, raw.result)) return null;
  return { action: raw.action, result: raw.result, ratingDelta: num(raw.ratingDelta), ts: num(raw.ts) };
}

/** A saved checkup: dropped if any hand or answer is broken (it's a blind test, partial data is useless). */
export function parseCheckupRun(raw: unknown): CheckupRun | undefined {
  if (!isObject(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.items) || !Array.isArray(raw.answers)) return undefined;
  if (raw.kind !== 'full' && raw.kind !== 'quick') return undefined;
  const items = raw.items.map((i) => parseHandItem(i));
  const answers = raw.answers.map(parseAnswerBase);
  if (!items.length || items.some((i) => !i) || answers.some((a) => !a) || answers.length > items.length) return undefined;
  return {
    id: raw.id,
    kind: raw.kind,
    scope: raw.scope === 'all' ? 'all' : 'core',
    ...(isDepth(raw.stack) && raw.stack !== DEFAULT_DEPTH ? { stack: raw.stack } : {}),
    items: items as CheckupItem[],
    answers: answers as CheckupAnswer[],
    startedAt: num(raw.startedAt),
    updatedAt: num(raw.updatedAt),
  };
}

function parseFilter(raw: unknown): SliceFilter {
  const f: SliceFilter = {};
  if (!isObject(raw)) return f;
  if (includes(ALL_SPOT_TYPES, raw.spotType)) f.spotType = raw.spotType;
  if (typeof raw.hero === 'string' && isPosition(raw.hero)) f.hero = raw.hero;
  if (typeof raw.inPosition === 'boolean') f.inPosition = raw.inPosition;
  if (raw.villainBucket === 'early' || raw.villainBucket === 'late' || raw.villainBucket === 'blind') f.villainBucket = raw.villainBucket;
  if (isHandGroup(raw.handGroup)) f.handGroup = raw.handGroup;
  return f;
}

function parseDirections(raw: unknown): Record<Direction, number> {
  const d = { tooTight: 0, tooLoose: 0, tooPassive: 0, tooAggressive: 0 };
  if (isObject(raw)) for (const k of DIRECTIONS) d[k] = num(raw[k]);
  return d;
}

function parseSlice(raw: unknown): SliceStat | null {
  if (!isObject(raw) || typeof raw.key !== 'string') return null;
  return {
    key: raw.key,
    filter: parseFilter(raw.filter),
    hands: num(raw.hands),
    checkupHands: num(raw.checkupHands),
    trainingHands: num(raw.trainingHands),
    score: num(raw.score),
    accuracy: num(raw.accuracy),
    directions: parseDirections(raw.directions),
    cost: num(raw.cost),
  };
}

function parseDrill(raw: unknown): Leak['drill'] {
  const d = isObject(raw) ? raw : {};
  const spotTypes = Array.isArray(d.spotTypes) ? d.spotTypes.filter((t): t is SpotType => includes(ALL_SPOT_TYPES, t)) : [];
  const stack = isDepth(d.stack) ? d.stack : DEFAULT_DEPTH;
  const drill: Leak['drill'] = {
    spotTypes: spotTypes.length ? spotTypes : spotTypesAt(stack),
    ...(stack === DEFAULT_DEPTH ? {} : { stack }),
    positions: Array.isArray(d.positions) ? d.positions.filter((p): p is Position => typeof p === 'string' && isPosition(p)) : [],
  };
  if (Array.isArray(d.spotIds)) {
    const ids = d.spotIds.filter((id): id is string => typeof id === 'string' && getSpot(id) !== undefined);
    if (ids.length) drill.spotIds = ids;
  }
  if (Array.isArray(d.hands)) {
    const hands = d.hands.filter(isHand);
    if (hands.length) drill.hands = hands;
  }
  if (typeof d.label === 'string') drill.label = d.label;
  return drill;
}

function parseExample(raw: unknown): LeakExample | null {
  if (!isObject(raw) || typeof raw.spotId !== 'string' || !getSpot(raw.spotId) || !isHand(raw.hand)) return null;
  if (!includes(ACTION_KINDS, raw.action) || !includes(RESULTS, raw.result)) return null;
  return { spotId: raw.spotId, hand: raw.hand, action: raw.action, result: raw.result };
}

function parseLeak(raw: unknown): Leak | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !includes(SEVERITIES, raw.severity) || !includes(DIRECTIONS, raw.direction)) return null;
  const leak: Leak = {
    id: raw.id,
    filter: parseFilter(raw.filter),
    severity: raw.severity,
    severityScore: num(raw.severityScore),
    direction: raw.direction,
    title: str(raw.title),
    sentence: str(raw.sentence),
    hands: num(raw.hands),
    accuracy: num(raw.accuracy),
    gap: num(raw.gap),
    correctCount: num(raw.correctCount),
    examples: Array.isArray(raw.examples) ? raw.examples.map(parseExample).filter((e): e is LeakExample => e !== null) : [],
    drill: parseDrill(raw.drill),
  };
  if (raw.mixed === true) leak.mixed = true;
  if (typeof raw.lessonId === 'string' && getLesson(raw.lessonId)) leak.lessonId = raw.lessonId;
  return leak;
}

function parseStrength(raw: unknown): Strength | null {
  if (!isObject(raw) || typeof raw.id !== 'string') return null;
  return { id: raw.id, filter: parseFilter(raw.filter), title: str(raw.title), sentence: str(raw.sentence), hands: num(raw.hands), accuracy: num(raw.accuracy) };
}

export function parseReport(raw: unknown): LeakReport | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.createdAt !== 'number') return null;
  const arr = <T,>(v: unknown, f: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : []);
  return {
    id: raw.id,
    createdAt: raw.createdAt,
    date: isLocalDate(raw.date) ? raw.date : toLocalDate(raw.createdAt),
    checkupId: str(raw.checkupId),
    kind: raw.kind === 'quick' ? 'quick' : 'full',
    scope: raw.scope === 'all' ? 'all' : 'core',
    ...(isDepth(raw.stack) && raw.stack !== DEFAULT_DEPTH ? { stack: raw.stack } : {}),
    reliability: raw.reliability === 'low' ? 'low' : 'normal',
    checkupHands: num(raw.checkupHands),
    score: num(raw.score),
    overallAccuracy: num(raw.overallAccuracy),
    trainingHands: num(raw.trainingHands),
    verdict: str(raw.verdict),
    leaks: arr(raw.leaks, parseLeak),
    strengths: arr(raw.strengths, parseStrength),
    notEnoughData: raw.notEnoughData === true,
    slices: arr(raw.slices, parseSlice),
  };
}

function parseReports(raw: unknown): LeakReport[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseReport)
    .filter((r): r is LeakReport => r !== null)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-MAX_REPORTS);
}

function parseReviewCard(raw: unknown): ReviewCard | null {
  if (!isObject(raw) || typeof raw.spotId !== 'string' || !isHand(raw.hand) || !isLocalDate(raw.due)) return null;
  if (!getSpot(raw.spotId) && !isScenarioId(raw.spotId)) return null;
  const card: ReviewCard = {
    id: reviewCardId(raw.spotId, raw.hand),
    spotId: raw.spotId,
    hand: raw.hand,
    step: Math.max(0, Math.floor(num(raw.step))),
    due: raw.due,
    addedAt: num(raw.addedAt),
    lapses: Math.max(0, Math.floor(num(raw.lapses))),
    reviews: Math.max(0, Math.floor(num(raw.reviews))),
  };
  if (typeof raw.lastReviewedAt === 'number') card.lastReviewedAt = raw.lastReviewedAt;
  return card;
}

function parseReviewDeck(raw: unknown): ReviewDeck {
  const deck: ReviewDeck = { cards: {}, retired: 0 };
  if (!isObject(raw)) return deck;
  deck.retired = Math.max(0, Math.floor(num(raw.retired)));
  if (isObject(raw.cards)) {
    for (const value of Object.values(raw.cards)) {
      const card = parseReviewCard(value);
      if (card) deck.cards[card.id] = card;
    }
  }
  return deck;
}

/** Older data: the most recent distinct mistakes become review cards, due today. */
export function seedReviewDeck(history: readonly HistoryRecord[], now: number): ReviewDeck {
  const today = toLocalDate(now);
  const since = addDays(today, -REVIEW_SEED_DAYS);
  const deck: ReviewDeck = { cards: {}, retired: 0 };
  for (let i = history.length - 1; i >= 0 && Object.keys(deck.cards).length < REVIEW_SEED_MAX; i--) {
    const r = history[i];
    if (r.result !== 'mistake' || toLocalDate(r.ts) < since || !getSpot(r.spotId) || !isHand(r.hand)) continue;
    const id = reviewCardId(r.spotId, r.hand);
    if (!deck.cards[id]) deck.cards[id] = { id, spotId: r.spotId, hand: r.hand, step: 0, due: today, addedAt: r.ts, lapses: 0, reviews: 0 };
  }
  return deck;
}

function parseDeckItem(raw: unknown): DeckItem | null {
  const base = parseHandItem(raw, true);
  if (!base || !isObject(raw)) return null;
  const origin = raw.origin === 'review' || raw.origin === 'leak' || raw.origin === 'weak' ? raw.origin : 'weak';
  const item: DeckItem = { ...base, origin };
  if (typeof raw.reviewCardId === 'string') item.reviewCardId = raw.reviewCardId;
  if (typeof raw.target === 'string') item.target = raw.target;
  if (typeof raw.leakId === 'string') item.leakId = raw.leakId;
  return item;
}

export function parseDeckRun(raw: unknown): DeckRun | undefined {
  if (!isObject(raw) || typeof raw.id !== 'string' || (raw.kind !== 'review' && raw.kind !== 'daily') || !isLocalDate(raw.date)) return undefined;
  if (!Array.isArray(raw.items) || !Array.isArray(raw.answers)) return undefined;
  const items = raw.items.map(parseDeckItem);
  const answers = raw.answers.map((a): DeckAnswer | null => {
    const base = parseAnswerBase(a);
    return base && isObject(a) && includes(POSTFLOP_CHOICES, a.choice) ? { ...base, choice: a.choice } : base;
  });
  if (!items.length || items.some((i) => !i) || answers.some((a) => !a)) return undefined;
  const position = Math.floor(num(raw.position, -1));
  if (position < 0 || position >= items.length || answers.length > items.length) return undefined;
  if (answers.length !== position && answers.length !== position + 1) return undefined;
  const finished = raw.finished === true;
  if (finished && answers.length !== items.length) return undefined;
  return {
    id: raw.id,
    kind: raw.kind,
    date: raw.date,
    items: items as DeckItem[],
    answers: answers as DeckAnswer[],
    position,
    finished,
    startedAt: num(raw.startedAt),
    updatedAt: num(raw.updatedAt),
  };
}

function parseDaily(raw: unknown): DailyState {
  const daily: DailyState = { days: {} };
  if (!isObject(raw)) return daily;
  const run = parseDeckRun(raw.run);
  if (run?.kind === 'daily') daily.run = run;
  if (isObject(raw.days)) {
    for (const [date, v] of Object.entries(raw.days)) {
      if (!isLocalDate(date) || !isObject(v)) continue;
      const day: DailyDayResult = { score: num(v.score), total: num(v.total), completedAt: num(v.completedAt), summary: str(v.summary) };
      daily.days[date] = day;
    }
  }
  return daily;
}

function parseBadges(raw: unknown): EarnedBadges {
  const badges: EarnedBadges = {};
  if (!isObject(raw)) return badges;
  for (const id of BADGE_IDS) if (typeof raw[id] === 'number') badges[id] = raw[id] as number;
  return badges;
}

/**
 * Validate unknown JSON (from storage or an imported file) and migrate it to the current version.
 * Throws a readable error if it's unusable.
 */
export function parseAppData(raw: unknown, now: number = Date.now()): AppData {
  if (!isObject(raw)) throw new Error('Not a progress file.');
  const data = isObject(raw.data) && raw.app === EXPORT_APP_ID ? raw.data : raw;
  const version = data.version;
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6 && version !== 7 && version !== 8) throw new Error(`Unsupported progress version: ${String(version)}`);
  if (!Array.isArray(data.history)) throw new Error('Progress file has no history.');
  const history = data.history.map(parseRecord).filter((r): r is HistoryRecord => r !== null).slice(-MAX_HISTORY);
  const lessons = version >= 2 ? parseLessons(data.lessons) : {};
  const result: AppData = {
    version: DATA_VERSION,
    settings: parseSettings(data.settings, version),
    history,
    rating: typeof data.rating === 'number' && Number.isFinite(data.rating) ? data.rating : START_RATING,
    bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
    lessons,
    quizzes: version >= 3 ? parseQuizzes(data.quizzes) : {},
    trainer: version >= 3 ? parseTrainer(data.trainer) : {},
    reports: version >= 4 ? parseReports(data.reports) : [],
    review: version >= 4 ? parseReviewDeck(data.review) : seedReviewDeck(history, now),
    daily: version >= 4 ? parseDaily(data.daily) : { days: {} },
    badges: version >= 4 ? parseBadges(data.badges) : {},
    postflop: parsePostflop(data.postflop),
    openLessons: version >= 6 ? (Array.isArray(data.openLessons) ? data.openLessons.filter(isLessonId) : []) : lessonsOpenBeforeTracks(lessons),
    play: parsePlay(data.play),
  };
  if (version >= 4) {
    const checkup = parseCheckupRun(data.checkup);
    if (checkup) result.checkup = checkup;
    const reviewRun = parseDeckRun(data.reviewRun);
    if (reviewRun?.kind === 'review') result.reviewRun = reviewRun;
  }
  return result;
}

/** JSON payload for "Export progress". */
export function exportPayload(data: AppData, now = new Date()): string {
  return JSON.stringify({ app: EXPORT_APP_ID, exportedAt: now.toISOString(), data }, null, 2);
}

export function exportFileName(now = new Date()): string {
  return `preflop-trainer-progress-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * Why progress on this device isn't being saved:
 *   newer       — the saved progress was written by a newer version of the app
 *   unreadable  — the saved progress is damaged (or the browser refused to hand it over)
 *   unavailable — the browser's database can't be opened right now, so the saved progress can't be seen
 *   save-failed — the last save didn't go through (storage full or unavailable)
 */
export type StorageProblem = 'newer' | 'unreadable' | 'unavailable' | 'save-failed';

export interface StorageRead {
  /** The saved progress, or defaults if there is none or it can't be used. */
  data: AppData;
  problem: Exclude<StorageProblem, 'save-failed'> | null;
  /** The stored text exactly as found, or null if there is none. */
  raw: string | null;
}

/** Read a saved text: newer or damaged progress is reported, never treated as empty. */
export function readSavedText(raw: string): StorageRead {
  try {
    const json: unknown = JSON.parse(raw);
    if (isObject(json) && typeof json.version === 'number' && json.version > DATA_VERSION) {
      return { data: defaultData(), problem: 'newer', raw };
    }
    return { data: parseAppData(json), problem: null, raw };
  } catch {
    return { data: defaultData(), problem: 'unreadable', raw };
  }
}

/**
 * Load the current data, or migrate it from an older storage key if there is none yet. When there is
 * saved progress that can't be used, `problem` says why, and it must not be overwritten.
 */
export function loadFromStorage(storage: Pick<Storage, 'getItem'> | undefined): StorageRead {
  try {
    for (const key of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) {
      const raw = storage?.getItem(key);
      if (raw) return readSavedText(raw);
    }
  } catch {
    // Reading is blocked, so there may be progress we can't see.
    return { data: defaultData(), problem: 'unreadable', raw: null };
  }
  return { data: defaultData(), problem: null, raw: null };
}

/**
 * Save, unless that would overwrite progress this version can't read. `lastRaw` is the stored text as
 * this tab last read or wrote it: if it has changed since (another tab may be running a newer version
 * of the app), it's checked before it's replaced.
 */
export function saveToStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined,
  data: AppData,
  lastRaw: string | null,
): { problem: StorageProblem | null; raw: string | null } {
  if (!storage) return { problem: 'save-failed', raw: lastRaw };
  try {
    const current = storage.getItem(STORAGE_KEY);
    if (current && current !== lastRaw) {
      const { problem } = readSavedText(current);
      if (problem) return { problem, raw: current };
    }
    const raw = JSON.stringify(data);
    storage.setItem(STORAGE_KEY, raw);
    return { problem: null, raw };
  } catch {
    // Storage full or unavailable (e.g. private mode). What was saved before is still there.
    return { problem: 'save-failed', raw: lastRaw };
  }
}
