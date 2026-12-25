import { describe, expect, it } from 'vitest';
import { RESULT_SCORE, type Result } from '../poker/grading';
import { analyze } from './analyze';
import { dealScenario } from './drill';
import { seededRng } from './random';
import { parseScenario, situationOf } from './scenario';
import { POSTFLOP_DRILLS, type PostflopChoice, type ScenarioAnalysis } from './types';

type Expected = Partial<Record<Result | 'fine', PostflopChoice[]>>;

/** [what, scenario, expected]. `fine` = Good or OK. */
const CASES: [string, string, Expected][] = [
  // C-bets
  ['overpair on a dry flop bets', 'cbet:BTNvBB:pfr:KsKd:7h2c4d:x', { correct: ['b33', 'b50'], mistake: ['allin'] }],
  ['top pair top kicker on a dry flop bets', 'cbet:BTNvBB:pfr:AsKd:Kh7c2d:x', { correct: ['b33', 'b50'], fine: ['b75'], mistake: ['allin'] }],
  ['a nut flush draw can bet as a bluff', 'cbet:BTNvBB:pfr:Ah5h:Kh9h3c:x', { correct: ['b33'], fine: ['check', 'b50'], mistake: ['allin'] }],
  ['queen high on a dry ace-high flop: small bet or check', 'cbet:BTNvBB:pfr:QsJd:Ah7c2d:x', { correct: ['b33'], fine: ['check'], mistake: ['b100', 'allin'] }],
  ['nothing on a wet low flop gives up', 'cbet:BTNvBB:pfr:AsKd:8h7h6d:x', { correct: ['check'], mistake: ['b100', 'allin'] }],
  ['a small pair below an ace keeps the pot small', 'cbet:BTNvBB:pfr:3s3d:Ah7c2d:x', { correct: ['check', 'b33'], mistake: ['b100', 'allin'] }],
  ['a set on a dry flop can bet any size', 'cbet:COvBB:pfr:KsKc:3hKd6h:x', { correct: ['b33', 'b50', 'b75', 'b100'], mistake: ['allin'] }],
  ['a small bluff isn’t worse than a bigger one', 'cbet:COvBTN:pfr:AhJs:8c7cQs:', { correct: ['check'], fine: ['b33', 'b50'], mistake: ['allin'] }],
  ['a set on a wet flop bets big', 'cbet:BTNvBB:pfr:8s8d:8h7h5c:x', { correct: ['b75'], fine: ['b50', 'b100'], mistake: ['check', 'allin'] }],
  ['jacks on a wet low flop bet, out of position too', 'cbet:COvBTN:pfr:JsJd:9h7h4c:', { correct: ['b75'], fine: ['b50'], mistake: ['allin'] }],
  // Facing a c-bet
  ['an open-ender just short of the price may call', 'vsCbet:COvBB:caller:9c8c:7hTd7s:x-b100', { correct: ['raise'], fine: ['call'], mistake: ['fold'] }],
  ['top pair never folds to a c-bet', 'vsCbet:BTNvBB:caller:AhTd:Ts6c2d:x-b75', { correct: ['call'], mistake: ['fold', 'allin'] }],
  ['nothing folds to a pot-sized c-bet', 'vsCbet:BTNvBB:caller:7s6s:AhKdQc:x-b100', { correct: ['fold'], mistake: ['call', 'raise', 'allin'] }],
  ['second pair calls a small c-bet', 'vsCbet:BTNvBB:caller:9s8s:Kh9d3c:x-b33', { correct: ['call'], mistake: ['fold', 'allin'] }],
  ['a set raises or slow-plays, never folds', 'vsCbet:BTNvBB:caller:5s5d:Kh5c2d:x-b50', { correct: ['raise', 'call'], mistake: ['fold', 'allin'] }],
  ['a flush draw continues in position', 'vsCbet:COvBTN:caller:JhTh:Kh7h2c:b75', { correct: ['call'], mistake: ['fold', 'allin'] }],
  ['an open-ended draw doesn’t fold to a half-pot bet', 'vsCbet:BTNvBB:caller:9s8d:Th7c2s:x-b50', { correct: ['call'], fine: ['raise'], mistake: ['fold'] }],
  ['low underpair folds to a pot-sized bet on a wet flop', 'vsCbet:BTNvBB:caller:3s3d:9c6d8c:x-b100', { correct: ['fold'], mistake: ['raise', 'allin'] }],
  // Turn
  ['aces bet again on a safe turn', 'turn:BTNvBB:pfr:AsAd:Qs8h4h2c:x-b33-c/x', { correct: ['b50', 'b75'], mistake: ['allin'] }],
  ['a big draw can barrel', 'turn:BTNvBB:pfr:AhTh:Kh8h3c2d:x-b33-c/x', { fine: ['check', 'b50', 'b75'], mistake: ['allin'] }],
  ['second pair slows down', 'turn:BTNvBB:pfr:9s8s:Kh9d3cQs:x-b33-c/x', { correct: ['check'], mistake: ['b100', 'allin'] }],
  ['top pair calls a second barrel', 'turn:BTNvBB:caller:QhTd:Qs8h4h2c:x-b50-c/x-b75', { correct: ['call'], mistake: ['fold', 'allin'] }],
  ['nut flush draw calls a second barrel', 'turn:BTNvBB:caller:Ah5h:Qs8h4h2c:x-b50-c/x-b75', { correct: ['call'], mistake: ['fold'] }],
  ['nothing folds to a pot-sized second barrel', 'turn:BTNvBB:caller:Js9s:Ah8c4dKd:x-b33-c/x-b100', { correct: ['fold'], mistake: ['call', 'raise', 'allin'] }],
  ['a turned straight raises the second barrel', 'turn:COvBTN:caller:9s8s:Td7c2h6h:b50-c/b75', { correct: ['raise'], fine: ['call'], mistake: ['fold'] }],
  // River
  ['the nuts never check behind', 'river:BTNvBB:pfr:QsJs:Ts9h4c2dKc:x-b33-c/x-b75-c/x', { correct: ['b75', 'b100'], mistake: ['check'] }],
  ['the nuts never fold', 'river:BTNvBB:caller:QsJs:Ts9h4c2dKc:x-b33-c/x-b75-c/x-b100', { fine: ['raise'], mistake: ['fold'] }],
  ['nothing folds to a pot-sized river bet', 'river:BTNvBB:caller:7h6h:Qs8h4h2cKd:x-b33-c/x-b75-c/x-b100', { correct: ['fold'], mistake: ['call', 'raise', 'allin'] }],
  ['middle pair calls a small river bet', 'river:BTNvBB:caller:9s8s:Qs9d4h2cKd:x-b33-c/x-x/x-b33', { correct: ['call'], mistake: ['fold', 'raise', 'allin'] }],
  ['a missed draw may bluff the river or give up', 'river:BTNvBB:pfr:7h6h:Qs8h4h2cAd:x-b33-c/x-b75-c/x', { correct: ['b75'], fine: ['check'], mistake: ['allin'] }],
  ['middle pair checks back the river', 'river:BTNvBB:pfr:9s8s:Kh9d3cQs2h:x-b33-c/x-x/x', { correct: ['check'], mistake: ['b75', 'b100', 'allin'] }],
  ['aces value-bet the river', 'river:BTNvBB:pfr:AsAd:Qs8h4h2c9d:x-b33-c/x-b75-c/x', { correct: ['b50'], fine: ['b33', 'b75'], mistake: ['allin'] }],
  ['two pair on a four-straight board can’t bet for value', 'river:COvBB:caller:9s8s:8h9dQsKsTh:x-b75-c/x-x/', { correct: ['check'], mistake: ['b100', 'allin'] }],
];

