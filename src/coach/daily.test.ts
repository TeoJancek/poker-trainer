import { describe, expect, it } from 'vitest';
import type { Result } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { CORE_SPOT_TYPES, getSpot } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import { buildDailyRun, dailyFocus, dailyStreak, dailySummary, isDailyStale } from './daily';
import { addDays } from './dates';
import { emptyDeck, reviewCardId } from './review';
import { DAILY_LENGTH, type DailyDayResult, type DeckItem, type DeckRun, type Leak, type LeakReport, type ReviewDeck } from './types';

const TODAY = '2026-12-21';
const NOW = new Date(2026, 11, 21, 18, 0).getTime();
const DAY_MS = 86_400_000;

function deckWithDue(n: number, extra: [string, string, string][] = []): ReviewDeck {
  const deck = emptyDeck();
  const hands = ['K9o', 'Q8o', 'J7o', 'T6o', 'A2o', '96s', '85s', '74s'];
  const entries: [string, string, string][] = [
    ...hands.slice(0, n).map((h, i): [string, string, string] => ['RFI:CO', h, addDays(TODAY, -i)]),
    ...extra,
  ];
  entries.forEach(([spotId, hand, due], i) => {
    const id = reviewCardId(spotId, hand);
    deck.cards[id] = { id, spotId, hand, step: 0, due, addedAt: i, lapses: 0, reviews: 0 };
  });
  return deck;
}

const leak = (id: string, drill: Leak['drill']): Leak => ({
  id,
  filter: {},
  severity: 'big',
  severityScore: 1,
  direction: 'tooTight',
  title: `Leak ${id}`,
  sentence: '',
  hands: 10,
  accuracy: 40,
  gap: 30,
  correctCount: 4,
  examples: [],
  drill,
});

const SUITED_KINGS = ['K2s', 'K3s', 'K4s', 'K5s', 'K6s', 'K7s', 'K8s', 'K9s', 'KTs', 'KJs', 'KQs'];

const report = (leaks: Leak[]): LeakReport => ({
  id: 'rep',
  createdAt: NOW - DAY_MS,
  date: addDays(TODAY, -1),
  checkupId: 'c',
  kind: 'full',
  scope: 'core',
  reliability: 'normal',
  checkupHands: 60,
  score: 70,
  overallAccuracy: 70,
  trainingHands: 0,
  verdict: '',
  leaks,
  strengths: [],
  notEnoughData: false,
  slices: [],
});

const LEAKS = [
  leak('L1', { spotTypes: ['bbDefense'], positions: [], hands: SUITED_KINGS }),
  leak('L2', { spotTypes: ['vs3bet'], positions: [] }),
  leak('L3', { spotTypes: ['RFI'], positions: ['CO'], hands: ['A2o', 'A3o', 'A4o', 'A5o', 'A6o', 'A7o', 'A8o', 'A9o'] }),
  leak('L4', { spotTypes: ['vsOpen'], positions: [] }),
];

let seq = 0;
function rec(spotId: string, result: Result, ts: number, hand = 'AKo'): HistoryRecord {
  const spot = getSpot(spotId)!;
  return { id: String(seq++), ts, spotId, spotType: spot.type, hero: spot.hero, villain: spot.villain, hand, action: 'fold', result, ratingDelta: 0 };
}

const keys = (items: DeckItem[]) => items.map((i) => reviewCardId(i.spotId, i.hand));

