/**
 * Daily Drill: 10 hands a day — up to 5 due review cards, the rest from the latest report's top
 * leaks (or your weakest spots when there's no report yet). Only stack depths you have trained before come up. Streak = consecutive local days with a
 * completed drill. OWNER: Agent B. Pure functions.
 */
import { RESULT_SCORE } from '../poker/grading';
import type { RandomFn } from '../poker/cards';
import { deal, type DealOptions } from '../poker/dealer';
import { spotsForDrill } from '../poker/drill';
import { depthOf, type HistoryRecord } from '../poker/history';
import { DEFAULT_DEPTH, DEPTHS, type Depth } from '../poker/sizes';
import { SPOT_TYPE_LABELS, getSpot, spotsAt, type Spot, type SpotType } from '../poker/spots';
import { summarize, weakestSpots } from '../poker/stats';
import { checkupSpotTypes } from './checkup';
import { previousReport } from './leaks';
import { formatScore } from '../learn/progress';
import { addDays, daysBetween, isLocalDate } from './dates';
import { deckScore } from './deckRun';
import { dealPostflop, postflopFocus } from './postflopDeck';
import { dueReviewItems, reviewCardId } from './review';
import type { PostflopRecord } from '../postflop/types';
import { DAILY_LENGTH, DAILY_MAX_REVIEW, type DailyDayResult, type DeckItem, type DeckItemOrigin, type DeckRun, type LeakReport, type LocalDate, type ReviewDeck } from './types';

export interface DailyInput {
  deck: ReviewDeck;
  /** Leak reports, oldest first. */
  reports?: readonly LeakReport[];
  history: readonly HistoryRecord[];
  /** Postflop answers: with enough of them, postflop leaks join the drill. */
  postflop?: readonly PostflopRecord[];
  today: LocalDate;
  random?: RandomFn;
  now?: number;
}

/** How many of the report's leaks the non-review hands rotate over. */
export const DAILY_TOP_LEAKS = 3;
/** Weakest spots (≥ this many hands each) used when there's no leak report. */
export const DAILY_WEAK_MIN_HANDS = 10;
export const DAILY_WEAK_SPOTS = 3;
/** Fresh deals tried per slot before giving up on a source (duplicates are re-dealt). */
const MAX_DEAL_TRIES = 25;

/** Where the non-review hands come from. */
interface Source {
  deal: (random: RandomFn) => Pick<DeckItem, 'spotId' | 'hand' | 'cards'>;
  origin: DeckItemOrigin;
  target: string;
  leakId?: string;
}

/** Deals close decisions from some preflop spots. No spots = no source. */
function preflopSource(spots: readonly Spot[], options: DealOptions, rest: Omit<Source, 'deal'>): Source[] {
  if (!spots.length) return [];
  return [{ ...rest, deal: (random) => { const d = deal(spots, 'close', random, options); return { spotId: d.spot.id, hand: d.hand, cards: d.cards }; } }];
}

function leakSources(report: LeakReport | undefined): Source[] {
  return (report?.leaks ?? []).slice(0, DAILY_TOP_LEAKS).flatMap((leak) =>
    preflopSource(spotsForDrill(leak.drill), leak.drill.hands?.length ? { hands: leak.drill.hands } : {}, { origin: 'leak', target: leak.title, leakId: leak.id }),
  );
}

function weakSources(history: readonly HistoryRecord[]): Source[] {
  return weakestSpots(history, DAILY_WEAK_MIN_HANDS, DAILY_WEAK_SPOTS).flatMap((w) => {
    const spot = getSpot(w.spotId);
    return spot ? preflopSource([spot], {}, { origin: 'weak', target: spot.title }) : [];
  });
}

/** Nothing to work on yet: one source per main spot type, so the warm-up mixes them. */
const warmUpSources = (stack: Depth): Source[] =>
  checkupSpotTypes('core', stack).flatMap((type) => preflopSource(spotsAt(stack).filter((s) => s.type === type), {}, { origin: 'weak', target: 'Warm-up' }));

/** The depths with an answer, the last one trained first. A brand-new user starts with 100bb. */
export function trainedDepths(history: readonly HistoryRecord[]): Depth[] {
  const last = new Map<Depth, number>();
  for (const r of history) last.set(depthOf(r), Math.max(r.ts, last.get(depthOf(r)) ?? 0));
  return last.size ? DEPTHS.filter((d) => last.has(d)).sort((a, b) => last.get(b)! - last.get(a)!) : [DEFAULT_DEPTH];
}

/** Takes turns: the first of every list, then the second, ... */
const interleave = <T>(lists: readonly T[][]): T[] => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();

/** Deal `count` hands round-robin over `sources`, never repeating a spot + hand already in `seen`. */
function dealFrom(sources: Source[], count: number, random: RandomFn, seen: Set<string>): DeckItem[] {
  const items: DeckItem[] = [];
  const live = [...sources];
  let turn = 0;
  while (items.length < count && live.length) {
    const i = turn % live.length;
    const source = live[i];
    let item: DeckItem | undefined;
    for (let t = 0; t < MAX_DEAL_TRIES && !item; t++) {
      const d = source.deal(random);
      const key = reviewCardId(d.spotId, d.hand);
      if (seen.has(key)) continue;
      seen.add(key);
      item = { ...d, origin: source.origin, target: source.target, ...(source.leakId ? { leakId: source.leakId } : {}) };
    }
    if (item) {
      items.push(item);
      turn = i + 1;
    } else {
      live.splice(i, 1); // this source can't produce anything new: drop it
      turn = i;
    }
  }
  return items;
}

