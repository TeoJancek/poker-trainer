/**
 * Postflop leak finder: looks for situations where the saved answers are clearly worse than the rest.
 *
 *  1. Answers: the last WINDOW_DAYS days, at most the latest WINDOW_ANSWERS. Review-deck answers don't count
 *     (you had already seen those). Good = 1, OK = ½, mistake = 0.
 *  2. Slices: street × facing a bet or not, drill, hand group, hand group × facing.
 *  3. A slice is a leak with ≥ MIN_ANSWERS answers and accuracy under LOW_ACCURACY, or at least GAP_PP points
 *     below the player's overall postflop accuracy.
 *  4. Direction: the kind of miss that costs most in the slice (`missDirection`).
 *  5. Overlaps: a broad slice goes when a narrower leak holds most of its misses; after that the more severe one stays.
 */
import { RESULT_SCORE } from '../poker/grading';
import { parseScenario, situationOf } from './scenario';
import {
  POSTFLOP_DRILLS,
  POSTFLOP_GROUPS,
  POSTFLOP_GROUP_LABELS,
  POSTFLOP_LESSON_IDS,
  type PostflopChoice,
  type PostflopDirection,
  type PostflopDrill,
  type PostflopDrillConfig,
  type PostflopGroup,
  type PostflopLeak,
  type PostflopRecord,
  type PostflopStreet,
} from './types';

export const WINDOW_DAYS = 30;
export const WINDOW_ANSWERS = 300;
export const MIN_ANSWERS = 8;
export const LOW_ACCURACY = 60;
export const GAP_PP = 15;
export const MAX_POSTFLOP_LEAKS = 4;
const MAX_EXAMPLES = 3;
/** Two leaks are the same story when this share of the misses is shared. */
const SAME_MISSES = 0.6;
/** Severity = points below TARGET × size factor (8 answers 1, 32 or more 2). */
const TARGET = 80;
const SEVERITY_BIG = 35;
const SEVERITY_MEDIUM = 20;

// ───────────── One answer ─────────────

type Kind = 'fold' | 'passive' | 'aggressive';
const kindOf = (c: PostflopChoice): Kind => (c === 'fold' ? 'fold' : c === 'check' || c === 'call' ? 'passive' : 'aggressive');

/** Which way an answer missed the best option, or undefined when it was the best kind and size. */
export function missDirection(choice: PostflopChoice, best: PostflopChoice): PostflopDirection | undefined {
  if (choice === best) return undefined;
  const mine = kindOf(choice);
  const right = kindOf(best);
  if (mine === 'fold') return 'overFold';
  if (mine === 'passive') return right === 'fold' ? 'overCall' : right === 'aggressive' ? 'tooPassive' : undefined;
  return right === 'aggressive' ? 'wrongSize' : 'tooAggressive';
}

interface Slice {
  street?: PostflopStreet;
  drill?: PostflopDrill;
  group?: PostflopGroup;
  facing?: boolean;
}

interface Answer {
  record: PostflopRecord;
  credit: number;
  direction?: PostflopDirection;
  values: Required<Slice>;
}

function readAnswer(record: PostflopRecord): Answer | undefined {
  const scenario = parseScenario(record.scenarioId);
  if (!scenario) return undefined;
  const { street, toCall } = situationOf(scenario);
  return {
    record,
    credit: RESULT_SCORE[record.result],
    direction: record.result === 'correct' ? undefined : missDirection(record.choice, record.best),
    values: { street, drill: scenario.drill, group: record.group, facing: toCall > 0 },
  };
}

// ───────────── Slices ─────────────

/** In order of preference when two describe exactly the same answers. */
const SHAPES: readonly (readonly (keyof Slice)[])[] = [['street', 'facing'], ['drill'], ['group'], ['group', 'facing']];

interface Candidate {
  slice: Slice;
  key: string;
  answers: Set<Answer>;
  accuracy: number;
  /** Total credit lost. */
  missed: number;
}

const missOf = (answers: Iterable<Answer>) => [...answers].reduce((sum, a) => sum + 1 - a.credit, 0);
const accuracyOf = (answers: readonly { credit: number }[]) => (answers.length ? (answers.reduce((sum, a) => sum + a.credit, 0) / answers.length) * 100 : 0);