describe('buildDailyRun', () => {
  it('5 due review cards + 5 hands from the top 3 leaks (round-robin), when ≥ 5 are due', () => {
    const run = buildDailyRun({ deck: deckWithDue(7), reports: [report(LEAKS)], history: [], today: TODAY, random: seededRandom(1), now: NOW });
    expect(run).toMatchObject({ kind: 'daily', date: TODAY, id: `daily-${TODAY}-${NOW}`, position: 0, finished: false, answers: [], startedAt: NOW });
    expect(run.items).toHaveLength(DAILY_LENGTH);
    const review = run.items.filter((i) => i.origin === 'review');
    expect(review).toHaveLength(5);
    // most overdue first: the card due 6 days ago leads
    expect(review.map((i) => i.hand)).toEqual(['85s', '96s', 'A2o', 'T6o', 'J7o']);
    expect(review.every((i) => i.reviewCardId === reviewCardId(i.spotId, i.hand))).toBe(true);
    const leakItems = run.items.filter((i) => i.origin === 'leak');
    expect(leakItems.map((i) => i.leakId)).toEqual(['L1', 'L2', 'L3', 'L1', 'L2']);
    expect(leakItems.map((i) => i.target)).toEqual(['Leak L1', 'Leak L2', 'Leak L3', 'Leak L1', 'Leak L2']);
    for (const it of leakItems) {
      const spot = getSpot(it.spotId)!;
      if (it.leakId === 'L1') {
        expect(spot.type).toBe('bbDefense');
        expect(SUITED_KINGS).toContain(it.hand);
      }
      if (it.leakId === 'L2') expect(spot.type).toBe('vs3bet');
      if (it.leakId === 'L3') expect(spot.id).toBe('RFI:CO');
    }
  });

  it('fewer due cards → more leak hands', () => {
    const run = buildDailyRun({ deck: deckWithDue(2), reports: [report(LEAKS)], history: [], today: TODAY, random: seededRandom(2), now: NOW });
    expect(run.items).toHaveLength(10);
    expect(run.items.filter((i) => i.origin === 'review')).toHaveLength(2);
    expect(run.items.filter((i) => i.origin === 'leak')).toHaveLength(8);
    const none = buildDailyRun({ deck: emptyDeck(), reports: [report(LEAKS)], history: [], today: TODAY, random: seededRandom(2), now: NOW });
    expect(none.items.filter((i) => i.origin === 'leak')).toHaveLength(10);
  });

  it('ignores cards not yet due and cards whose spot no longer exists', () => {
    const deck = deckWithDue(1, [
      ['RFI:UTG', 'K9o', addDays(TODAY, 1)],
      ['removed:SPOT', 'AA', addDays(TODAY, -30)],
    ]);
    const run = buildDailyRun({ deck, reports: [report(LEAKS)], history: [], today: TODAY, random: seededRandom(3), now: NOW });
    expect(run.items.filter((i) => i.origin === 'review').map((i) => i.reviewCardId)).toEqual(['RFI:CO|K9o']);
    expect(run.items).toHaveLength(10);
  });

  it('no report (or no leaks) → the weakest spots', () => {
    const t = NOW - 5 * DAY_MS;
    const history = [
      ...Array.from({ length: 12 }, (_, i) => rec('bbDefense:BB:BTN', i < 3 ? 'correct' : 'mistake', t + i)),
      ...Array.from({ length: 12 }, (_, i) => rec('vsOpen:BTN:CO', i < 6 ? 'correct' : 'mistake', t + 100 + i)),
      ...Array.from({ length: 12 }, (_, i) => rec('RFI:UTG', 'correct', t + 200 + i)),
      ...Array.from({ length: 12 }, (_, i) => rec('RFI:SB', i < 11 ? 'correct' : 'mistake', t + 300 + i)),
      ...Array.from({ length: 5 }, (_, i) => rec('vs3bet:UTG:BB', 'mistake', t + 400 + i)), // < 10 hands: ignored
    ];
    for (const r of [undefined, report([])]) {
      const run = buildDailyRun({ deck: emptyDeck(), reports: r ? [r] : [], history, today: TODAY, random: seededRandom(4), now: NOW });
      expect(run.items).toHaveLength(10);
      expect(run.items.every((i) => i.origin === 'weak')).toBe(true);
      expect(run.items.slice(0, 3).map((i) => i.spotId)).toEqual(['bbDefense:BB:BTN', 'vsOpen:BTN:CO', 'RFI:SB']);
      expect(new Set(run.items.map((i) => i.spotId))).toEqual(new Set(['bbDefense:BB:BTN', 'vsOpen:BTN:CO', 'RFI:SB']));
      for (const it of run.items) expect(it.target).toBe(getSpot(it.spotId)!.title);
    }
  });

  it('a brand-new user gets a warm-up mix of the core spot types', () => {
    const run = buildDailyRun({ deck: emptyDeck(), history: [], today: TODAY, random: seededRandom(5), now: NOW });
    expect(run.items).toHaveLength(10);
    expect(run.items.every((i) => i.origin === 'weak' && i.target === 'Warm-up')).toBe(true);
    const types = run.items.map((i) => getSpot(i.spotId)!.type);
    expect(types.every((t) => CORE_SPOT_TYPES.includes(t))).toBe(true);
    expect(new Set(types)).toEqual(new Set(CORE_SPOT_TYPES));
  });

  it('always exactly 10 hands with no duplicate spot + hand, for many seeds', () => {
    const tiny = report([leak('T', { spotTypes: ['RFI'], positions: [], spotIds: ['RFI:BTN'], hands: ['AA', 'KK'] })]);
    for (let seed = 1; seed <= 40; seed++) {
      for (const input of [
        { deck: deckWithDue(seed % 8), reports: [report(LEAKS)] },
        { deck: deckWithDue(3, [['RFI:BTN', 'AA', TODAY]]), reports: [tiny] },
        { deck: emptyDeck(), reports: [] },
      ]) {
        const run = buildDailyRun({ ...input, history: [], today: TODAY, random: seededRandom(seed), now: NOW });
        expect(run.items).toHaveLength(DAILY_LENGTH);
        expect(new Set(keys(run.items)).size).toBe(DAILY_LENGTH);
      }
    }
  });

  it('a leak that runs out of new hands is topped up with a warm-up', () => {
    const tiny = report([leak('T', { spotTypes: ['RFI'], positions: [], spotIds: ['RFI:BTN'], hands: ['AA', 'KK'] })]);
    const run = buildDailyRun({ deck: emptyDeck(), reports: [tiny], history: [], today: TODAY, random: seededRandom(9), now: NOW });
    const leakHands = run.items.filter((i) => i.origin === 'leak').map((i) => i.hand).sort();
    expect(leakHands).toEqual(['AA', 'KK']);
    expect(run.items.filter((i) => i.target === 'Warm-up')).toHaveLength(8);
  });

  it('is deterministic with a seeded random', () => {
    const input = { deck: deckWithDue(3), reports: [report(LEAKS)], history: [], today: TODAY, now: NOW };
    expect(buildDailyRun({ ...input, random: seededRandom(11) })).toEqual(buildDailyRun({ ...input, random: seededRandom(11) }));
    expect(buildDailyRun({ ...input, random: seededRandom(11) })).not.toEqual(buildDailyRun({ ...input, random: seededRandom(12) }));
  });
});

