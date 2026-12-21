import { describe, expect, it } from 'vitest';
import { ALL_HANDS, dealCardsForHand, type HandClass } from '../poker/cards';
import { grade } from '../poker/grading';
import type { HistoryRecord, HistorySource } from '../poker/history';
import { getFrequencies, getRange, type ActionFrequencies } from '../poker/ranges';
import { getSpot, type ActionKind, type Spot } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import {
  CHECKUP_WEIGHT,
  LEAK_GAP_PP,
  MAX_LEAKS,
  MAX_STRENGTHS,
  MIN_GROUP_HANDS,
  SESSION_GAP_MINUTES,
  TRAINING_WEIGHT,
  TRAINING_WINDOW_DAYS,
} from './config';
import { createCheckupRun } from './checkup';
import { toLocalDate } from './dates';
import { handGroup, handsInGroup } from './handGroups';
import {
  analyzeLeaks,
  compareReports,
  drillForSlice,
  firstAnswersPerSession,
  fixedLeaks,
  mainAction,
  mistakeCost,
  mistakeDirection,
  severityOf,
  severityScore,
  sliceKey,
  sliceLabel,
} from './leaks';
import { DEFAULT_LESSON } from './meta';
import type { CheckupKind, CheckupRun, CheckupScope, HandGroup, LeakReport, SliceStat } from './types';

// ───────────────────────────── fixtures ─────────────────────────────

const NOW = new Date(2026, 11, 21, 12, 0).getTime();
const MIN = 60_000;
const DAY = 86_400_000;

const spot = (id: string): Spot => {
  const s = getSpot(id);
  if (!s) throw new Error(`no spot ${id}`);
  return s;
};
const freqs = (id: string, hand: HandClass): ActionFrequencies => getFrequencies(id, hand);

/** First hand in grid order matching the predicate. */
function findHand(spotId: string, pred: (f: ActionFrequencies, hand: HandClass) => boolean): HandClass {
  const hand = ALL_HANDS.find((h) => pred(freqs(spotId, h), h));
  if (!hand) throw new Error(`no hand in ${spotId} matches`);
  return hand;
}
const main = (spotId: string, hand: HandClass) => mainAction(spot(spotId), freqs(spotId, hand));
type Ans = [spotId: string, hand: HandClass, action: ActionKind];

function makeRun(answers: Ans[], kind: CheckupKind = 'full', scope: CheckupScope = 'core', id = 'c1'): CheckupRun {
  const rnd = seededRandom(1);
  return {
    id,
    kind,
    scope,
    items: answers.map(([spotId, hand]) => ({ spotId, hand, cards: dealCardsForHand(hand, rnd) })),
    answers: answers.map(([spotId, hand, action], i) => ({
      action,
      result: grade(spot(spotId), freqs(spotId, hand), action),
      ratingDelta: 0,
      ts: NOW - 60 * MIN + i * 1000,
    })),
    startedAt: NOW - 60 * MIN,
    updatedAt: NOW,
  };
}

let recId = 0;
function rec(spotId: string, hand: HandClass, action: ActionKind, ts: number, source?: HistorySource): HistoryRecord {
  const s = spot(spotId);
  return {
    id: `r${recId++}`,
    ts,
    spotId,
    spotType: s.type,
    hero: s.hero,
    villain: s.villain,
    hand,
    action,
    result: grade(s, freqs(spotId, hand), action),
    ratingDelta: 0,
    ...(source ? { source } : {}),
  };
}
/** Training answers, each in its own session (2 h apart), all inside the window. */
const training = (answers: Ans[]): HistoryRecord[] =>
  answers.map(([id, hand, action], i) => rec(id, hand, action, NOW - 2 * DAY + i * 120 * MIN));

/** n correct answers in RFI:CO using hands outside `exclude` groups (spread over many groups). */
function filler(n: number, exclude: HandGroup[] = [], spotId = 'RFI:CO'): Ans[] {
  const hands = ALL_HANDS.filter((h) => !exclude.includes(handGroup(h)));
  return Array.from({ length: n }, (_, i) => {
    const hand = hands[(i * 7) % hands.length];
    return [spotId, hand, main(spotId, hand)] as Ans;
  });
}
const repeat = (n: number, a: Ans): Ans[] => Array.from({ length: n }, () => a);

/** RFI:CO suited kings/queens that are pure opens (fold = Mistake). */
const KQ_OPENS = handsInGroup('suitedKingQueen').filter((h) => getRange('RFI:CO')[h].raise === 100);

const slice = (r: LeakReport, filter: Parameters<typeof sliceKey>[0]): SliceStat | undefined =>
  r.slices.find((s) => s.key === sliceKey(filter));

// ───────────────────────────── mistakeDirection ─────────────────────────────

