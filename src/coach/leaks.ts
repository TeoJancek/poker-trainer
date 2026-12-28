/**
 * The leak finder: turns a checkup (+ some training history) into a LeakReport.
 * OWNER: Agent A. Pure functions. Thresholds and weights live in config.ts.
 *
 * ── How it works ───────────────────────────────────────────────────────────────────────────
 *  1. Answers. Two sources:
 *       - the checkup's own answers, weight CHECKUP_WEIGHT (blind test → the most honest signal);
 *       - training answers (trainer, lesson quizzes, Daily Drill leak hands), weight TRAINING_WEIGHT,
 *         but only the FIRST answer to each spot type per session (firstAnswersPerSession), only
 *         from the last TRAINING_WINDOW_DAYS, and only spot types inside the checkup's scope
 *         (a core checkup reports on core spots) at the checkup's stack depth. Checkup and review answers never count as training.
 *     Every answer is re-graded against the CURRENT ranges and annotated with its hand group,
 *     IP/OOP, villain bucket, mistake direction and mistake cost.
 *  2. Slices. Answers are aggregated into slices of fixed shapes (SLICE_SHAPES): spot type, hero,
 *     IP/OOP, hand group and combinations of them. accuracy = weighted credit / weighted hands
 *     (correct 1, mixed ½).
 *  3. Leak rule: weighted hands ≥ MIN_GROUP_HANDS AND accuracy ≤ overall − LEAK_GAP_PP AND at
 *     least one miss. No slice with MIN_GROUP_HANDS hands at all → notEnoughData.
 *  4. Severity: severityScore = gap × avg cost per answer × size factor (config.ts) → Big/Medium/Small.
 *  5. De-duplication (see dedupe()), then the top MAX_LEAKS by severityScore.
 *  6. Strengths: slices with ≥ MIN_GROUP_HANDS hands and accuracy ≥ STRENGTH_MIN_ACCURACY (and ≥
 *     overall), single dimensions preferred, never overlapping a leak.
 *  7. report.slices (numbers rounded to 0.1) keeps: every single-dimension slice (spot type, hero,
 *     IP/OOP, hand group), this report's leaks, the leaks of `previous` reports (if the caller
 *     passes them, so fixedLeaks can judge each earlier leak), and the MAX_STORED_EXTRA_SLICES
 *     largest other slices with ≥ MIN_GROUP_HANDS hands (so a later report can be compared even
 *     without `previous`). That caps a report at roughly 15–20 KB of JSON.
 */
import type { HandClass } from '../poker/cards';
import type { DrillConfig } from '../poker/drill';
import { RESULT_SCORE, grade, type Result } from '../poker/grading';
import { depthOf, type HistoryRecord } from '../poker/history';
import { isInPositionPostflop, type Position } from '../poker/positions';
import { getFrequencies, getRange, type ActionFrequencies } from '../poker/ranges';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { SPOT_TYPE_LABELS, entryRangeSpotId, getSpot, spotTypesAt, spotsAt, type ActionKind, type Spot, type SpotType } from '../poker/spots';
import { checkupSpotTypes } from './checkup';
import {
  CHECKUP_WEIGHT,
  DEDUP_EXPLAINED_SHARE,
  DEDUP_NARROWER_EXTRA_PP,
  FOLDED_RAISE_MULTIPLIER,
  LEAK_GAP_PP,
  MAX_LEAKS,
  MAX_LEAK_EXAMPLES,
  MAX_STORED_EXTRA_SLICES,
  MAX_STRENGTHS,
  MIN_GROUP_HANDS,
  MISTAKE_COST_BASE,
  MIXED_COST_FACTOR,
  SESSION_GAP_MINUTES,
  SEVERITY_BIG,
  SEVERITY_MEDIUM,
  SEVERITY_SIZE_CAP,
  STRENGTH_MIN_ACCURACY,
  TRAINING_WEIGHT,
  TRAINING_WINDOW_DAYS, FIX_MIN_CHECKUP_HANDS, FIX_MIN_IMPROVEMENT_PP, GLOBAL_LEAK_DIRECTION_SHARE, GLOBAL_LEAK_MAX_ACCURACY } from './config';
import { toLocalDate } from './dates';
import { HAND_GROUP_LABELS, handGroup, handsInGroup } from './handGroups';
import { VILLAIN_BUCKET_LABELS, lessonFor, villainBucket } from './meta';
import {
  DIRECTIONS,
  type CheckupRun,
  type CheckupScope,
  type Direction,
  type Leak,
  type LeakExample,
  type LeakReport,
  type ReportComparison,
  type Severity,
  type SliceFilter,
  type SliceStat,
  type Strength,
  type VillainBucket,
} from './types';

// ───────────────────────────── Direction & cost of a single answer ─────────────────────────────

/** fold 0 < check = call 1 < raise 2 < all-in 3. */
const AGGRESSION: Record<ActionKind, number> = { fold: 0, check: 1, call: 1, raise: 2, allin: 3 };

/** The highest-frequency action among the spot's options. Ties → the more aggressive one. */
export function mainAction(spot: Spot, freqs: ActionFrequencies): ActionKind {
  let best = spot.actions[0].kind;
  for (const a of spot.actions) {
    const f = freqs[a.kind];
    if (f > freqs[best] || (f === freqs[best] && AGGRESSION[a.kind] > AGGRESSION[best])) best = a.kind;
  }
  return best;
}

