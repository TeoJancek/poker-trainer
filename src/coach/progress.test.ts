import { describe, expect, it } from 'vitest';
import type { Result } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { getSpot } from '../poker/spots';
import { handsPerDay, ratingSeries, weekRanges, weeklyBySpotType, weeklyTotals } from './progress';

let seq = 0;
/** A record at a LOCAL date/time (so the tests don't depend on the machine's time zone). */
function rec(when: [number, number, number, number?, number?], opts: { spotId?: string; result?: Result; delta?: number } = {}): HistoryRecord {
  const [y, m, d, h = 12, min = 0] = when;
  const spot = getSpot(opts.spotId ?? 'RFI:UTG')!;
  return {
    id: String(seq++),
    ts: new Date(y, m - 1, d, h, min).getTime(),
    spotId: spot.id,
    spotType: spot.type,
    hero: spot.hero,
    villain: spot.villain,
    hand: 'AKo',
    action: 'raise',
    result: opts.result ?? 'correct',
    ratingDelta: opts.delta ?? 0,
  };
}

describe('ratingSeries', () => {
  it('reconstructs end-of-day ratings backwards from the current rating', () => {
    const history = [
      rec([2026, 12, 1, 10], { delta: 5 }),
      rec([2026, 12, 1, 23, 59], { delta: -2 }),
      rec([2026, 12, 3, 0, 0], { delta: 4.25 }),
      rec([2026, 12, 3, 9], { delta: 1.05 }),
      rec([2026, 12, 7, 8], { delta: -3 }),
    ];
    // Current rating 1020 → end of Dec 7 = 1020, Dec 3 = 1023, Dec 1 = 1023 − 5.3 = 1017.7.
    expect(ratingSeries(history, 1020)).toEqual([
      { date: '2026-12-01', rating: 1017.7, hands: 2 },
      { date: '2026-12-03', rating: 1023, hands: 2 },
      { date: '2026-12-07', rating: 1020, hands: 1 },
    ]);
  });

  it('works on trimmed history (start ≠ 1000), unsorted input, and empty history', () => {
    const history = [rec([2026, 6, 2], { delta: 10 }), rec([2026, 6, 1], { delta: 10 })];
    expect(ratingSeries(history, 1500)).toEqual([
      { date: '2026-06-01', rating: 1490, hands: 1 },
      { date: '2026-06-02', rating: 1500, hands: 1 },
    ]);
    expect(ratingSeries([], 1000)).toEqual([]);
  });

  it('splits days at local midnight', () => {
    const series = ratingSeries([rec([2026, 3, 28, 23, 59], { delta: 1 }), rec([2026, 3, 29, 0, 0], { delta: 1 })], 1002);
    expect(series.map((p) => p.date)).toEqual(['2026-03-28', '2026-03-29']);
  });
});

describe('weeklyBySpotType', () => {
  // Wednesday 2026-12-23. This week = Mon 21 … Wed 23, last week = Mon 14 … Sun 20.
  const TODAY = '2026-12-23';

  it('uses Monday–Sunday local weeks', () => {
    expect(weekRanges(TODAY)).toEqual({ thisWeek: ['2026-12-21', '2026-12-23'], lastWeek: ['2026-12-14', '2026-12-20'] });
    expect(weekRanges('2026-12-21').thisWeek).toEqual(['2026-12-21', '2026-12-21']);
    expect(weekRanges('2027-01-03')).toEqual({ thisWeek: ['2026-12-28', '2027-01-03'], lastWeek: ['2026-12-21', '2026-12-27'] });
  });

  it('splits answers into this week and last week, per spot type in SPOT_TYPES order', () => {
    const BB = 'bbDefense:BB:BTN';
    const history = [
      rec([2026, 12, 13, 23, 59], { spotId: BB }), // Sunday before last week → ignored
      rec([2026, 12, 14, 0, 0], { spotId: BB, result: 'mistake' }), // last week starts
      rec([2026, 12, 20, 23, 59], { spotId: BB, result: 'correct' }), // last week ends
      rec([2026, 12, 21, 0, 0], { spotId: BB, result: 'mixed' }), // this week starts
      rec([2026, 12, 23, 22], { spotId: 'RFI:CO' }),
      rec([2026, 12, 24, 1], { spotId: 'vs3bet:CO:BTN' }), // future → ignored
      rec([2026, 11, 30], { spotId: 'squeeze:BTN:HJ+CO' }), // too old → ignored
    ];
    const weekly = weeklyBySpotType(history, TODAY);
    expect(weekly.map((w) => w.spotType)).toEqual(['RFI', 'bbDefense']);
    const [rfi, bb] = weekly;
    expect(rfi.lastWeek).toBeUndefined();
    expect(rfi.thisWeek).toMatchObject({ total: 1, accuracy: 100 });
    expect(bb.lastWeek).toMatchObject({ total: 2, correct: 1, mistakes: 1, accuracy: 50 });
    expect(bb.thisWeek).toMatchObject({ total: 1, mixed: 1, accuracy: 50 });
    expect(weeklyBySpotType([], TODAY)).toEqual([]);
  });

  it('weekly totals', () => {
    const history = [rec([2026, 12, 15]), rec([2026, 12, 22], { result: 'mistake' }), rec([2026, 12, 22])];
    const t = weeklyTotals(history, TODAY);
    expect(t.thisWeek).toMatchObject({ total: 2, accuracy: 50 });
    expect(t.lastWeek).toMatchObject({ total: 1, accuracy: 100 });
  });
});

describe('handsPerDay', () => {
  it('counts answers per local day', () => {
    const history = [rec([2026, 12, 1, 0, 0]), rec([2026, 12, 1, 23, 59]), rec([2026, 12, 2, 0, 1]), rec([2028, 2, 29])];
    expect(handsPerDay(history)).toEqual({ '2026-12-01': 2, '2026-12-02': 1, '2028-02-29': 1 });
    expect(handsPerDay([])).toEqual({});
  });
});