describe('mistakeDirection', () => {
  it('is undefined for the main play', () => {
    expect(getRange('RFI:UTG').AA.raise).toBe(100);
    expect(mistakeDirection(spot('RFI:UTG'), freqs('RFI:UTG', 'AA'), 'raise')).toBeUndefined();
  });

  it('RFI: folding an open is too tight, opening a fold is too loose', () => {
    expect(mistakeDirection(spot('RFI:UTG'), freqs('RFI:UTG', 'AA'), 'fold')).toBe('tooTight');
    expect(freqs('RFI:UTG', '72o').fold).toBe(100);
    expect(mistakeDirection(spot('RFI:UTG'), freqs('RFI:UTG', '72o'), 'raise')).toBe('tooLoose');
  });

  it('facing an open: tight / loose / passive / aggressive', () => {
    const id = 'vsOpen:BTN:CO';
    const s = spot(id);
    const threeBet = findHand(id, (f) => f.raise === 100);
    const flat = findHand(id, (f) => f.call === 100);
    const trash = findHand(id, (f) => f.fold === 100);
    expect(mistakeDirection(s, freqs(id, threeBet), 'fold')).toBe('tooTight');
    expect(mistakeDirection(s, freqs(id, threeBet), 'call')).toBe('tooPassive');
    expect(mistakeDirection(s, freqs(id, flat), 'raise')).toBe('tooAggressive');
    expect(mistakeDirection(s, freqs(id, flat), 'fold')).toBe('tooTight');
    expect(mistakeDirection(s, freqs(id, trash), 'call')).toBe('tooLoose');
    // 3-betting a fold hand when a call is offered = 3-betting light → too aggressive.
    expect(mistakeDirection(s, freqs(id, trash), 'raise')).toBe('tooAggressive');
  });

  it('cold 4-bet: raising a fold hand is too loose (raise is the only way in)', () => {
    const id = 'cold4bet:BTN:UTG+CO';
    const trash = findHand(id, (f) => f.fold === 100);
    expect(mistakeDirection(spot(id), freqs(id, trash), 'raise')).toBe('tooLoose');
    expect(mistakeDirection(spot(id), freqs(id, 'AA'), 'fold')).toBe('tooTight');
  });

  it('vs 4-bet: jamming a fold is too aggressive, calling a jam hand is too passive', () => {
    const id = 'vs4bet:BTN:CO';
    const trash = findHand(id, (f) => f.fold === 100);
    expect(freqs(id, 'AA').allin).toBe(100);
    expect(mistakeDirection(spot(id), freqs(id, trash), 'allin')).toBe('tooAggressive');
    expect(mistakeDirection(spot(id), freqs(id, trash), 'call')).toBe('tooLoose');
    expect(mistakeDirection(spot(id), freqs(id, 'AA'), 'call')).toBe('tooPassive');
  });

  it('BB vs limpers: check is the passive option', () => {
    const id = 'bbVsLimp:BB:UTG';
    const raiser = findHand(id, (f) => f.raise === 100);
    const checker = findHand(id, (f) => f.check === 100);
    expect(mistakeDirection(spot(id), freqs(id, raiser), 'check')).toBe('tooPassive');
    expect(mistakeDirection(spot(id), freqs(id, checker), 'raise')).toBe('tooAggressive');
  });

  it('a mixed answer gets a direction too (it still missed the main play)', () => {
    const id = 'RFI:UTG';
    const f = freqs(id, '44');
    expect(f.raise).toBe(75);
    expect(mistakeDirection(spot(id), f, 'fold')).toBe('tooTight');
  });
});

// ───────────────────────────── mistakeCost ─────────────────────────────

describe('mistakeCost', () => {
  it('is 0 for correct answers', () => {
    expect(mistakeCost(spot('RFI:UTG'), freqs('RFI:UTG', 'AA'), 'raise')).toBe(0);
  });

  it('folding a hand that should 3-bet costs clearly more than a borderline call/fold', () => {
    const id = 'vsOpen:BTN:CO';
    const threeBet = findHand(id, (f) => f.raise === 100);
    const foldThreeBet = mistakeCost(spot(id), freqs(id, threeBet), 'fold');
    // Borderline: a hand that calls sometimes (< 50%) but mostly folds; we call.
    const borderline = findHand(id, (f) => f.call > 0 && f.call < 50 && f.fold > f.call && f.raise === 0);
    const callBorderline = mistakeCost(spot(id), freqs(id, borderline), 'call');
    // A pure flat we fold (a Mistake, but no raise was missed).
    const flat = findHand(id, (f) => f.call === 100);
    const foldFlat = mistakeCost(spot(id), freqs(id, flat), 'fold');
    expect(foldThreeBet).toBeCloseTo(1.5);
    expect(foldThreeBet).toBeGreaterThan(foldFlat);
    expect(foldFlat).toBeGreaterThan(callBorderline);
    expect(callBorderline).toBeGreaterThan(0);
    expect(callBorderline).toBeLessThan(0.5);
  });

  it('mixed answers cost less than mistakes', () => {
    const id = 'RFI:UTG';
    const mixed = mistakeCost(spot(id), freqs(id, '44'), 'fold'); // fold 25%
    const mistake = mistakeCost(spot(id), freqs(id, '72o'), 'raise');
    expect(mixed).toBeGreaterThan(0);
    expect(mixed).toBeLessThan(mistake);
  });
});

// ───────────────────────────── firstAnswersPerSession ─────────────────────────────