/**
 * undefined when `action` is the main (highest-frequency) play; otherwise which way it missed:
 *  - chose fold, main play continues                          → tooTight
 *  - main play is fold, chose to continue                     → tooLoose, EXCEPT raising/jamming in a
 *    spot that also offers a call (3-bet / squeeze / 4-bet / jam light) → tooAggressive.
 *    (In RFI and cold 4-bet spots raising is the only way in → tooLoose.)
 *  - both continue: chose less aggressive → tooPassive, more aggressive → tooAggressive.
 *    In BB vs limpers check is the passive option (check vs raise → tooPassive, raise vs check → tooAggressive).
 */
export function mistakeDirection(spot: Spot, freqs: ActionFrequencies, action: ActionKind): Direction | undefined {
  const best = Math.max(...spot.actions.map((a) => freqs[a.kind]));
  if (freqs[action] >= best) return undefined; // the main play (or tied with it)
  const main = mainAction(spot, freqs);
  if (action === 'fold') return 'tooTight';
  if (main === 'fold') {
    const offersCall = spot.actions.some((a) => a.kind === 'call');
    return AGGRESSION[action] >= AGGRESSION.raise && offersCall ? 'tooAggressive' : 'tooLoose';
  }
  return AGGRESSION[action] < AGGRESSION[main] ? 'tooPassive' : 'tooAggressive';
}

/**
 * How costly a miss is, 0 … 1.5 (constants in config.ts):
 *  - correct per grading → 0
 *  - gap = (freq[main] − freq[chosen]) / 100
 *  - mistake (chosen 0%): MISTAKE_COST_BASE + (1 − MISTAKE_COST_BASE) × gap  (0.5 … 1)
 *  - mixed (chosen sometimes): MIXED_COST_FACTOR × gap                          (0 … 0.5)
 *  - × FOLDED_RAISE_MULTIPLIER when you folded and the missed main play is a raise / all-in.
 * So folding a hand that should 3-bet (1.5) scores clearly higher than a borderline call/fold.
 */
export function mistakeCost(spot: Spot, freqs: ActionFrequencies, action: ActionKind): number {
  const result = grade(spot, freqs, action);
  if (result === 'correct') return 0;
  const main = mainAction(spot, freqs);
  const gap = Math.max(0, (freqs[main] - freqs[action]) / 100);
  let cost = result === 'mistake' ? MISTAKE_COST_BASE + (1 - MISTAKE_COST_BASE) * gap : MIXED_COST_FACTOR * gap;
  if (action === 'fold' && (main === 'raise' || main === 'allin')) cost *= FOLDED_RAISE_MULTIPLIER;
  return cost;
}

// ───────────────────────────── Training answers ─────────────────────────────

/**
 * Training answers for the leak finder: only the FIRST answer to each spot type in each session
 * (sessions split at gaps > SESSION_GAP_MINUTES between consecutive answers of ANY source, in ts
 * order), within TRAINING_WINDOW_DAYS before `now`, excluding checkup and review answers, at one stack depth.
 * Returned in time order.
 */
export function firstAnswersPerSession(history: readonly HistoryRecord[], now: number, stack: Depth = DEFAULT_DEPTH): HistoryRecord[] {
  const sorted = [...history].sort((a, b) => a.ts - b.ts);
  const cutoff = now - TRAINING_WINDOW_DAYS * 86_400_000;
  const gap = SESSION_GAP_MINUTES * 60_000;
  const out: HistoryRecord[] = [];
  let seen = new Set<SpotType>();
  let lastTs: number | undefined;
  for (const r of sorted) {
    if (lastTs !== undefined && r.ts - lastTs > gap) seen = new Set();
    lastTs = r.ts;
    if (r.source === 'checkup' || r.source === 'review' || depthOf(r) !== stack) continue;
    if (r.ts < cutoff || r.ts > now) continue;
    if (seen.has(r.spotType)) continue;
    seen.add(r.spotType);
    out.push(r);
  }
  return out;
}

// ───────────────────────────── Slices ─────────────────────────────

export const sliceKey = (filter: SliceFilter): string =>
  Object.entries(filter)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('|');

type Dim = keyof SliceFilter;

/**
 * The slice shapes the leak finder evaluates. Order = preference when two shapes describe exactly
 * the same answers (e.g. "hero = BB" and "BB Defense" in a core checkup → the spot type wins).
 */
export const SLICE_SHAPES: readonly (readonly Dim[])[] = [
  ['spotType'],
  ['handGroup'],
  ['hero'],
  ['inPosition'],
  ['spotType', 'handGroup'],
  ['spotType', 'villainBucket'],
  ['spotType', 'hero'],
  ['spotType', 'villainBucket', 'handGroup'],
  ['hero', 'handGroup'],
];

const dims = (f: SliceFilter): Dim[] => (Object.keys(f) as Dim[]).filter((k) => f[k] !== undefined);

/** a ⊂ b as filters: every condition of a is also in b (b is narrower or equal). */
const filterContains = (a: SliceFilter, b: SliceFilter): boolean => dims(a).every((k) => b[k] === a[k]);

const HERO_WHERE: Record<Position, string> = {
  UTG: 'from UTG',
  HJ: 'in the hijack',
  CO: 'in the cutoff',
  BTN: 'on the button',
  SB: 'in the small blind',
  BB: 'in the big blind',
};

/** What villain did, per spot type ("opens", "3-bets", …) — for "vs late-position opens". */
const VILLAIN_NOUN: Record<SpotType, string> = {
  RFI: 'opens',
  vsOpen: 'opens',
  bbDefense: 'opens',
  vs3bet: '3-bets',
  vsLimp: 'limps',
  bbVsLimp: 'limps',
  squeeze: 'opens',
  vs4bet: '4-bets',
  cold4bet: '3-bets',
  vsAllin: 'all-ins',
};
const SHORT_BUCKET: Record<VillainBucket, string> = { early: 'early', late: 'late', blind: 'SB' };