function buildCandidates(answers: readonly Answer[]): Candidate[] {
  const map = new Map<string, Candidate>();
  for (const shape of SHAPES)
    for (const answer of answers) {
      const slice: Slice = Object.fromEntries(shape.map((d) => [d, answer.values[d]]));
      const key = shape.map((d) => `${d}=${String(answer.values[d])}`).join('|');
      const found = map.get(key);
      if (found) found.answers.add(answer);
      else map.set(key, { slice, key, answers: new Set([answer]), accuracy: 0, missed: 0 });
    }
  const all = [...map.values()];
  for (const c of all) {
    c.accuracy = accuracyOf([...c.answers]);
    c.missed = missOf(c.answers);
  }
  return all;
}

const severity = (c: Candidate) => Math.max(0, TARGET - c.accuracy) * Math.min(2, Math.sqrt(c.answers.size / MIN_ANSWERS));

/** Share of `a`'s misses that are also in `b`. */
const shared = (a: Candidate, b: Candidate) => missOf([...a.answers].filter((x) => b.answers.has(x))) / a.missed;

function dedupe(candidates: readonly Candidate[]): Candidate[] {
  // Same answers under two names: the first shape wins.
  const unique = candidates.filter((c, i) => !candidates.slice(0, i).some((d) => d.answers.size === c.answers.size && [...c.answers].every((a) => d.answers.has(a))));
  const inside = (narrow: Candidate, broad: Candidate) => narrow.answers.size < broad.answers.size && [...narrow.answers].every((a) => broad.answers.has(a));
  const specific = unique.filter((broad) => !unique.some((narrow) => inside(narrow, broad) && shared(broad, narrow) >= SAME_MISSES));
  const kept: Candidate[] = [];
  for (const c of [...specific].sort((a, b) => severity(b) - severity(a))) if (!kept.some((k) => shared(c, k) >= SAME_MISSES)) kept.push(c);
  return kept;
}

// ───────────── Words ─────────────

const HANDS: Record<PostflopGroup, string> = {
  monster: 'two pair or better',
  overpair: 'overpairs',
  topPair: 'top pair',
  weakPair: 'weaker pairs',
  strongDraw: 'strong draws',
  weakDraw: 'weak draws',
  air: 'nothing',
};

const isFacing = ({ drill, facing }: Slice) => facing ?? (drill === 'vsCbet' ? true : drill === 'cbet' ? false : undefined);
const streetOf = ({ street, drill }: Slice): PostflopStreet | undefined => street ?? (drill === 'turn' || drill === 'river' ? drill : drill ? 'flop' : undefined);
const betsOn = (street: PostflopStreet) => (street === 'flop' ? 'c-bets' : `${street} bets`);

function sliceTitle(slice: Slice): string {
  const facing = isFacing(slice);
  const street = streetOf(slice);
  if (slice.group) return POSTFLOP_GROUP_LABELS[slice.group] + (facing === undefined ? '' : facing ? ' facing a bet' : ' when you can bet');
  if (facing) return street === 'flop' ? 'Facing c-bets' : `${street === 'turn' ? 'Turn' : 'River'} bets`;
  if (street === 'flop') return 'C-bets';
  return `${street === 'turn' ? 'Turn' : 'River'}${facing === false ? ' when you can bet' : ''}`;
}

const TITLE_ENDINGS: Record<PostflopDirection, string> = {
  overFold: 'folding too much',
  overCall: 'calling too much',
  tooPassive: 'too passive',
  tooAggressive: 'too aggressive',
  wrongSize: 'wrong sizes',
};

/** "You over-fold to river bets", "You check too much on the turn", … */
function sentenceStart(slice: Slice, direction: PostflopDirection): string {
  const facing = isFacing(slice);
  const street = streetOf(slice);
  const hands = slice.group && HANDS[slice.group];
  const where = hands ? ` with ${hands}${facing ? ' when facing a bet' : ''}` : facing ? ` against ${betsOn(street!)}` : ` on the ${street!}`;
  switch (direction) {
    case 'overFold':
      return hands ? `You fold too often${where}` : facing ? `You over-fold to ${betsOn(street!)}` : `You over-fold${where}`;
    case 'overCall':
      return `You call too much${where}`;
    case 'tooPassive':
      return facing ? `You miss good raises${where}` : facing === false ? `You check too much${where}` : `You play too passively${where}`;
    case 'tooAggressive':
      return facing ? `You raise too much${where}` : facing === false ? `You bet too much${where}` : `You bet and raise too much${where}`;
    case 'wrongSize':
      return `You often pick the wrong bet size${where}`;
  }
}

