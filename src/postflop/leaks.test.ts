import { describe, expect, it } from 'vitest';
import type { Result } from '../poker/grading';
import { analyzePostflopLeaks, missDirection, summarizePostflop } from './leaks';
import { POSTFLOP_LESSON_IDS, type PostflopChoice, type PostflopGroup, type PostflopRecord } from './types';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const RIVER_BET = 'pf1:river:BTNvBB:caller:9s8s:Qs9d4h2cKd:x-b33-c/x-x/x-b33';
const RIVER_OPEN = 'pf1:river:BTNvBB:pfr:QsJs:Ts9h4c2dKc:x-b33-c/x-b75-c/x';
const CBET = 'pf1:cbet:BTNvBB:pfr:KsKd:7h2c4d:x';
const VS_CBET = 'pf1:vsCbet:BTNvBB:caller:9s8s:Kh9d3c:x-b33';

let serial = 0;
const record = (scenarioId: string, group: PostflopGroup, choice: PostflopChoice, best: PostflopChoice, result: Result, extra: Partial<PostflopRecord> = {}): PostflopRecord => ({
  id: `r${serial++}`,
  ts: NOW - DAY + serial,
  scenarioId,
  group,
  choice,
  best,
  result,
  equity: 0.4,
  ...extra,
});
const times = (n: number, make: (i: number) => PostflopRecord) => Array.from({ length: n }, (_, i) => make(i));

const GROUPS: PostflopGroup[] = ['weakPair', 'topPair', 'air'];
/** Good answers elsewhere, so the overall level is high. */
const solid = () => [...times(20, (i) => record(CBET, GROUPS[i % 3], 'b50', 'b50', 'correct')), ...times(20, (i) => record(VS_CBET, GROUPS[i % 3], 'call', 'call', 'correct'))];
const riverFolds = () => times(9, (i) => record(RIVER_BET, GROUPS[i % 3], i < 3 ? 'call' : 'fold', 'call', i < 3 ? 'correct' : 'mistake'));

describe('missDirection', () => {
  it('names the way an answer missed', () => {
    expect(missDirection('fold', 'call')).toBe('overFold');
    expect(missDirection('fold', 'raise')).toBe('overFold');
    expect(missDirection('call', 'fold')).toBe('overCall');
    expect(missDirection('call', 'raise')).toBe('tooPassive');
    expect(missDirection('check', 'b75')).toBe('tooPassive');
    expect(missDirection('b75', 'check')).toBe('tooAggressive');
    expect(missDirection('raise', 'fold')).toBe('tooAggressive');
    expect(missDirection('b100', 'b33')).toBe('wrongSize');
    expect(missDirection('allin', 'raise')).toBe('wrongSize');
    expect(missDirection('call', 'call')).toBeUndefined();
  });
});

describe('analyzePostflopLeaks', () => {
  it('finds folding too much to river bets, once', () => {
    const leaks = analyzePostflopLeaks([...solid(), ...riverFolds()], NOW);
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toMatchObject({
      direction: 'overFold',
      title: 'River bets: folding too much',
      sentence: 'You over-fold to river bets: 3 of 9 good.',
      hands: 9,
      accuracy: 33,
      severity: 'big',
      lessonId: POSTFLOP_LESSON_IDS.equity,
      drill: { drills: ['river'], matchups: [], facingBet: true, label: 'Fix: River bets' },
    });
    expect(leaks[0].examples).toEqual([{ scenarioId: RIVER_BET, choice: 'fold', result: 'mistake' }]);
    expect(analyzePostflopLeaks([...solid(), ...riverFolds()], NOW)[0].id).toBe(leaks[0].id);
  });

  it('points at the hand group when that is where the misses are', () => {
    const passive = times(10, (i) => record(i % 2 ? CBET : RIVER_OPEN, 'monster', 'check', 'b75', 'mistake'));
    const [leak] = analyzePostflopLeaks([...solid(), ...solid(), ...times(30, (i) => record(RIVER_OPEN, GROUPS[i % 3], 'b75', 'b75', 'correct')), ...passive], NOW);
    expect(leak).toMatchObject({ direction: 'tooPassive', drill: { drills: [], groups: ['monster'] } });
    expect(leak.sentence).toBe('You play too passively with two pair or better: 0 of 10 good.');
  });

  it('needs enough recent answers that were not reviews', () => {
    expect(analyzePostflopLeaks([], NOW)).toEqual([]);
    expect(analyzePostflopLeaks([...solid(), ...riverFolds().slice(2)], NOW)).toEqual([]);
    expect(analyzePostflopLeaks([...solid(), ...riverFolds().map((r) => ({ ...r, ts: NOW - 40 * DAY }))], NOW)).toEqual([]);
    expect(analyzePostflopLeaks([...solid(), ...riverFolds().map((r) => ({ ...r, source: 'review' as const }))], NOW)).toEqual([]);
    expect(analyzePostflopLeaks(solid(), NOW)).toEqual([]);
  });

  it('skips records it can’t read', () => {
    expect(analyzePostflopLeaks(times(20, () => record('pf1:gone', 'air', 'fold', 'call', 'mistake')), NOW)).toEqual([]);
  });

  it('caps the list and keeps every field usable', () => {
    const bad = [RIVER_BET, RIVER_OPEN, CBET, VS_CBET].flatMap((id, n) => times(24, (i) => record(id, (['weakPair', 'topPair', 'air', 'monster', 'overpair', 'strongDraw'] as const)[(i + n) % 6], 'fold', 'call', i % 3 ? 'mistake' : 'mixed')));
    const leaks = analyzePostflopLeaks(bad, NOW);
    expect(leaks.length).toBeGreaterThan(0);
    expect(leaks.length).toBeLessThanOrEqual(4);
    expect(new Set(leaks.map((l) => l.id)).size).toBe(leaks.length);
    for (const l of leaks) {
      expect(l.examples.length).toBeLessThanOrEqual(3);
      expect(Object.values(POSTFLOP_LESSON_IDS)).toContain(l.lessonId);
      expect(l.sentence).toMatch(/^You .*: \d+ of \d+ good\.$/);
      expect(l.sentence).not.toMatch(/—|undefined/);
    }
    expect(leaks.map((l) => l.severityScore)).toEqual(leaks.map((l) => l.severityScore).sort((a, b) => b - a));
  });
});

describe('summarizePostflop', () => {
  it('adds up by drill and group', () => {
    const summary = summarizePostflop([...riverFolds(), record(CBET, 'overpair', 'b33', 'b50', 'mixed')]);
    expect(summary).toMatchObject({ total: 10, accuracy: 35 });
    expect(summary.byDrill.river).toEqual({ total: 9, accuracy: 33 });
    expect(summary.byGroup.overpair).toEqual({ total: 1, accuracy: 50 });
    expect(summary.byDrill.turn).toEqual({ total: 0, accuracy: 0 });
    expect(summarizePostflop([])).toMatchObject({ total: 0, accuracy: 0 });
  });
});