/** The situation without a villain bucket, as a trailing phrase. */
const SITUATION: Record<SpotType, string> = {
  RFI: "when it's folded to you",
  vsOpen: 'facing an open',
  bbDefense: 'vs an open',
  vs3bet: 'facing a 3-bet',
  vsLimp: 'vs limpers',
  bbVsLimp: 'vs limpers',
  squeeze: 'facing an open and a call',
  vs4bet: 'facing a 4-bet',
  cold4bet: 'facing an open and a 3-bet',
  vsAllin: 'facing an all-in',
};

/** Short human label, e.g. "Suited kings & queens · BB Defense vs late opens". */
export function sliceLabel(filter: SliceFilter): string {
  const parts: string[] = [];
  if (filter.handGroup) parts.push(HAND_GROUP_LABELS[filter.handGroup].label);
  if (filter.spotType) {
    const label = SPOT_TYPE_LABELS[filter.spotType];
    if (filter.villainBucket) {
      // "BB Defense vs late opens", "vs late 3-bets" (vs-types: the label would repeat "vs").
      const vs = `vs ${SHORT_BUCKET[filter.villainBucket]} ${VILLAIN_NOUN[filter.spotType]}`;
      parts.push(filter.spotType === 'bbVsLimp' ? `BB ${vs}` : label.startsWith('vs ') ? vs : `${label} ${vs}`);
    } else parts.push(label);
  } else if (filter.villainBucket) parts.push(`vs ${SHORT_BUCKET[filter.villainBucket]} position`);
  const bbOnly = filter.spotType === 'bbDefense' || filter.spotType === 'bbVsLimp';
  if (filter.hero && !bbOnly) parts.push(filter.spotType ? filter.hero : `${filter.hero} (all spots)`);
  if (filter.inPosition !== undefined) parts.push(filter.inPosition ? 'In position' : 'Out of position');
  return parts.length ? parts.join(' · ') : 'All hands';
}

/** Where/when phrase for sentences, e.g. "in the BB vs late-position opens", "on the button". */
function contextPhrase(f: SliceFilter): string {
  const parts: string[] = [];
  const bbOnly = f.spotType === 'bbDefense' || f.spotType === 'bbVsLimp';
  if (bbOnly) parts.push('in the BB');
  else if (f.hero) parts.push(HERO_WHERE[f.hero]);
  if (f.spotType) {
    if (f.villainBucket) parts.push(`vs ${VILLAIN_BUCKET_LABELS[f.villainBucket]} ${VILLAIN_NOUN[f.spotType]}`);
    else parts.push(SITUATION[f.spotType]);
  } else if (f.villainBucket) parts.push(`vs ${VILLAIN_BUCKET_LABELS[f.villainBucket]} players`);
  if (f.inPosition !== undefined) parts.push(f.inPosition ? 'in position' : 'out of position');
  return parts.join(' ');
}

/** The raise word per spot type: verb ("3-bet") and gerund ("3-betting"). */
const RAISE_WORDS: Record<SpotType, [string, string]> = {
  RFI: ['open', 'opening'],
  vsOpen: ['3-bet', '3-betting'],
  bbDefense: ['3-bet', '3-betting'],
  vs3bet: ['4-bet', '4-betting'],
  vsLimp: ['iso-raise', 'iso-raising'],
  bbVsLimp: ['raise', 'raising'],
  squeeze: ['squeeze', 'squeezing'],
  vs4bet: ['jam', 'going all-in'],
  cold4bet: ['cold 4-bet', 'cold 4-betting'],
  vsAllin: ['go all-in with', 'going all-in'],
};

const join = (...parts: (string | undefined)[]) => parts.filter((p) => p && p.length).join(' ');

/**
 * The leak as a lower-case clause, e.g. "you fold suited kings and queens in the BB vs
 * late-position opens too often". direction undefined → misses go several ways ("you misplay …").
 */