const resultOf = (a: ScenarioAnalysis, choice: PostflopChoice) => a.options.find((o) => o.choice === choice)?.result;

describe('grading: spots a good player would agree on', () => {
  it.each(CASES)('%s', (_, id, expected) => {
    const analysis = analyze(`pf1:${id}`);
    for (const grade of ['correct', 'mixed', 'mistake'] as const) for (const choice of expected[grade] ?? []) expect(`${choice} ${resultOf(analysis, choice)}`).toBe(`${choice} ${grade}`);
    for (const choice of expected.fine ?? []) expect(['correct', 'mixed'], choice).toContain(resultOf(analysis, choice));
  });

  it('covers every drill type', () => {
    for (const drill of POSTFLOP_DRILLS) expect(CASES.filter(([, id]) => id.startsWith(`${drill}:`)).length, drill).toBeGreaterThanOrEqual(6);
  });
});

describe('analyze', () => {
  it('is deterministic', () => {
    const id = 'pf1:turn:BTNvBB:pfr:AhTh:Kh8h3c2d:x-b33-c/x';
    expect(analyze(id)).toEqual(analyze(id));
  });

  it('throws on an invalid id', () => {
    expect(() => analyze('pf1:nope')).toThrow();
  });

  it('answers odd but legal lines (raises, all-ins, chips nearly in)', () => {
    for (const id of [
      'cbet:COvBTN:pfr:AhKd:Qs7h2c:',
      'turn:BTNvBB:pfr:AhKd:Qs7h2cKs:x-b100-raise-c/x', // a check-raised pot
      'turn:BTNvBB:caller:QhJd:Qs7h2cKs:x-b100-raise-c/x-allin',
      'river:COvBTN:caller:AhKd:Qs7h2cKs3d:b100-raise-c/b100-c/allin',
      'river:BTNvBB:caller:AhKd:Kh7h7c7sAd:x-x/x-x/',
    ]) {
      const a = analyze(`pf1:${id}`);
      expect(a.options.every((o) => Number.isFinite(o.ev) && o.explanation.length > 0), id).toBe(true);
    }
  });
});