/** Postflop goes second, so it takes about a third of the new hands, however many preflop sources there are. */
function withPostflop(preflop: Source[], records: readonly PostflopRecord[], now: number): Source[] {
  const postflop = postflopFocus(records, now).map(({ drill, ...rest }): Source => ({ ...rest, deal: (random) => dealPostflop(drill, random) }));
  if (!postflop.length) return preflop;
  const mixed: Source[] = [];
  const turns = Math.max(preflop.length, postflop.length * 2);
  for (let i = 0; i < turns; i++) {
    mixed.push(preflop[i % preflop.length]);
    if (i % 2 === 0) mixed.push(postflop[(i / 2) % postflop.length]);
  }
  return mixed;
}

/**
 * Build today's 10 hands: up to DAILY_MAX_REVIEW due review cards (most overdue first), then the
 * top leaks of the latest report round-robin — or the weakest spots, or a warm-up for a new user. With several trained
 * depths each brings its own leaks or weak spots, and they take turns.
 * Never the same spot + hand twice. Deterministic for a given `random`.
 */
export function buildDailyRun({ deck, reports = [], history, postflop = [], today, random = Math.random, now = Date.now() }: DailyInput): DeckRun {
  const review = dueReviewItems(deck, today, random, DAILY_MAX_REVIEW);
  const seen = new Set(review.map((it) => reviewCardId(it.spotId, it.hand)));
  const rest = DAILY_LENGTH - review.length;
  const depths = trainedDepths(history);
  let sources = interleave(
    depths.map((stack) => {
      const leaks = leakSources(previousReport(reports, stack));
      return leaks.length ? leaks : weakSources(history.filter((r) => depthOf(r) === stack));
    }),
  );
  const warmUp = () => interleave(depths.map(warmUpSources));
  if (!sources.length) sources = warmUp();
  sources = withPostflop(sources, postflop, now);
  const items = [...review, ...dealFrom(sources, rest, random, seen)];
  // A source can run dry (a tiny leak group that's all in review already): top up with a warm-up.
  if (items.length < DAILY_LENGTH) items.push(...dealFrom(warmUp(), DAILY_LENGTH - items.length, random, seen));
  return { id: `daily-${today}-${now}`, kind: 'daily', date: today, items, answers: [], position: 0, finished: false, startedAt: now, updatedAt: now };
}

/** True when the saved run belongs to another day (rebuild it). */
export const isDailyStale = (run: DeckRun | undefined, today: LocalDate): boolean => !run || run.date !== today;

export interface DailyStreak {
  /** Consecutive completed days ending today — or yesterday, if today isn't done yet (still alive). */
  current: number;
  best: number;
  doneToday: boolean;
}

/** Calendar-date streaks (DST-safe: works on dates, not 24h steps). */
export function dailyStreak(days: Record<LocalDate, DailyDayResult>, today: LocalDate): DailyStreak {
  const doneToday = today in days;
  let current = 0;
  for (let d = doneToday ? today : addDays(today, -1); d in days; d = addDays(d, -1)) current++;
  const dates = Object.keys(days).filter(isLocalDate).sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    run = i > 0 && daysBetween(dates[i - 1], dates[i]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current), doneToday };
}

/** "Improving" / "needs work" when the run beats / trails your previous 30 days by this many points. */
export const DAILY_TREND_PP = 5;
export const DAILY_TREND_WINDOW_DAYS = 30;

/** The spot type most common among the run's items (ties → the one that comes first). */
export function dailyFocus(run: DeckRun): SpotType | undefined {
  const counts = new Map<SpotType, number>();
  for (const item of run.items) {
    const type = getSpot(item.spotId)?.type;
    if (type) counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  let focus: SpotType | undefined;
  for (const [type, n] of counts) if (!focus || n > counts.get(focus)!) focus = type;
  return focus;
}

/**
 * The end-of-drill line: "8/10 — BB Defense improving", "7.5/10 — vs 3-bet needs work",
 * "10/10 — perfect run!" or, with no earlier data, "8/10 — focus: BB Defense".
 * `history` may already contain this run's answers: only answers before run.startedAt are compared.
 */
export function dailySummary(run: DeckRun, history: readonly HistoryRecord[]): string {
  const total = run.items.length;
  const score = deckScore(run);
  const head = `${formatScore(score)}/${total}`;
  if (total > 0 && score >= total) return `${head} — perfect run!`;
  const focus = dailyFocus(run);
  if (!focus) return head;
  const label = SPOT_TYPE_LABELS[focus];
  const runScores = run.answers.flatMap((a, i) => (getSpot(run.items[i]?.spotId ?? '')?.type === focus ? [RESULT_SCORE[a.result]] : []));
  const since = run.startedAt - DAILY_TREND_WINDOW_DAYS * 86_400_000;
  // Compared with the same stack depths.
  const depths = new Set(run.items.flatMap((item) => { const spot = getSpot(item.spotId); return spot?.type === focus ? [spot.stack] : []; }));
  const before = history.filter((r) => r.spotType === focus && depths.has(depthOf(r)) && r.ts < run.startedAt && r.ts >= since);
  if (!runScores.length || !before.length) return `${head} — focus: ${label}`;
  const runAccuracy = (runScores.reduce((s, x) => s + x, 0) / runScores.length) * 100;
  const delta = runAccuracy - summarize(before).accuracy;
  const trend = delta >= DAILY_TREND_PP ? 'improving' : delta <= -DAILY_TREND_PP ? 'needs work' : 'steady';
  return `${head} — ${label} ${trend}`;
}

