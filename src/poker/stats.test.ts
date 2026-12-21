import { describe, expect, it } from 'vitest';
import type { Result } from './grading';
import type { HistoryRecord } from './history';
import { bestStreak, currentStreak, groupBy, summarize, weakestSpots } from './stats';

let n = 0;
const rec = (result: Result, spotId = 'RFI:UTG'): HistoryRecord => ({
  id: String(n++),
  ts: n,
  spotId,
  spotType: 'RFI',
  hero: 'UTG',
  hand: 'AA',
  action: 'raise',
  result,
  ratingDelta: 0,
});

describe('stats', () => {
  it('summarizes with half credit for mixed', () => {
    const s = summarize([rec('correct'), rec('mixed'), rec('mistake'), rec('correct')]);
    expect(s).toMatchObject({ total: 4, correct: 2, mixed: 1, mistakes: 1 });
    expect(s.accuracy).toBeCloseTo(62.5);
  });

  it('computes streaks', () => {
    const h = [rec('correct'), rec('correct'), rec('mixed'), rec('mistake'), rec('correct'), rec('correct')];
    expect(currentStreak(h)).toBe(2);
    expect(bestStreak(h)).toBe(3);
    expect(currentStreak([])).toBe(0);
  });

  it('groups by key', () => {
    const g = groupBy([rec('correct', 'a'), rec('mistake', 'b'), rec('correct', 'a')], (r) => r.spotId);
    expect(g.get('a')?.total).toBe(2);
    expect(g.get('b')?.accuracy).toBe(0);
  });

  it('finds weakest spots with at least 10 hands', () => {
    const h = [
      ...Array.from({ length: 10 }, (_, i) => rec(i < 3 ? 'correct' : 'mistake', 'weak')),
      ...Array.from({ length: 10 }, () => rec('correct', 'strong')),
      ...Array.from({ length: 5 }, () => rec('mistake', 'few')),
    ];
    const weak = weakestSpots(h);
    expect(weak.map((w) => w.spotId)).toEqual(['weak', 'strong']);
    expect(weak[0].accuracy).toBe(30);
  });
});