describe('sweep over dealt questions', () => {
  const random = seededRng(2024);
  const ids = Array.from({ length: 500 }, () => dealScenario({ drills: [], matchups: [] }, random));
  const spots = ids.map((id) => ({ id, analysis: analyze(id), situation: situationOf(parseScenario(id)!) }));

  it('has sane numbers and one option per legal action', () => {
    for (const { id, analysis: a, situation } of spots) {
      expect(a.scenarioId).toBe(id);
      expect(a.options.map((o) => o.choice), id).toEqual(situation.options.map((o) => o.choice));
      expect(a.potOdds !== undefined, id).toBe(situation.toCall > 0);
      for (const x of [a.equity, a.rangeEquity, a.potOdds ?? 0]) expect(x >= 0 && x <= 1, id).toBe(true);
      for (const o of a.options) {
        expect(Number.isFinite(o.ev) && Math.abs(o.ev) <= 200, `${id} ${o.choice}`).toBe(true);
        const bets = !['fold', 'check', 'call'].includes(o.choice);
        expect(o.foldFrequency !== undefined && o.equityWhenCalled !== undefined, id).toBe(bets);
        if (bets) expect(o.foldFrequency! >= 0 && o.foldFrequency! <= 1 && o.equityWhenCalled! >= 0 && o.equityWhenCalled! <= 1, id).toBe(true);
        if (o.choice === 'fold') expect(o.ev).toBe(0);
      }
    }
  });

  it('always has a good option, the best one is good, and EVs follow the grades', () => {
    const rank: Record<Result, number> = { mistake: 0, mixed: 1, correct: 2 };
    for (const { id, analysis: a } of spots) {
      const best = a.options.find((o) => o.choice === a.best)!;
      expect(best.result, id).toBe('correct');
      const played = a.options.filter((o) => o.choice !== 'fold');
      for (const o of played) {
        expect(o.ev, `${id} ${o.choice}`).toBeLessThanOrEqual(best.ev);
        for (const p of played) if (rank[o.result] > rank[p.result]) expect(p.ev, `${id} ${p.choice} above ${o.choice}`).toBeLessThanOrEqual(o.ev + 0.1);
      }
    }
  });

  it('never lets a monster fold or marks checking a medium hand as a mistake', () => {
    for (const { id, analysis: a } of spots) {
      if (a.hand.group === 'monster') expect(resultOf(a, 'fold') ?? 'mistake', id).toBe('mistake');
      if (['weakPair', 'topPair', 'weakDraw', 'air'].includes(a.hand.group)) expect(resultOf(a, 'check'), id).not.toBe('mistake');
    }
  });

  it('marks flop shoves as mistakes', () => {
    for (const { id, analysis: a, situation } of spots) if (situation.street === 'flop') expect(resultOf(a, 'allin'), id).toBe('mistake');
  });

  it('explains every option in plain words that fit the grade', () => {
    for (const { id, analysis: a } of spots)
      for (const o of a.options) {
        const where = `${id} ${o.choice}: ${o.explanation}`;
        expect(o.explanation.length, where).toBeGreaterThan(20);
        expect(o.explanation, where).toMatch(/^[A-Z].*\.$/);
        expect(o.explanation, where).not.toMatch(/—|undefined|NaN|solver|GTO/);
        expect(o.explanation.split(/[.] /).length, where).toBeLessThanOrEqual(3);
        if (o.result === 'mistake') expect(o.explanation, where).not.toMatch(/is fine|is OK|clear call|just as good/);
        if (o.choice === a.best) expect(o.explanation, where).not.toMatch(/is better|instead/);
      }
  });

  it('can’t be beaten by always doing the same thing', () => {
    const score = (choose: (a: ScenarioAnalysis) => PostflopChoice, facing: boolean) => {
      const list = spots.filter((s) => s.situation.toCall > 0 === facing);
      return list.reduce((sum, { analysis }) => sum + RESULT_SCORE[resultOf(analysis, choose(analysis)) ?? 'mistake'], 0) / list.length;
    };
    expect(score(() => 'check', false)).toBeLessThan(0.82);
    expect(score(() => 'b50', false)).toBeLessThan(0.82);
    expect(score(() => 'b100', false)).toBeLessThan(0.6);
    expect(score(() => 'fold', true)).toBeLessThan(0.55);
    expect(score(() => 'call', true)).toBeLessThan(0.85);
    expect(score(() => 'raise', true)).toBeLessThan(0.45);
  });
});