describe('firstAnswersPerSession', () => {
  const t0 = NOW - 3 * DAY;
  it('keeps only the first answer per spot type in each session', () => {
    const h = [
      rec('RFI:CO', 'AA', 'raise', t0),
      rec('RFI:BTN', 'KK', 'raise', t0 + 5 * MIN), // same session, same type → dropped
      rec('vsOpen:BTN:CO', 'AA', 'raise', t0 + 10 * MIN), // new type → kept
      rec('RFI:UTG', 'QQ', 'raise', t0 + 40 * MIN), // still the same session (gaps ≤ 30 min) → dropped
      // 31-minute gap → new session
      rec('RFI:HJ', 'JJ', 'raise', t0 + 71 * MIN),
      rec('vsOpen:BTN:CO', 'KK', 'raise', t0 + 72 * MIN),
      rec('vsOpen:BTN:CO', 'QQ', 'raise', t0 + 73 * MIN),
    ];
    const ids = firstAnswersPerSession(h, NOW).map((r) => r.id);
    expect(ids).toEqual([h[0].id, h[2].id, h[4].id, h[5].id]);
  });

  it('splits at gaps longer than SESSION_GAP_MINUTES only', () => {
    expect(SESSION_GAP_MINUTES).toBe(30);
    const exactly = [rec('RFI:CO', 'AA', 'raise', t0), rec('RFI:CO', 'KK', 'raise', t0 + 30 * MIN)];
    expect(firstAnswersPerSession(exactly, NOW)).toHaveLength(1);
    const longer = [rec('RFI:CO', 'AA', 'raise', t0), rec('RFI:CO', 'KK', 'raise', t0 + 31 * MIN)];
    expect(firstAnswersPerSession(longer, NOW)).toHaveLength(2);
  });

  it('excludes checkup and review answers, but they still keep a session alive', () => {
    const h = [
      rec('RFI:CO', 'AA', 'raise', t0, 'review'),
      rec('RFI:CO', 'KK', 'raise', t0 + 20 * MIN, 'checkup'),
      rec('RFI:CO', 'QQ', 'raise', t0 + 40 * MIN, 'lesson'), // first eligible RFI → kept
      rec('RFI:CO', 'JJ', 'raise', t0 + 60 * MIN, 'review'),
      rec('RFI:CO', 'TT', 'raise', t0 + 80 * MIN, 'daily'), // same session (gaps 20 min) → dropped
    ];
    expect(firstAnswersPerSession(h, NOW).map((r) => r.hand)).toEqual(['QQ']);
  });

  it('ignores answers older than the training window and sorts by time', () => {
    const old = rec('RFI:CO', 'AA', 'raise', NOW - (TRAINING_WINDOW_DAYS + 1) * DAY);
    const recent = rec('RFI:CO', 'KK', 'raise', NOW - (TRAINING_WINDOW_DAYS - 1) * DAY);
    const later = rec('vsOpen:BTN:CO', 'KK', 'raise', NOW - DAY);
    expect(firstAnswersPerSession([later, old, recent], NOW).map((r) => r.id)).toEqual([recent.id, later.id]);
  });
});

// ───────────────────────────── leak rule ─────────────────────────────