function drillFor(slice: Slice): PostflopDrillConfig {
  const { street, drill, group, facing } = slice;
  const drills: PostflopDrill[] = drill ? [drill] : street === 'flop' ? [facing ? 'vsCbet' : 'cbet'] : street ? [street] : [];
  return {
    drills,
    matchups: [],
    ...(group ? { groups: [group] } : {}),
    ...(facing === undefined ? {} : { facingBet: facing }),
    label: `Fix: ${sliceTitle(slice)}`,
  };
}

function lessonFor(slice: Slice, direction: PostflopDirection): string {
  if (isFacing(slice) || direction === 'overFold' || direction === 'overCall') return POSTFLOP_LESSON_IDS.equity;
  const street = streetOf(slice);
  return street === 'turn' || street === 'river' ? POSTFLOP_LESSON_IDS.barrel : POSTFLOP_LESSON_IDS.cbet;
}

// ───────────── API ─────────────

function toLeak(c: Candidate): PostflopLeak | undefined {
  const answers = [...c.answers];
  const cost = new Map<PostflopDirection, number>();
  for (const a of answers) if (a.direction) cost.set(a.direction, (cost.get(a.direction) ?? 0) + 1 - a.credit);
  const [direction] = [...cost].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!direction) return undefined;
  const examples: PostflopLeak['examples'] = [];
  const misses = answers.filter((a) => a.direction === direction).sort((a, b) => a.credit - b.credit || b.record.ts - a.record.ts);
  for (const { record } of misses) {
    if (examples.length < MAX_EXAMPLES && !examples.some((e) => e.scenarioId === record.scenarioId)) examples.push({ scenarioId: record.scenarioId, choice: record.choice, result: record.result });
  }
  const score = Math.round(severity(c) * 10) / 10;
  const good = answers.filter((a) => a.record.result === 'correct').length;
  return {
    id: `pf:${c.key}`,
    severity: score >= SEVERITY_BIG ? 'big' : score >= SEVERITY_MEDIUM ? 'medium' : 'small',
    severityScore: score,
    direction,
    title: `${sliceTitle(c.slice)}: ${TITLE_ENDINGS[direction]}`,
    sentence: `${sentenceStart(c.slice, direction)}: ${good} of ${answers.length} good.`,
    hands: answers.length,
    accuracy: Math.round(c.accuracy),
    drill: drillFor(c.slice),
    examples,
    lessonId: lessonFor(c.slice, direction),
  };
}

/** The biggest postflop leaks, worst first. Empty when there's too little data or nothing stands out. */
export function analyzePostflopLeaks(records: readonly PostflopRecord[], now: number = Date.now()): PostflopLeak[] {
  const from = now - WINDOW_DAYS * 86_400_000;
  const answers = records
    .filter((r) => r.source !== 'review' && r.ts >= from && r.ts <= now)
    .sort((a, b) => a.ts - b.ts)
    .slice(-WINDOW_ANSWERS)
    .map(readAnswer)
    .filter((a) => a !== undefined);
  const overall = accuracyOf(answers);
  const flagged = buildCandidates(answers).filter((c) => c.answers.size >= MIN_ANSWERS && c.missed > 0 && (c.accuracy < LOW_ACCURACY || c.accuracy <= overall - GAP_PP));
  return dedupe(flagged)
    .map(toLeak)
    .filter((l) => l !== undefined)
    .slice(0, MAX_POSTFLOP_LEAKS);
}

export interface PostflopTally {
  total: number;
  /** 0..100, OK counts half. 0 without answers. */
  accuracy: number;
}

export interface PostflopSummary extends PostflopTally {
  byDrill: Record<PostflopDrill, PostflopTally>;
  byGroup: Record<PostflopGroup, PostflopTally>;
}

/** Totals over all given answers (every source). */
export function summarizePostflop(records: readonly PostflopRecord[]): PostflopSummary {
  const tally = (list: readonly PostflopRecord[]): PostflopTally => ({ total: list.length, accuracy: Math.round(accuracyOf(list.map((r) => ({ credit: RESULT_SCORE[r.result] })))) });
  const drills = new Map(records.map((r) => [r, parseScenario(r.scenarioId)?.drill]));
  return {
    ...tally(records),
    byDrill: Object.fromEntries(POSTFLOP_DRILLS.map((d) => [d, tally(records.filter((r) => drills.get(r) === d))])) as Record<PostflopDrill, PostflopTally>,
    byGroup: Object.fromEntries(POSTFLOP_GROUPS.map((g) => [g, tally(records.filter((r) => r.group === g))])) as Record<PostflopGroup, PostflopTally>,
  };
}