describe('isDailyStale', () => {
  it('rebuilds for a new day', () => {
    const run = buildDailyRun({ deck: emptyDeck(), history: [], today: TODAY, random: seededRandom(1), now: NOW });
    expect(isDailyStale(undefined, TODAY)).toBe(true);
    expect(isDailyStale(run, TODAY)).toBe(false);
    expect(isDailyStale(run, addDays(TODAY, 1))).toBe(true);
  });
});

const done = (dates: string[]): Record<string, DailyDayResult> =>
  Object.fromEntries(dates.map((d) => [d, { score: 8, total: 10, completedAt: 0, summary: '' }]));

describe('dailyStreak', () => {
  it('counts consecutive days ending today', () => {
    expect(dailyStreak(done(['2026-12-19', '2026-12-20', '2026-12-21']), TODAY)).toEqual({ current: 3, best: 3, doneToday: true });
  });

  it('is still alive until the day ends when today is not done yet', () => {
    expect(dailyStreak(done(['2026-12-19', '2026-12-20']), TODAY)).toEqual({ current: 2, best: 2, doneToday: false });
  });

  it('a missed day breaks it', () => {
    expect(dailyStreak(done(['2026-12-18', '2026-12-19']), TODAY)).toEqual({ current: 0, best: 2, doneToday: false });
    expect(dailyStreak(done(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-21']), TODAY)).toEqual({ current: 1, best: 3, doneToday: true });
    expect(dailyStreak({}, TODAY)).toEqual({ current: 0, best: 0, doneToday: false });
  });

  it('tracks the best run ever, across months, years and leap days', () => {
    const days = done(['2027-12-30', '2027-12-31', '2028-01-01', '2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02', '2028-03-10']);
    expect(dailyStreak(days, '2028-03-10')).toEqual({ current: 1, best: 4, doneToday: true });
    expect(dailyStreak(days, '2028-01-02')).toMatchObject({ current: 3, doneToday: false });
  });

  it('works across the DST changes (23h / 25h days)', () => {
    expect(dailyStreak(done(['2026-03-28', '2026-03-29', '2026-03-30']), '2026-03-30').current).toBe(3);
    expect(dailyStreak(done(['2026-10-24', '2026-10-25', '2026-10-26']), '2026-10-27')).toEqual({ current: 3, best: 3, doneToday: false });
  });

  it('the day after the streak lapses at midnight', () => {
    const days = done(['2026-12-20']);
    expect(dailyStreak(days, '2026-12-21').current).toBe(1); // still alive on the 21st
    expect(dailyStreak(days, '2026-12-22').current).toBe(0); // gone once the 21st has ended
  });
});

/** A finished-ish daily run over the given spots with the given results, started at `startedAt`. */
function runOf(spec: [spotId: string, result: Result | null][], startedAt = NOW): DeckRun {
  const items: DeckItem[] = spec.map(([spotId], i) => ({ spotId, hand: `h${i}`, cards: [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 's' }], origin: 'leak' }));
  const answers = spec.flatMap(([, result], i) => (result ? [{ action: 'fold' as const, result, ratingDelta: 0, ts: startedAt + i }] : []));
  return { id: 'd', kind: 'daily', date: TODAY, items, answers, position: items.length - 1, finished: true, startedAt, updatedAt: startedAt };
}

const BB = 'bbDefense:BB:BTN';
const V3 = 'vs3bet:CO:BTN';

describe('dailySummary', () => {
  // 6 BB defense hands (5 correct, 1 mistake → 83%) + 4 vs-3-bet hands (3 correct).
  const run = runOf([
    [BB, 'correct'], [BB, 'correct'], [BB, 'correct'], [BB, 'correct'], [BB, 'correct'], [BB, 'mistake'],
    [V3, 'correct'], [V3, 'correct'], [V3, 'correct'], [V3, 'mistake'],
  ]);

  it('finds the focus spot type', () => {
    expect(dailyFocus(run)).toBe('bbDefense');
  });

  it('"improving" when the run beats the previous 30 days by ≥ 5 points', () => {
    const before = Array.from({ length: 10 }, (_, i) => rec(BB, i < 6 ? 'correct' : 'mistake', NOW - 2 * DAY_MS + i)); // 60%
    expect(dailySummary(run, before)).toBe('8/10 — BB Defense improving');
  });

  it('"needs work" when it trails by ≥ 5, "steady" in between', () => {
    const strong = Array.from({ length: 10 }, (_, i) => rec(BB, i < 10 ? 'correct' : 'mistake', NOW - DAY_MS + i)); // 100%
    expect(dailySummary(run, strong)).toBe('8/10 — BB Defense needs work');
    const similar = Array.from({ length: 6 }, (_, i) => rec(BB, i < 5 ? 'correct' : 'mistake', NOW - DAY_MS + i)); // 83%
    expect(dailySummary(run, similar)).toBe('8/10 — BB Defense steady');
  });

  it('ignores this run’s own answers, other spot types and anything older than 30 days', () => {
    const own = run.answers.map((a, i) => rec(run.items[i].spotId, a.result, a.ts));
    const old = Array.from({ length: 10 }, (_, i) => rec(BB, 'mistake', NOW - 31 * DAY_MS + i));
    const other = Array.from({ length: 10 }, (_, i) => rec(V3, 'mistake', NOW - DAY_MS + i));
    expect(dailySummary(run, [...old, ...other, ...own])).toBe('8/10 — focus: BB Defense');
  });

  it('half points, other spot types and a perfect run', () => {
    const v3run = runOf([[V3, 'mixed'], [V3, 'correct'], [V3, 'mistake'], [V3, 'correct'], [BB, 'correct'], [V3, 'correct'], [V3, 'correct'], [V3, 'correct'], [V3, 'correct'], [V3, 'mistake']]);
    const before = Array.from({ length: 10 }, (_, i) => rec(V3, 'correct', NOW - DAY_MS + i));
    expect(dailySummary(v3run, before)).toBe('7.5/10 — vs 3-bet needs work');
    const perfect = runOf(Array.from({ length: 10 }, () => [BB, 'correct'] as [string, Result]));
    expect(dailySummary(perfect, [])).toBe('10/10 — perfect run!');
  });
});