function leakClause(f: SliceFilter, direction: Direction | undefined, stack: Depth = DEFAULT_DEPTH): string {
  const hands = f.handGroup ? HAND_GROUP_LABELS[f.handGroup].plural : undefined;
  const ctx = contextPhrase(f);
  // With 15bb or less a raise is mostly all-in, so the sentence doesn't name a size.
  const [raiseVerb, raising] = f.spotType && !(stack <= 25 && f.spotType !== 'RFI') ? RAISE_WORDS[f.spotType] : ['raise', 'raising'];
  switch (direction) {
    case undefined:
      return hands ? join('you misplay', hands, ctx) : join('you make too many mistakes', ctx);
    case 'tooTight':
      if (f.spotType === 'RFI') return join('you fold', hands ?? 'too many hands', ctx.replace(" when it's folded to you", ''), stack === 10 ? 'instead of going all-in' : 'instead of opening');
      return hands ? join('you fold', hands, ctx, 'too often') : join('you fold too often', ctx);
    case 'tooLoose':
      if (f.spotType === 'RFI') return hands ? join('you open', hands, ctx.replace(" when it's folded to you", ''), 'too often') : join('you open too many hands', ctx.replace(" when it's folded to you", ''));
      if (f.spotType === 'cold4bet') return join('you cold 4-bet', hands ?? 'too many hands', ctx.replace(' facing an open and a 3-bet', ''), hands && 'too often');
      if (f.spotType === 'vsLimp') return join('you overlimp', hands ?? 'too many hands', ctx, hands && 'too often');
      if (f.spotType === 'vsAllin') return join('you call', hands ? `with ${hands}` : 'too often', ctx, hands && 'too often');
      return hands ? join('you play', hands, ctx, 'too often') : join('you play too many hands', ctx);
    case 'tooPassive': {
      const passive = f.spotType === 'bbVsLimp' ? 'you check' : f.spotType === 'vsLimp' ? 'you overlimp' : 'you just call';
      return hands ? join(passive, `instead of ${raising} with`, hands, ctx) : join(passive, `instead of ${raising}`, ctx);
    }
    case 'tooAggressive':
      return hands ? join('you', raiseVerb, hands, ctx, 'too often') : join('you', raiseVerb, 'too often', ctx);
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Spots that match a filter's spot-side conditions (type, hero, villain bucket, IP/OOP). */
function spotsMatching(filter: SliceFilter, stack: Depth): Spot[] {
  return spotsAt(stack).filter(
    (s) =>
      (filter.spotType === undefined || s.type === filter.spotType) &&
      (filter.hero === undefined || s.hero === filter.hero) &&
      (filter.villainBucket === undefined || villainBucket(s.villain) === filter.villainBucket) &&
      (filter.inPosition === undefined || (s.villain !== undefined && isInPositionPostflop(s.hero, s.villain) === filter.inPosition)),
  );
}

/** Can `hand` be dealt in `spot` (vs 3-bet / 4-bet: only hands hero opened / 3-bet)? */
function dealable(spot: Spot, hand: HandClass): boolean {
  const entry = entryRangeSpotId(spot);
  return !entry || getRange(entry)[hand].raise > 0;
}

/**
 * The "Fix it" drill for a slice: its spots, restricted to its hand group. With a checkup scope,
 * only spot types that checkup covers (a Core checkup's "Big pairs" leak drills big pairs in RFI,
 * vs Open, BB Defense and vs 3-bet — not cold 4-bets).
 */
export function drillForSlice(filter: SliceFilter, scope?: CheckupScope, stack: Depth = DEFAULT_DEPTH): DrillConfig {
  const scopeTypes = scope ? checkupSpotTypes(scope, stack) : spotTypesAt(stack);
  const spotSide = filter.spotType !== undefined || filter.hero !== undefined || filter.villainBucket !== undefined || filter.inPosition !== undefined;
  const spots = (spotSide ? spotsMatching(filter, stack) : [...spotsAt(stack)]).filter((s) => scopeTypes.includes(s.type));
  const drill: DrillConfig = {
    spotTypes: filter.spotType ? [filter.spotType] : spotSide ? [...new Set(spots.map((s) => s.type))] : [...scopeTypes],
    positions: filter.hero ? [filter.hero] : [],
    ...(stack === DEFAULT_DEPTH ? {} : { stack }),
    label: `Fix: ${sliceLabel(filter)}`,
  };
  if (drill.spotTypes.length === 0) drill.spotTypes = spotTypesAt(stack);
  if (spotSide && spots.length) drill.spotIds = spots.map((s) => s.id);
  if (filter.handGroup) {
    const hands = handsInGroup(filter.handGroup).filter((h) => spots.some((s) => dealable(s, h)));
    if (hands.length) drill.hands = hands; // none dealable (can't happen for a real leak) → just the spots
  }
  return drill;
}

// ───────────────────────────── Analysis ─────────────────────────────

export interface AnalyzeInput {
  /** The finished checkup (every hand answered). */
  run: CheckupRun;
  /** Full answer history (the checkup's own answers are recognised by source "checkup" and skipped). */
  history: readonly HistoryRecord[];
  now: number;
  /** Defaults to `report-${run.id}`. */
  id?: string;
  /**
   * Optional: earlier reports at the same depth (normally just the latest one). Their leaks' slices are always stored
   * in this report's `slices`, so fixedLeaks(previous, thisReport) can judge every earlier leak.
   */
  previous?: readonly LeakReport[];
}

/** One answer, re-graded and annotated. */
interface Answer {
  source: 'checkup' | 'training';
  weight: number;
  spot: Spot;
  hand: HandClass;
  action: ActionKind;
  result: Result;
  credit: number;
  ts: number;
  values: SliceFilter;
  direction?: Direction;
  cost: number;
}

function annotate(spot: Spot, hand: HandClass, action: ActionKind, ts: number, source: Answer['source']): Answer | undefined {
  let freqs: ActionFrequencies;
  try {
    freqs = getFrequencies(spot.id, hand);
  } catch {
    return undefined;
  }
  if (!freqs) return undefined;
  const result = grade(spot, freqs, action);
  return {
    source,
    weight: source === 'checkup' ? CHECKUP_WEIGHT : TRAINING_WEIGHT,
    spot,
    hand,
    action,
    result,
    credit: RESULT_SCORE[result],
    ts,
    values: {
      spotType: spot.type,
      hero: spot.hero,
      inPosition: spot.type === 'RFI' || !spot.villain ? undefined : isInPositionPostflop(spot.hero, spot.villain),
      villainBucket: villainBucket(spot.villain),
      handGroup: handGroup(hand),
    },
    direction: result === 'correct' ? undefined : mistakeDirection(spot, freqs, action),
    cost: mistakeCost(spot, freqs, action),
  };
}

interface Slice extends SliceStat {
  shape: number;
  /** Indices into the answer list. */
  members: number[];
  /** Weighted missed mass (hands − score). */
  miss: number;
}

const emptyDirections = (): Record<Direction, number> => ({ tooTight: 0, tooLoose: 0, tooPassive: 0, tooAggressive: 0 });

function buildSlices(answers: readonly Answer[]): Slice[] {
  const map = new Map<string, Slice>();
  answers.forEach((a, i) => {
    SLICE_SHAPES.forEach((shape, shapeIdx) => {
      if (shape.some((d) => a.values[d] === undefined)) return;
      const filter: SliceFilter = {};
      for (const d of shape) (filter as Record<Dim, unknown>)[d] = a.values[d];
      const key = sliceKey(filter);
      let s = map.get(key);
      if (!s) {
        s = { key, filter, hands: 0, checkupHands: 0, trainingHands: 0, score: 0, accuracy: 0, directions: emptyDirections(), cost: 0, shape: shapeIdx, members: [], miss: 0 };
        map.set(key, s);
      }
      s.hands += a.weight;
      if (a.source === 'checkup') s.checkupHands++;
      else s.trainingHands++;
      s.score += a.weight * a.credit;
      if (a.direction) s.directions[a.direction] += a.weight * (1 - a.credit);
      s.cost += a.weight * a.cost;
      s.members.push(i);
    });
  });
  const slices = [...map.values()];
  for (const s of slices) {
    s.accuracy = s.hands > 0 ? (s.score / s.hands) * 100 : 0;
    s.miss = s.hands - s.score;
  }
  return slices;
}

/** severityScore = gap × avg cost per answer × min(SEVERITY_SIZE_CAP, √(hands / MIN_GROUP_HANDS)). */
export function severityScore(gap: number, cost: number, hands: number): number {
  if (hands <= 0) return 0;
  const size = Math.min(SEVERITY_SIZE_CAP, Math.sqrt(hands / MIN_GROUP_HANDS));
  return gap * (cost / hands) * size;
}

export function severityOf(score: number): Severity {
  return score >= SEVERITY_BIG ? 'big' : score >= SEVERITY_MEDIUM ? 'medium' : 'small';
}

/** Is this slice a leak by the rule (enough hands, far enough below overall, has misses)? */
export function isLeakSlice(s: Pick<SliceStat, 'hands' | 'accuracy' | 'score'>, overall: number): boolean {
  return s.hands >= MIN_GROUP_HANDS - 1e-9 && s.accuracy <= overall - LEAK_GAP_PP + 1e-9 && s.hands - s.score > 1e-9;
}

/**
 * De-duplication of flagged slices (sorted by severity, worst first). Membership is by the actual
 * answers, so "hero = BB" and "BB Defense" (identical in a core checkup) count as the same slice.
 *  1. Identical answer sets → keep the preferred shape only (SLICE_SHAPES order).
 *  2. A broader leak is dropped when a narrower flagged slice inside it accounts for
 *     ≥ DEDUP_EXPLAINED_SHARE of its missed mass ("BB Defense" → "Suited kings · BB Defense").
 *  3. A narrower leak is dropped when it isn't ≥ DEDUP_NARROWER_EXTRA_PP worse than a kept,
 *     flagged parent (it adds nothing to the parent).
 *  4. Partial overlaps: walking worst-first, a leak is dropped when ≥ DEDUP_EXPLAINED_SHARE of
 *     its missed mass is shared with a leak already kept.
 */
function dedupe(flagged: Slice[], answers: readonly Answer[]): Slice[] {
  const sets = new Map(flagged.map((s) => [s.key, new Set(s.members)]));
  const within = (inner: Slice, outer: Slice) => {
    const o = sets.get(outer.key)!;
    return inner.members.every((m) => o.has(m));
  };
  const sharedMiss = (a: Slice, b: Slice) => {
    const bs = sets.get(b.key)!;
    return a.members.reduce((sum, m) => (bs.has(m) ? sum + answers[m].weight * (1 - answers[m].credit) : sum), 0);
  };
  const dropped = new Set<string>();
  // 1. identical answer sets
  for (const a of flagged) {
    for (const b of flagged) {
      if (a === b || dropped.has(a.key) || dropped.has(b.key)) continue;
      if (a.members.length === b.members.length && within(a, b)) dropped.add(a.shape <= b.shape ? b.key : a.key);
    }
  }
  const alive = () => flagged.filter((s) => !dropped.has(s.key));
  // 2. broad explained by a narrower flagged slice
  const explained = new Set<string>();
  for (const broad of alive()) {
    for (const narrow of alive()) {
      if (narrow === broad || narrow.members.length >= broad.members.length || !within(narrow, broad)) continue;
      if (narrow.miss >= DEDUP_EXPLAINED_SHARE * broad.miss - 1e-9) explained.add(broad.key);
    }
  }
  explained.forEach((k) => dropped.add(k));
  // 3. narrower not meaningfully worse than a kept parent
  const narrowDrop = new Set<string>();
  for (const narrow of alive()) {
    for (const parent of alive()) {
      if (parent === narrow || narrow.members.length >= parent.members.length || !within(narrow, parent)) continue;
      if (narrow.accuracy > parent.accuracy - DEDUP_NARROWER_EXTRA_PP) narrowDrop.add(narrow.key);
    }
  }
  narrowDrop.forEach((k) => dropped.add(k));
  // 4. partial overlaps, worst first
  const kept: Slice[] = [];
  for (const s of alive()) {
    const overlaps = kept.some((k) => !within(s, k) && !within(k, s) && sharedMiss(s, k) >= DEDUP_EXPLAINED_SHARE * s.miss - 1e-9);
    if (!overlaps) kept.push(s);
  }
  return kept;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

function publicSlice(s: Slice): SliceStat {
  const directions = emptyDirections();
  for (const d of DIRECTIONS) directions[d] = r1(s.directions[d]);
  return {
    key: s.key,
    filter: { ...s.filter },
    hands: r1(s.hands),
    checkupHands: s.checkupHands,
    trainingHands: s.trainingHands,
    score: r1(s.score),
    accuracy: r1(s.accuracy),
    directions,
    cost: Math.round(s.cost * 100) / 100,
  };
}

/** The direction with the largest missed mass (ties → DIRECTIONS order). */
function dominantDirection(d: Record<Direction, number>): Direction {
  let best: Direction = DIRECTIONS[0];
  for (const k of DIRECTIONS) if (d[k] > d[best]) best = k;
  return best;
}

/** No direction holds at least half of the missed mass → the sentence says "you misplay" instead. */
function mixedDirections(d: Record<Direction, number>): boolean {
  const total = DIRECTIONS.reduce((sum, k) => sum + d[k], 0);
  return total > 0 && d[dominantDirection(d)] < 0.5 * total - 1e-9;
}

/**
 * Up to MAX_LEAK_EXAMPLES distinct missed hands: checkup misses first, then (within a source) the
 * misses in the leak's dominant direction, costliest first.
 */
function examplesFor(s: Slice, answers: readonly Answer[], direction: Direction): LeakExample[] {
  // Misses in the leak's own direction first (a "too loose" leak shouldn't show a passive call), then checkup before training.
  const rank = (a: Answer) => (a.direction === direction ? 0 : 2) + (a.source === 'checkup' ? 0 : 1);
  const misses = s.members
    .map((i) => answers[i])
    .filter((a) => a.result !== 'correct')
    .sort((a, b) => rank(a) - rank(b) || b.cost - a.cost || a.ts - b.ts);
  const out: LeakExample[] = [];
  const hands = new Set<HandClass>();
  for (const a of misses) {
    if (hands.has(a.hand)) continue;
    hands.add(a.hand);
    out.push({ spotId: a.spot.id, hand: a.hand, action: a.action, result: a.result });
    if (out.length >= MAX_LEAK_EXAMPLES) break;
  }
  return out;
}

/** What a checkup covers. */
interface Range {
  scope: CheckupScope;
  stack: Depth;
}

function toLeak(s: Slice, overall: number, answers: readonly Answer[], { scope, stack }: Range, gapOverride?: number): Leak {
  const gap = gapOverride ?? overall - s.accuracy;
  const mixed = mixedDirections(s.directions);
  const severityScoreValue = severityScore(gap, s.cost, s.hands);
  const direction = dominantDirection(s.directions);
  const hands = Math.round(s.hands);
  const correctCount = Math.round(s.score);
  const examples = examplesFor(s, answers, direction);
  // A hand-group or position leak has no spot type: link the lesson of the spot type you missed most.
  const lessonType = s.filter.spotType ?? mostCommon(examples.map((e) => getSpot(e.spotId)?.type));
  return {
    id: s.key,
    filter: { ...s.filter },
    severity: severityOf(severityScoreValue),
    severityScore: Math.round(severityScoreValue * 100) / 100,
    direction,
    ...(mixed ? { mixed } : {}),
    title: dims(s.filter).length ? sliceLabel(s.filter) : 'Across the board',
    sentence: `${capitalize(leakClause(s.filter, mixed ? undefined : direction, stack))}${dims(s.filter).length ? '' : ' across the board'} — ${correctCount} of ${hands} correct.`,
    hands: r1(s.hands),
    accuracy: r1(s.accuracy),
    gap: r1(gap),
    correctCount,
    examples,
    drill: drillForSlice(s.filter, scope, stack),
    lessonId: lessonFor(lessonType, stack),
  };
}

function strengthSentence(f: SliceFilter, accuracy: number, hands: number): string {
  const tail = `— ${Math.round(accuracy)}% over ${Math.round(hands)} hands.`;
  const d = dims(f);
  if (d.length === 1 && f.spotType) return `You handle ${SPOT_TYPE_LABELS[f.spotType]} spots very well ${tail}`;
  if (d.length === 1 && f.hero) return `You play very well ${HERO_WHERE[f.hero]} ${tail}`;
  const ctx = contextPhrase(f);
  if (f.handGroup) return `${join('You play', HAND_GROUP_LABELS[f.handGroup].plural, 'very well', ctx)} ${tail}`;
  return `${join('You play very well', ctx)} ${tail}`;
}

const related = (a: SliceFilter, b: SliceFilter) => filterContains(a, b) || filterContains(b, a);

function pickStrengths(slices: readonly Slice[], overall: number, leaks: readonly Leak[]): Strength[] {
  const eligible = slices
    .filter((s) => s.hands >= MIN_GROUP_HANDS - 1e-9 && s.accuracy >= STRENGTH_MIN_ACCURACY && s.accuracy >= overall && dims(s.filter).length <= 2 && s.filter.inPosition === undefined)
    .sort((a, b) => dims(a.filter).length - dims(b.filter).length || b.accuracy - a.accuracy || b.hands - a.hands || a.shape - b.shape);
  const out: Strength[] = [];
  const chosen: Slice[] = [];
  for (const s of eligible) {
    if (leaks.some((l) => related(l.filter, s.filter))) continue;
    if (chosen.some((c) => related(c.filter, s.filter) || (c.members.length === s.members.length && c.members.every((m, i) => m === s.members[i])))) continue;
    chosen.push(s);
    out.push({ id: s.key, filter: { ...s.filter }, title: sliceLabel(s.filter), sentence: strengthSentence(s.filter, s.accuracy, s.hands), hands: r1(s.hands), accuracy: r1(s.accuracy) });
    if (out.length >= MAX_STRENGTHS) break;
  }
  // Best first.
  return out.sort((a, b) => b.accuracy - a.accuracy || b.hands - a.hands);
}

function verdictFor(score: number, leaks: readonly Leak[], notEnoughData: boolean): string {
  if (notEnoughData) return 'Not enough data yet for reliable leaks.';
  if (leaks.length === 0) {
    return score >= 80
      ? 'Very clean checkup — no leaks found.'
      : 'No single leak stands out — your misses are spread out, so keep training across all spots.';
  }
  const quality = score >= 85 ? 'Strong overall' : score >= 70 ? 'Solid overall' : score >= 55 ? 'A decent base' : 'Plenty to work on';
  const top = leaks[0];
  const clause = top.sentence.replace(/ — \d+ of \d+ correct\.$/, '');
  const lower = clause.charAt(0).toLowerCase() + clause.slice(1);
  if (leaks.length === 1) return `${quality} — one ${top.severity} leak: ${lower}.`;
  return `${quality} — ${leaks.length} leaks to fix, the biggest: ${lower}.`;
}

export function analyzeLeaks({ run, history, now, id, previous = [] }: AnalyzeInput): LeakReport {
  const answers: Answer[] = [];
  // Checkup answers (blind).
  run.answers.forEach((ans, i) => {
    const item = run.items[i];
    const spot = item && getSpot(item.spotId);
    if (!spot) return;
    const a = annotate(spot, item.hand, ans.action, ans.ts, 'checkup');
    if (a) answers.push(a);
  });
  const checkupAnswers = answers.length;
  const checkupCredit = answers.reduce((sum, a) => sum + a.credit, 0);
  // Training answers (second source), restricted to the checkup's scope.
  const stack = depthOf(run);
  const range: Range = { scope: run.scope, stack };
  const scopeTypes = new Set(checkupSpotTypes(run.scope, stack));
  let trainingHands = 0;
  for (const r of firstAnswersPerSession(history, now, stack)) {
    if (!scopeTypes.has(r.spotType)) continue;
    const spot = getSpot(r.spotId);
    if (!spot) continue;
    const a = annotate(spot, r.hand, r.action, r.ts, 'training');
    if (a) {
      answers.push(a);
      trainingHands++;
    }
  }

  const totalWeight = answers.reduce((sum, a) => sum + a.weight, 0);
  const totalScore = answers.reduce((sum, a) => sum + a.weight * a.credit, 0);
  const overall = totalWeight > 0 ? (totalScore / totalWeight) * 100 : 0;
  const score = checkupAnswers > 0 ? Math.round((checkupCredit / checkupAnswers) * 100) : 0;

  const slices = buildSlices(answers);
  const notEnoughData = !slices.some((s) => s.hands >= MIN_GROUP_HANDS - 1e-9);

  const flagged = notEnoughData
    ? []
    : slices
        .filter((s) => isLeakSlice(s, overall))
        .sort((a, b) => severityScore(overall - b.accuracy, b.cost, b.hands) - severityScore(overall - a.accuracy, a.cost, a.hands) || a.shape - b.shape || a.key.localeCompare(b.key));
  const leaks = dedupe(flagged, answers)
    .map((s) => toLeak(s, overall, answers, range))
    .sort((a, b) => b.severityScore - a.severityScore)
    .slice(0, MAX_LEAKS);
  const global = notEnoughData ? undefined : overallLeak(answers, score, leaks, range);
  if (global) {
    leaks.push(global);
    leaks.sort((a, b) => b.severityScore - a.severityScore);
    if (leaks.length > MAX_LEAKS) leaks.length = MAX_LEAKS;
  }
  const strengths = notEnoughData ? [] : pickStrengths(slices, overall, leaks);

  // Stored slices: every single-dimension slice, this report's leaks, earlier reports' leaks, and
  // the MAX_STORED_EXTRA_SLICES biggest other slices with ≥ MIN_GROUP_HANDS hands.
  const mustKeep = new Set([...leaks.map((l) => l.id), ...previous.flatMap((r) => r.leaks.map((l) => l.id))]);
  const keep = new Set(slices.filter((s) => dims(s.filter).length === 1 || mustKeep.has(s.key)).map((s) => s.key));
  slices
    .filter((s) => !keep.has(s.key) && s.hands >= MIN_GROUP_HANDS - 1e-9)
    .sort((a, b) => b.hands - a.hands || a.shape - b.shape || a.key.localeCompare(b.key))
    .slice(0, MAX_STORED_EXTRA_SLICES)
    .forEach((s) => keep.add(s.key));
  const stored = slices
    .filter((s) => keep.has(s.key))
    .sort((a, b) => a.shape - b.shape || a.key.localeCompare(b.key))
    .map(publicSlice);

  return {
    id: id ?? `report-${run.id}`,
    createdAt: now,
    date: toLocalDate(now),
    checkupId: run.id,
    kind: run.kind,
    scope: run.scope,
    ...(run.stack ? { stack: run.stack } : {}),
    reliability: run.kind === 'quick' ? 'low' : 'normal',
    checkupHands: checkupAnswers,
    score,
    overallAccuracy: r1(overall),
    trainingHands,
    verdict: verdictFor(score, leaks, notEnoughData),
    leaks,
    strengths,
    notEnoughData,
    slices: stored,
  };
}

/**
 * The overall leak (see GLOBAL_LEAK_* in config.ts): a poor checkup whose misses mostly go one way.
 * Uses the checkup's own score (not the training-weighted overall), so a bad test can't hide.
 */
function overallLeak(answers: readonly Answer[], score: number, leaks: readonly Leak[], range: Range): Leak | undefined {
  if (score >= GLOBAL_LEAK_MAX_ACCURACY) return undefined;
  const all: Slice = { key: '', filter: {}, hands: 0, checkupHands: 0, trainingHands: 0, score: 0, accuracy: 0, directions: emptyDirections(), cost: 0, shape: -1, members: [], miss: 0 };
  answers.forEach((a, i) => {
    all.hands += a.weight;
    if (a.source === 'checkup') all.checkupHands++;
    else all.trainingHands++;
    all.score += a.weight * a.credit;
    if (a.direction) all.directions[a.direction] += a.weight * (1 - a.credit);
    all.cost += a.weight * a.cost;
    all.members.push(i);
  });
  all.accuracy = all.hands > 0 ? (all.score / all.hands) * 100 : 0;
  all.miss = all.hands - all.score;
  const total = DIRECTIONS.reduce((sum, d) => sum + all.directions[d], 0);
  const direction = dominantDirection(all.directions);
  if (total <= 0 || all.directions[direction] < GLOBAL_LEAK_DIRECTION_SHARE * total) return undefined;
  if (leaks.some((l) => !l.mixed && l.direction === direction)) return undefined;
  return toLeak(all, all.accuracy, answers, range, STRENGTH_MIN_ACCURACY - all.accuracy);
}

// ───────────────────────────── Comparing reports ─────────────────────────────

/** The newest report before position `index` (default: the end) about the same stack depth: only those can be compared. */
export function previousReport(reports: readonly LeakReport[], stack: Depth, index = reports.length): LeakReport | undefined {
  for (let i = index - 1; i >= 0; i--) if (depthOf(reports[i]) === stack) return reports[i];
  return undefined;
}

/** Slices present in both reports with enough hands, biggest change first (spot types first). */
export function compareReports(prev: LeakReport, curr: LeakReport): ReportComparison[] {
  const out: (ReportComparison & { order: number })[] = [];
  for (const [order, dim] of (['spotType', 'hero'] as const).entries()) {
    for (const a of prev.slices) {
      const d = dims(a.filter);
      if (d.length !== 1 || d[0] !== dim || a.hands < MIN_GROUP_HANDS) continue;
      const b = curr.slices.find((s) => s.key === a.key);
      if (!b || b.hands < MIN_GROUP_HANDS) continue;
      const before = Math.round(a.accuracy);
      const after = Math.round(b.accuracy);
      const label = dim === 'spotType' ? SPOT_TYPE_LABELS[a.filter.spotType!] : a.filter.hero!;
      // "BB" and "BB Defense" are the same answers in a core checkup: skip a hero row that matches a spot-type row.
      const same = (x: SliceStat, y: SliceStat) => Math.abs(x.hands - y.hands) < 1e-6 && Math.abs(x.score - y.score) < 1e-6;
      if (dim === 'hero' && out.some((o) => o.order === 0 && same(prev.slices.find((p) => p.key === o.key)!, a) && same(curr.slices.find((c) => c.key === o.key)!, b))) continue;
      out.push({ key: a.key, label, before, after, delta: after - before, order });
    }
  }
  return out
    .sort((x, y) => x.order - y.order || Math.abs(y.delta) - Math.abs(x.delta) || x.key.localeCompare(y.key))
    .map(({ order: _order, ...c }) => c);
}

/**
 * Leak ids flagged in `prev` that `curr` no longer flags although it has enough data for that slice:
 * curr.slices has the key with ≥ MIN_GROUP_HANDS hands, the slice no longer meets the leak rule
 * against curr's overall accuracy, and curr reports no leak on the same or a related (narrower /
 * broader) slice — a leak that was only re-labelled by de-duplication isn't "fixed".
 */
export function fixedLeaks(prev: LeakReport, curr: LeakReport): string[] {
  // A Quick (low-reliability) checkup can't certify a fix (see FIX_* in config.ts).
  if (curr.reliability === 'low') return [];
  return prev.leaks
    .filter((leak) => {
      if (leak.id === '') return curr.score >= GLOBAL_LEAK_MAX_ACCURACY && curr.score >= prev.score + FIX_MIN_IMPROVEMENT_PP && !curr.leaks.some((l) => l.id === '');
      if (curr.leaks.some((l) => l.id === leak.id || related(l.filter, leak.filter))) return false;
      const s = curr.slices.find((x) => x.key === leak.id);
      if (!s || s.hands < MIN_GROUP_HANDS || s.checkupHands < FIX_MIN_CHECKUP_HANDS) return false;
      if (s.accuracy < leak.accuracy + FIX_MIN_IMPROVEMENT_PP) return false;
      return !isLeakSlice(s, curr.overallAccuracy);
    })
    .map((l) => l.id);
}

function mostCommon<T>(items: (T | undefined)[]): T | undefined {
  const counts = new Map<T, number>();
  for (const it of items) if (it !== undefined) counts.set(it, (counts.get(it) ?? 0) + 1);
  let best: T | undefined;
  for (const [k, n] of counts) if (best === undefined || n > counts.get(best)!) best = k;
  return best;
}