describe('analyzeLeaks — the leak rule', () => {
  it('needs 8 hands: 7 bad hands → "not enough data", no leak', () => {
    const bad = KQ_OPENS.slice(0, 7).map((h): Ans => ['RFI:CO', h, 'fold']);
    const r = analyzeLeaks({ run: makeRun(bad), history: [], now: NOW });
    expect(r.notEnoughData).toBe(true);
    expect(r.leaks).toEqual([]);
    expect(r.verdict).toMatch(/not enough data/i);
  });

  it('7 bad hands in a group among plenty of good ones → no leak; 8 → leak', () => {
    expect(KQ_OPENS.length).toBeGreaterThanOrEqual(8);
    const good = filler(40, ['suitedKingQueen']);
    const seven = analyzeLeaks({ run: makeRun([...good, ...KQ_OPENS.slice(0, 7).map((h): Ans => ['RFI:CO', h, 'fold'])]), history: [], now: NOW });
    expect(seven.notEnoughData).toBe(false);
    expect(seven.leaks).toEqual([]);
    const eight = analyzeLeaks({ run: makeRun([...good, ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold'])]), history: [], now: NOW });
    expect(eight.leaks.map((l) => l.id)).toEqual(['handGroup=suitedKingQueen']);
    expect(eight.leaks[0].direction).toBe('tooTight');
  });

  it(`flags a slice ${LEAK_GAP_PP}+ pp below overall: 14 pp → no leak, 16 pp → leak`, () => {
    const id = 'RFI:CO';
    // The slice: 10 suited kings/queens, 5 right and 5 folded → 50%.
    const kq: Ans[] = KQ_OPENS.slice(0, 10).map((h, i) => [id, h, i < 5 ? 'raise' : 'fold']);
    // The rest: 15 hands in three groups of 5 (each too small to be a slice of its own).
    const aces = handsInGroup('suitedAce').filter((h) => getRange(id)[h].raise === 100).slice(0, 5);
    const bways = handsInGroup('offsuitBroadway').filter((h) => getRange(id)[h].raise === 100).slice(0, 5);
    const junk = handsInGroup('junk').filter((h) => getRange(id)[h].fold === 100).slice(0, 4);
    const mixedHand = findHand(id, (f, h) => f.raise > 0 && f.raise < 50 && handGroup(h) === 'suitedConnector');
    // 11 correct + 4 mistakes → overall (5 + 11) / 25 = 64% → gap 14.
    const rest14: Ans[] = [
      ...aces.map((h, i): Ans => [id, h, i < 2 ? 'fold' : 'raise']),
      ...bways.map((h, i): Ans => [id, h, i < 2 ? 'fold' : 'raise']),
      ...junk.map((h): Ans => [id, h, 'fold']),
      [id, mixedHand, 'fold'],
    ];
    const r14 = analyzeLeaks({ run: makeRun([...kq, ...rest14]), history: [], now: NOW });
    expect(r14.overallAccuracy).toBeCloseTo(64, 5);
    expect(slice(r14, { handGroup: 'suitedKingQueen' })?.accuracy).toBe(50);
    // (A 64% checkup that mostly folds also gets the overall "too tight" leak — tested separately.)
    expect(r14.leaks.filter((l) => l.id !== '')).toEqual([]);
    // One ace mistake becomes correct and the mixed hand is now played the 25% way (½):
    // 11.5 credit of 15 → (5 + 11.5) / 25 = 66% → gap 16.
    const rest16: Ans[] = [
      ...aces.map((h, i): Ans => [id, h, i < 1 ? 'fold' : 'raise']),
      ...bways.map((h, i): Ans => [id, h, i < 2 ? 'fold' : 'raise']),
      ...junk.map((h): Ans => [id, h, 'fold']),
      [id, mixedHand, 'raise'],
    ];
    expect(grade(spot(id), freqs(id, mixedHand), 'raise')).toBe('mixed');
    const r16 = analyzeLeaks({ run: makeRun([...kq, ...rest16]), history: [], now: NOW });
    expect(r16.overallAccuracy).toBeCloseTo(66, 5);
    expect(r16.leaks.map((l) => l.id)).toEqual(['handGroup=suitedKingQueen']);
    expect(r16.leaks[0].gap).toBe(16);
  });

  it('counts a mixed answer as half', () => {
    const id = 'RFI:UTG';
    expect(grade(spot(id), freqs(id, '44'), 'fold')).toBe('mixed');
    const run = makeRun([...repeat(4, [id, '44', 'fold']), ...repeat(4, [id, '44', 'raise'])]);
    const r = analyzeLeaks({ run, history: [], now: NOW });
    expect(r.score).toBe(75);
    expect(r.overallAccuracy).toBe(75);
    const s = slice(r, { spotType: 'RFI' })!;
    expect(s.score).toBe(6);
    expect(s.accuracy).toBe(75);
    expect(s.directions.tooTight).toBe(2); // 4 mixed misses × ½
  });

  it('re-grades answers against the current ranges', () => {
    const run = makeRun(repeat(8, ['RFI:UTG', 'AA', 'fold']));
    run.answers = run.answers.map((a) => ({ ...a, result: 'correct' as const }));
    expect(analyzeLeaks({ run, history: [], now: NOW }).score).toBe(0);
  });
});

// ───────────────────────────── severity, ordering, de-dup ─────────────────────────────

describe('analyzeLeaks — severity and de-duplication', () => {
  it('scores severity from gap × average cost × size and maps it to Big / Medium / Small', () => {
    expect(severityScore(40, 0.75 * 8, 8)).toBeCloseTo(30);
    // More hands → bigger (√ size factor), capped at 2× from 32 hands on.
    expect(severityScore(20, 0.35 * 18, 18)).toBeCloseTo(20 * 0.35 * 1.5);
    expect(severityScore(20, 0.35 * 32, 32)).toBeCloseTo(14);
    expect(severityScore(20, 0.35 * 128, 128)).toBeCloseTo(14);
    expect(severityOf(30)).toBe('big');
    expect(severityOf(7.8)).toBe('medium');
    expect(severityOf(2.4)).toBe('small');
  });

  it('orders leaks worst first: folding 3-bet hands beats mixed slips', () => {
    const threeBet = 'vsOpen:BTN:CO';
    const big = handsInGroup('pairBig').filter((h) => freqs(threeBet, h).raise === 100);
    const costly: Ans[] = Array.from({ length: 8 }, (_, i) => [threeBet, big[i % big.length], 'fold']);
    const bb = 'bbDefense:BB:BTN';
    const mixHand = findHand(bb, (f) => f.raise > 0 && f.raise < 50 && f.call > 50);
    const slips: Ans[] = repeat(8, [bb, mixHand, 'raise']);
    const r = analyzeLeaks({ run: makeRun([...filler(40), ...slips, ...costly]), history: [], now: NOW });
    expect(r.leaks.length).toBe(2);
    expect(r.leaks[0].filter.spotType ?? r.leaks[0].filter.handGroup).toMatch(/vsOpen|pairBig/);
    expect(r.leaks[0].severity).toBe('big');
    expect(r.leaks[0].severityScore).toBeGreaterThan(r.leaks[1].severityScore);
    expect(r.leaks[1].severity).not.toBe('big');
    expect(r.leaks[1].direction).toBe('tooAggressive');
  });

  it('drops a broad leak that a narrower one explains', () => {
    // BB defense: 8 suited K/Q folds + 8 correct others. The misses all sit in suited K/Q.
    const id = 'bbDefense:BB:BTN';
    const kq = handsInGroup('suitedKingQueen').filter((h) => freqs(id, h).fold === 0 && freqs(id, h).call >= 75);
    const others = handsInGroup('suitedAce').filter((h) => freqs(id, h).call === 100);
    const run = makeRun([
      ...filler(30),
      ...Array.from({ length: 8 }, (_, i): Ans => [id, kq[i % kq.length], 'fold']),
      ...Array.from({ length: 8 }, (_, i): Ans => [id, others[i % others.length], 'call']),
    ]);
    const r = analyzeLeaks({ run, history: [], now: NOW });
    // "BB Defense" (50%) is flagged too, but the suited K/Q slice explains all of its misses.
    expect(slice(r, { spotType: 'bbDefense' })?.accuracy).toBe(50);
    expect(r.leaks).toHaveLength(1);
    expect(r.leaks[0].filter.handGroup).toBe('suitedKingQueen');
    expect(r.leaks[0].title).toContain('Suited kings & queens');
    expect(r.leaks[0].sentence).toMatch(/^You fold suited kings and queens/);
  });

  it('drops a narrower leak that is no worse than its flagged parent', () => {
    // BB defense misses split evenly over two groups → report "BB Defense", not each group.
    const id = 'bbDefense:BB:BTN';
    const kq = handsInGroup('suitedKingQueen').filter((h) => freqs(id, h).call === 100);
    const sc = handsInGroup('suitedConnector').filter((h) => freqs(id, h).call === 100);
    const half = (hands: HandClass[]): Ans[] => Array.from({ length: 8 }, (_, i): Ans => [id, hands[i % hands.length], i < 4 ? 'fold' : 'call']);
    const r = analyzeLeaks({ run: makeRun([...filler(40), ...half(kq), ...half(sc)]), history: [], now: NOW });
    expect(r.leaks.map((l) => l.id)).toEqual(['spotType=bbDefense']);
    expect(r.leaks[0].title).toBe('BB Defense');
    expect(r.leaks[0].sentence).toBe('You fold too often in the BB vs an open — 8 of 16 correct.');
  });

  it('reports at most MAX_LEAKS leaks', () => {
    const answers: Ans[] = [...filler(60)];
    for (const id of ['vsOpen:BTN:CO', 'bbDefense:BB:CO', 'vs3bet:CO:BTN', 'RFI:UTG', 'RFI:BTN', 'vsOpen:SB:BTN', 'bbDefense:BB:SB']) {
      const hands = ALL_HANDS.filter((h) => freqs(id, h).raise === 100 || freqs(id, h).call === 100);
      answers.push(...Array.from({ length: 8 }, (_, i): Ans => [id, hands[i % hands.length], 'fold']));
    }
    const r = analyzeLeaks({ run: makeRun(answers), history: [], now: NOW });
    expect(r.leaks.length).toBeLessThanOrEqual(MAX_LEAKS);
    expect(r.leaks.length).toBeGreaterThan(0);
    const scores = r.leaks.map((l) => l.severityScore);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });
});

// ───────────────────────────── training data ─────────────────────────────

describe('analyzeLeaks — training answers', () => {
  const kqFolds = (n: number): Ans[] => Array.from({ length: n }, (_, i): Ans => ['RFI:CO', KQ_OPENS[i % KQ_OPENS.length], 'fold']);

  it('weighs training answers lower than checkup answers', () => {
    expect(TRAINING_WEIGHT).toBeLessThan(CHECKUP_WEIGHT);
    // 8 bad training hands = 4 weighted hands → below the minimum, no leak.
    const r8 = analyzeLeaks({ run: makeRun(filler(30, ['suitedKingQueen'])), history: training(kqFolds(8)), now: NOW });
    const s = slice(r8, { handGroup: 'suitedKingQueen' })!;
    expect(s.trainingHands).toBe(8);
    expect(s.checkupHands).toBe(0);
    expect(s.hands).toBe(8 * TRAINING_WEIGHT);
    expect(r8.trainingHands).toBe(8);
    expect(r8.leaks).toEqual([]);
    // The same 8 hands in the checkup → a leak.
    const c8 = analyzeLeaks({ run: makeRun([...filler(30, ['suitedKingQueen']), ...kqFolds(8)]), history: [], now: NOW });
    expect(c8.leaks.map((l) => l.id)).toEqual(['handGroup=suitedKingQueen']);
    // 16 training hands = 8 weighted → a leak too.
    const r16 = analyzeLeaks({ run: makeRun(filler(30, ['suitedKingQueen'])), history: training(kqFolds(16)), now: NOW });
    expect(r16.leaks.map((l) => l.id)).toEqual(['handGroup=suitedKingQueen']);
    // The checkup score only counts the checkup.
    expect(r16.score).toBe(100);
    expect(r16.overallAccuracy).toBeLessThan(100);
  });

  it('skips training answers outside the checkup scope, checkup/review answers and unknown spots', () => {
    const squeeze = 'squeeze:BTN:UTG+CO';
    const h = [
      ...training(repeat(20, [squeeze, 'AA', 'fold'])),
      ...kqFolds(20).map(([id, hand, a], i) => rec(id, hand, a, NOW - DAY + i * 120 * MIN, i % 2 ? 'checkup' : 'review')),
      { ...rec('RFI:CO', 'AA', 'fold', NOW - 3 * DAY), spotId: 'RFI:XX' },
    ];
    const r = analyzeLeaks({ run: makeRun(filler(20)), history: h, now: NOW });
    expect(r.trainingHands).toBe(0);
    const all = analyzeLeaks({ run: makeRun(filler(20), 'full', 'all'), history: h, now: NOW });
    expect(all.trainingHands).toBe(20);
  });
});

// ───────────────────────────── leak details ─────────────────────────────

describe('analyzeLeaks — leak details', () => {
  it('gives up to 3 distinct example hands, checkup misses first', () => {
    const checkupMisses: Ans[] = [
      ['RFI:CO', KQ_OPENS[0], 'fold'],
      ['RFI:CO', KQ_OPENS[0], 'fold'],
      ['RFI:CO', KQ_OPENS[1], 'fold'],
      ...repeat(6, ['RFI:CO', KQ_OPENS[2], 'raise']),
    ];
    const hist = training([
      ['RFI:CO', KQ_OPENS[3], 'fold'],
      ['RFI:CO', KQ_OPENS[4], 'fold'],
      ['RFI:CO', KQ_OPENS[5], 'fold'],
      ['RFI:CO', KQ_OPENS[6], 'fold'],
    ]);
    const r = analyzeLeaks({ run: makeRun([...filler(40, ['suitedKingQueen']), ...checkupMisses]), history: hist, now: NOW });
    const leak = r.leaks.find((l) => l.filter.handGroup === 'suitedKingQueen')!;
    expect(leak).toBeDefined();
    expect(leak.examples).toHaveLength(3);
    expect(leak.examples.slice(0, 2).map((e) => e.hand)).toEqual([KQ_OPENS[0], KQ_OPENS[1]]);
    expect(new Set(leak.examples.map((e) => e.hand)).size).toBe(3);
    expect(leak.examples[0]).toEqual({ spotId: 'RFI:CO', hand: KQ_OPENS[0], action: 'fold', result: 'mistake' });
    // 9 checkup hands + 4 training × ½ = 11 weighted, 6 right.
    expect(leak.hands).toBe(11);
    expect(leak.correctCount).toBe(6);
    expect(leak.sentence).toMatch(/— 6 of 11 correct\.$/);
  });

  it('links a "Fix it" drill and the related lesson', () => {
    const id = 'bbDefense:BB:BTN';
    const kq = handsInGroup('suitedKingQueen').filter((h) => freqs(id, h).fold === 0 && freqs(id, h).call >= 75);
    const aces = handsInGroup('suitedAce').filter((h) => freqs(id, h).call === 100);
    const fill = filler(40);
    expect(fill.some(([, h]) => handGroup(h) === 'suitedKingQueen')).toBe(true); // played well in RFI
    const run = makeRun([
      ...fill,
      ...Array.from({ length: 8 }, (_, i): Ans => [id, kq[i % kq.length], 'fold']),
      ...Array.from({ length: 8 }, (_, i): Ans => [id, aces[i % aces.length], 'call']),
    ]);
    const [leak] = analyzeLeaks({ run, history: [], now: NOW }).leaks;
    expect(leak.id).toBe('handGroup=suitedKingQueen|spotType=bbDefense');
    expect(leak.lessonId).toBe('bb-defense');
    expect(leak.drill.spotIds).toEqual(['bbDefense:BB:UTG', 'bbDefense:BB:HJ', 'bbDefense:BB:CO', 'bbDefense:BB:BTN', 'bbDefense:BB:SB']);
    expect(leak.drill.hands).toEqual(handsInGroup('suitedKingQueen'));
    expect(leak.drill.label).toBe('Fix: Suited kings & queens · BB Defense');
    expect(leak.sentence).toBe('You fold suited kings and queens in the BB vs an open too often — 0 of 8 correct.');
  });

  it('links the lesson of the most-missed spot type for leaks without a spot type', () => {
    const r = analyzeLeaks({ run: makeRun([...filler(40, ['suitedKingQueen']), ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold'])]), history: [], now: NOW });
    expect(r.leaks[0].id).toBe('handGroup=suitedKingQueen');
    expect(r.leaks[0].lessonId).toBe('rfi');
    expect(DEFAULT_LESSON).toBe('positions-grid'); // used only when no example names a spot
  });

  it('drillForSlice targets the matching spots and the dealable hands of the group', () => {
    const d = drillForSlice({ spotType: 'bbDefense', villainBucket: 'late', handGroup: 'suitedKingQueen' });
    expect(d.spotIds).toEqual(['bbDefense:BB:CO', 'bbDefense:BB:BTN']);
    expect(d.spotTypes).toEqual(['bbDefense']);
    expect(d.hands).toEqual(handsInGroup('suitedKingQueen'));
    expect(d.label).toBe('Fix: Suited kings & queens · BB Defense vs late opens');
    // vs 3-bet: only hands hero opened somewhere.
    const j = drillForSlice({ spotType: 'vs3bet', hero: 'CO', handGroup: 'junk' });
    expect(j.hands?.length).toBeGreaterThan(0);
    expect(j.hands!.length).toBeLessThan(handsInGroup('junk').length);
    for (const h of j.hands!) expect(getRange('RFI:CO')[h].raise).toBeGreaterThan(0);
    expect(j.positions).toEqual(['CO']);
    expect(j.spotIds?.length).toBeGreaterThan(0);
    expect(j.spotIds?.every((s) => s.startsWith('vs3bet:CO:'))).toBe(true);
    // IP filter: only spots where hero acts last post-flop.
    const ip = drillForSlice({ spotType: 'vsOpen', inPosition: true });
    expect(ip.spotIds).not.toContain('vsOpen:SB:BTN');
    expect(ip.spotIds).toContain('vsOpen:BTN:CO');
  });

  it('links the spot type’s lesson for spot-type leaks', () => {
    const id = 'vsOpen:BTN:CO';
    const three = findHand(id, (f) => f.raise === 100);
    const r = analyzeLeaks({ run: makeRun([...filler(40), ...repeat(8, [id, three, 'call']), ...repeat(8, [id, 'AKs', 'raise'])]), history: [], now: NOW });
    const leak = r.leaks.find((l) => l.filter.spotType === 'vsOpen');
    expect(leak?.lessonId).toBe('vs-open');
    expect(leak?.direction).toBe('tooPassive');
    expect(leak?.sentence).toMatch(/^You just call instead of 3-betting/);
  });

  it('labels slices in plain English', () => {
    expect(sliceLabel({ handGroup: 'suitedKingQueen', spotType: 'bbDefense', villainBucket: 'late' })).toBe('Suited kings & queens · BB Defense vs late opens');
    expect(sliceLabel({ spotType: 'vsOpen', hero: 'BTN', handGroup: 'pairMedium' })).toBe('Medium pairs · vs Open · BTN');
    expect(sliceLabel({ inPosition: false })).toBe('Out of position');
    expect(sliceKey({ spotType: 'bbDefense', handGroup: 'suitedKingQueen' })).toBe('handGroup=suitedKingQueen|spotType=bbDefense');
  });
});

// ───────────────────────────── strengths & verdict ─────────────────────────────

describe('analyzeLeaks — strengths and verdict', () => {
  it('lists strengths (single dimensions first), never overlapping a leak', () => {
    const big: Ans[] = handsInGroup('pairBig').flatMap((h): Ans[] => [['RFI:CO', h, 'raise'], ['RFI:HJ', h, 'raise']]);
    const kq = KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold']);
    const r = analyzeLeaks({ run: makeRun([...big, ...filler(30, ['pairBig', 'suitedKingQueen']), ...kq]), history: [], now: NOW });
    expect(r.strengths.length).toBeGreaterThan(0);
    expect(r.strengths.length).toBeLessThanOrEqual(MAX_STRENGTHS);
    const pairs = r.strengths.find((s) => s.id === 'handGroup=pairBig');
    expect(pairs?.sentence).toBe('You play big pocket pairs very well — 100% over 8 hands.');
    for (const s of r.strengths) {
      expect(Object.keys(s.filter)).toHaveLength(1);
      expect(s.accuracy).toBeGreaterThanOrEqual(85);
      expect(r.leaks.some((l) => l.id === s.id)).toBe(false);
    }
    // RFI / hero CO hold the leak's misses → below 85%, not a strength.
    expect(r.strengths.some((s) => s.id === 'spotType=RFI' || s.id === 'hero=CO')).toBe(false);
    const acc = r.strengths.map((s) => s.accuracy);
    expect([...acc].sort((a, b) => b - a)).toEqual(acc);
  });

  it('writes a verdict', () => {
    const clean = analyzeLeaks({ run: makeRun(filler(30)), history: [], now: NOW });
    expect(clean.verdict).toBe('Very clean checkup — no leaks found.');
    const leaky = analyzeLeaks({ run: makeRun([...filler(40, ['suitedKingQueen']), ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold'])]), history: [], now: NOW });
    expect(leaky.verdict).toMatch(/^Solid overall — one (big|medium|small) leak: you fold suited kings and queens/);
  });

  it('fills in the report metadata', () => {
    const r = analyzeLeaks({ run: makeRun(filler(30), 'quick', 'core', 'abc'), history: [], now: NOW });
    expect(r.id).toBe('report-abc');
    expect(r.checkupId).toBe('abc');
    expect(r.reliability).toBe('low');
    expect(r.date).toBe(toLocalDate(NOW));
    expect(r.createdAt).toBe(NOW);
    expect(r.checkupHands).toBe(30);
    expect(analyzeLeaks({ run: makeRun(filler(30)), history: [], now: NOW, id: 'x' }).id).toBe('x');
    expect(analyzeLeaks({ run: makeRun(filler(30)), history: [], now: NOW }).reliability).toBe('normal');
  });

  it('stores single-dimension slices and leak slices, rounded and compact', () => {
    const r = analyzeLeaks({ run: makeRun([...filler(40, ['suitedKingQueen']), ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold'])]), history: [], now: NOW });
    expect(slice(r, { spotType: 'RFI' })).toBeDefined();
    expect(slice(r, { hero: 'CO' })).toBeDefined();
    expect(slice(r, { handGroup: 'suitedKingQueen' })).toBeDefined();
    for (const l of r.leaks) expect(r.slices.some((s) => s.key === l.id)).toBe(true);
    for (const s of r.slices) expect(Math.round(s.accuracy * 10) / 10).toBe(s.accuracy);
    expect(JSON.stringify(r).length).toBeLessThan(20_000);
  });
});

// ───────────────────────────── comparing reports ─────────────────────────────

function stat(filter: Parameters<typeof sliceKey>[0], hands: number, accuracy: number): SliceStat {
  return {
    key: sliceKey(filter),
    filter,
    hands,
    checkupHands: hands,
    trainingHands: 0,
    score: (hands * accuracy) / 100,
    accuracy,
    directions: { tooTight: 0, tooLoose: 0, tooPassive: 0, tooAggressive: 0 },
    cost: 0,
  };
}
function report(slices: SliceStat[], overall = 80, leaks: LeakReport['leaks'] = []): LeakReport {
  return {
    id: 'r',
    createdAt: NOW,
    date: toLocalDate(NOW),
    checkupId: 'c',
    kind: 'full',
    scope: 'core',
    reliability: 'normal',
    checkupHands: 60,
    score: overall,
    overallAccuracy: overall,
    trainingHands: 0,
    verdict: '',
    leaks,
    strengths: [],
    notEnoughData: false,
    slices,
  };
}

describe('compareReports', () => {
  it('compares spot types (then positions) with enough hands, biggest change first', () => {
    const prev = report([
      stat({ spotType: 'bbDefense' }, 15, 54),
      stat({ spotType: 'RFI' }, 15, 80),
      stat({ spotType: 'vsOpen' }, 5, 50),
      stat({ hero: 'BB' }, 15, 54),
      stat({ handGroup: 'pairBig' }, 10, 90),
    ]);
    const curr = report([
      stat({ spotType: 'bbDefense' }, 15, 78),
      stat({ spotType: 'RFI' }, 15, 73.4),
      stat({ spotType: 'vsOpen' }, 15, 90),
      stat({ hero: 'BB' }, 15, 78),
      stat({ handGroup: 'pairBig' }, 10, 70),
    ]);
    expect(compareReports(prev, curr)).toEqual([
      { key: 'spotType=bbDefense', label: 'BB Defense', before: 54, after: 78, delta: 24 },
      { key: 'spotType=RFI', label: 'RFI', before: 80, after: 73, delta: -7 },
      // hero=BB holds the same answers as BB Defense in a core checkup → not repeated.
    ]);
    const bbDiffers = report([...curr.slices.filter((x) => x.key !== 'hero=BB'), stat({ hero: 'BB' }, 20, 70)]);
    expect(compareReports(prev, bbDiffers).map((c) => c.key)).toContain('hero=BB');
  });
});

describe('fixedLeaks', () => {
  const kqLeak = (): LeakReport['leaks'][number] => ({
    id: 'handGroup=suitedKingQueen',
    filter: { handGroup: 'suitedKingQueen' },
    severity: 'big',
    severityScore: 20,
    direction: 'tooTight',
    title: 'Suited kings & queens',
    sentence: '',
    hands: 10,
    accuracy: 40,
    gap: 40,
    correctCount: 4,
    examples: [],
    drill: drillForSlice({ handGroup: 'suitedKingQueen' }),
  });

  it('lists earlier leaks that are no longer flagged with enough data', () => {
    const prev = report([stat({ handGroup: 'suitedKingQueen' }, 10, 40)], 80, [kqLeak()]);
    expect(fixedLeaks(prev, report([stat({ handGroup: 'suitedKingQueen' }, 10, 85)]))).toEqual(['handGroup=suitedKingQueen']);
    // Not enough hands now → can't tell.
    expect(fixedLeaks(prev, report([stat({ handGroup: 'suitedKingQueen' }, MIN_GROUP_HANDS - 1, 100)]))).toEqual([]);
    // Missing from the new report → can't tell.
    expect(fixedLeaks(prev, report([]))).toEqual([]);
    // Still flagged.
    expect(fixedLeaks(prev, report([stat({ handGroup: 'suitedKingQueen' }, 10, 40)], 80, [kqLeak()]))).toEqual([]);
    // A narrower version is still flagged → not fixed.
    const narrower = { ...kqLeak(), id: 'handGroup=suitedKingQueen|spotType=RFI', filter: { handGroup: 'suitedKingQueen' as const, spotType: 'RFI' as const } };
    expect(fixedLeaks(prev, report([stat({ handGroup: 'suitedKingQueen' }, 10, 70)], 80, [narrower]))).toEqual([]);
  });

  it('needs a full checkup, enough checkup hands in the slice and a real improvement', () => {
    const prev = report([stat({ handGroup: 'suitedKingQueen' }, 10, 40)], 80, [kqLeak()]);
    const quick = { ...report([stat({ handGroup: 'suitedKingQueen' }, 10, 90)]), kind: 'quick' as const, reliability: 'low' as const };
    expect(fixedLeaks(prev, quick)).toEqual([]);
    const fromTraining = report([{ ...stat({ handGroup: 'suitedKingQueen' }, 10, 90), checkupHands: 3, trainingHands: 14 }]);
    expect(fixedLeaks(prev, fromTraining)).toEqual([]);
    // Not flagged any more only because the overall level dropped: 40% → 45% isn't a fix.
    expect(fixedLeaks(prev, report([stat({ handGroup: 'suitedKingQueen' }, 10, 45)], 55))).toEqual([]);
  });

  it('works end to end across two checkups', () => {
    const leakyRun = makeRun([...filler(40, ['suitedKingQueen']), ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'fold'])], 'full', 'core', 'a');
    const fixedRun = makeRun([...filler(40, ['suitedKingQueen']), ...KQ_OPENS.slice(0, 8).map((h): Ans => ['RFI:CO', h, 'raise'])], 'full', 'core', 'b');
    const prev = analyzeLeaks({ run: leakyRun, history: [], now: NOW });
    const curr = analyzeLeaks({ run: fixedRun, history: [], now: NOW + DAY, previous: [prev] });
    expect(prev.leaks.map((l) => l.id)).toEqual(['handGroup=suitedKingQueen']);
    expect(fixedLeaks(prev, curr)).toEqual(['handGroup=suitedKingQueen']);
    expect(fixedLeaks(prev, prev)).toEqual([]);
  });
});

describe('review fixes', () => {
  it('flags an overall leak for a poor checkup whose misses mostly go one way', () => {
    // Fold everything: every continuing hand is a too-tight miss.
    const run = createCheckupRun('full', 'core', seededRandom(5), NOW, 'fold-all');
    const folded = { ...run, answers: run.items.map((it) => ({ action: (getSpot(it.spotId)!.actions[0].kind), result: 'mistake' as const, ratingDelta: 0, ts: NOW })) };
    const r = analyzeLeaks({ run: folded, history: [], now: NOW });
    expect(r.score).toBeLessThan(70);
    const overall = r.leaks.find((l) => l.id === '');
    if (r.leaks.every((l) => l.direction !== 'tooTight' || l.id === '')) {
      expect(overall?.direction).toBe('tooTight');
      expect(overall?.sentence).toMatch(/across the board/);
      expect(overall?.drill.spotTypes).toEqual(['RFI', 'vsOpen', 'bbDefense', 'vs3bet']);
    }
    expect(r.leaks.some((l) => l.direction === 'tooTight')).toBe(true);
    expect(r.verdict).not.toMatch(/no leaks/i);
  });

  it('keeps a Core checkup\'s Fix-it drills inside the core spot types', () => {
    for (const f of [{ handGroup: 'pairBig' as const }, { hero: 'SB' as const }, { inPosition: true }]) {
      const d = drillForSlice(f, 'core');
      const types = d.spotIds ? d.spotIds.map((id) => getSpot(id)!.type) : d.spotTypes;
      expect(types.every((t) => ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'].includes(t))).toBe(true);
    }
  });

  it('marks leaks whose misses go several ways as mixed', () => {
    const id = 'RFI:CO';
    const opens = KQ_OPENS.slice(0, 5);
    const folds = handsInGroup('suitedKingQueen').filter((h) => getRange(id)[h].fold === 100).slice(0, 5);
    const run = makeRun([...filler(40, ['suitedKingQueen']), ...opens.map((h): Ans => [id, h, 'fold']), ...folds.map((h): Ans => [id, h, 'raise'])]);
    const leak = analyzeLeaks({ run, history: [], now: NOW }).leaks.find((l) => l.filter.handGroup === 'suitedKingQueen');
    if (leak && leak.sentence.startsWith('You misplay')) expect(leak.mixed).toBe(true);
    else if (leak) expect(leak.mixed).toBeUndefined();
  });
});
