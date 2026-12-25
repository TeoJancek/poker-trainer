import { describe, expect, it } from 'vitest';
import type { PlayData } from '../../play/types';
import { biggestMistakes, filterFromParams, filterToParams, gradeAccuracy, handsInScope, handsInView, isBigPot, resultLine, sessionsOf, stackLine, streetAccuracy, summarize, whenText } from './handStats';
import { practiceLink } from './links';
import { decision, makeHand, playSession } from './testHands';

const play = (extra: Partial<PlayData> = {}): PlayData => ({ hands: [], cashLog: [], sngLog: [], ...extra });
const folded = (id: string, extra: Partial<Parameters<typeof makeHand>[0]> = {}) => makeHand({ id, stacks: [10000, 10000], actions: 'f', net: -50, ...extra });

const cash1 = folded('a', { sessionId: 'c1', ts: 10 });
const sng = folded('b', { sessionId: 't1', ts: 20, game: 'sng' });
const cash2 = [folded('c', { sessionId: 'c2', ts: 30, number: 61, net: 1200 }), folded('d', { sessionId: 'c2', ts: 31, number: 62 })];
const hands = [cash1, sng, ...cash2];

describe('sessions and filters', () => {
  it('lists sessions newest first', () => {
    expect(sessionsOf(hands).map((s) => [s.id, s.count, s.played])).toEqual([['c2', 2, 62], ['t1', 1, 1], ['c1', 1, 1]]);
  });

  it('starts with the latest session, per game', () => {
    const scope = (query: string) => handsInScope(hands, filterFromParams(new URLSearchParams(query))).map((h) => h.id);
    expect(scope('')).toEqual(['c', 'd']);
    expect(scope('game=sng')).toEqual(['b']);
    expect(scope('session=all')).toEqual(['a', 'b', 'c', 'd']);
    expect(scope('session=all&game=cash')).toEqual(['a', 'c', 'd']);
    expect(scope('session=c1')).toEqual(['a']);
    expect(scope('session=gone')).toEqual([]);
    expect(scope('game=nope&show=x')).toEqual(['c', 'd']);
  });

  it('keeps the filters in links', () => {
    for (const query of ['', 'session=all', 'session=c1&game=cash&show=big']) {
      expect(new URLSearchParams(filterToParams(filterFromParams(new URLSearchParams(query)))).toString()).toBe(query);
    }
  });

  it('finds hands with mistakes and big pots', () => {
    const big = makeHand({ id: 'big', stacks: [10000, 10000], actions: 'r1000 c b500 f' });
    const watched = makeHand({ id: 'watched', stacks: [10000, 10000, 10000, 10000], actions: 'f f r5000 c x x x x x x' });
    const short = makeHand({ id: 'short', game: 'sng', stacks: [900, 900], smallBlind: 100, bigBlind: 200, actions: 'r900 c' });
    const wrong = { ...cash1, decisions: [decision(0, 'mistake', 1)] };
    expect([big, watched, short, cash1].map(isBigPot)).toEqual([true, false, true, false]);
    expect(handsInView([wrong, cash1, big], 'mistakes')).toEqual([wrong]);
    expect(handsInView([wrong, cash1, big], 'big')).toEqual([big]);
    expect(isBigPot({ ...big, actions: 'nope' })).toBe(false);
  });

  it('names days', () => {
    const at = (day: number) => new Date(2026, 11, day, 18, 5).getTime();
    expect(whenText(at(25), '2026-12-25')).toBe('today, 18:05');
    expect(whenText(at(24), '2026-12-25')).toBe('yesterday, 18:05');
    expect(whenText(at(3), '2026-12-25')).toBe('3 Dec, 18:05');
  });
});

describe('biggest mistakes', () => {
  const withGrades = (id: string, ...costs: [('mistake' | 'mixed' | 'correct'), number][]) => folded(id, { decisions: costs.map(([result, cost], i) => decision(i, result, cost)) });
  const list = (...h: ReturnType<typeof folded>[]) => biggestMistakes(h).map((m) => [m.hand.id, m.decision.grade.cost]);

  it('takes the five costliest mistakes and leaves OK decisions out', () => {
    expect(list(withGrades('a', ['mistake', 1], ['mistake', 6]), withGrades('b', ['mixed', 9], ['mistake', 3]), withGrades('c', ['mistake', 2], ['mistake', 4], ['mistake', 0.5]))).toEqual([
      ['a', 6],
      ['c', 4],
      ['b', 3],
      ['c', 2],
      ['a', 1],
    ]);
  });

  it('fills up with costly OK decisions when there are few mistakes', () => {
    expect(list(withGrades('a', ['mistake', 1], ['mixed', 0.2], ['mixed', 3]), withGrades('b', ['mixed', 2], ['mixed', 1], ['correct', 0]))).toEqual([
      ['a', 1],
      ['a', 3],
      ['b', 2],
    ]);
    expect(list(withGrades('a', ['correct', 0], ['mixed', 0.1]))).toEqual([]);
  });

  it('puts newer hands first when equal and skips damaged ones', () => {
    expect(list(withGrades('old', ['mistake', 1]), withGrades('new', ['mistake', 1]), { ...withGrades('broken', ['mistake', 9]), actions: 'x x x' })).toEqual([
      ['new', 1],
      ['old', 1],
    ]);
  });
});

describe('summary', () => {
  it('counts cash in bb and leaves Sit & Go chips out', () => {
    const s = summarize(hands, play());
    expect(s.hands).toBe(4);
    expect(s.cash).toEqual({ hands: 3, net: 11, per100: expect.closeTo(366.67, 1) });
    expect(summarize([sng], play()).cash).toBeUndefined();
  });

  it('knows the place in a Sit & Go when there is one', () => {
    expect(summarize([sng], play({ sngLog: [{ id: 't1', ts: 1, hands: 9, place: 2, prize: 210 }] })).sngs).toEqual([{ id: 't1', place: 2, prize: 210, playing: false }]);
    expect(summarize([sng], play()).sngs).toEqual([{ id: 't1', playing: false }]);
    const { hands: played, session } = playSession('sng', 3, 1);
    if (session.game !== 'sng') throw new Error('not a Sit & Go');
    expect(summarize(played, play({ sng: session })).sngs[0].playing).toBe(true);
  });

  it('scores decisions per street, OK as half', () => {
    const graded = folded('a', { decisions: [decision(0, 'correct'), decision(1, 'mixed'), decision(2, 'mistake', 1, 'flop')] });
    const s = summarize([graded], play());
    expect(s.grades).toEqual({ correct: 1, mixed: 1, mistake: 1 });
    expect(gradeAccuracy(s.grades)).toBe(50);
    expect(streetAccuracy(s).map((x) => x.accuracy)).toEqual([75, 0, null, null]);
    expect(gradeAccuracy(summarize([cash1], play()).grades)).toBeNull();
  });

  it('draws the running result and the chips', () => {
    expect(resultLine(hands).map((p) => p.y)).toEqual([0, -0.5, 11.5, 11]);
    const { hands: played } = playSession('sng', 5, 2);
    const line = stackLine(played);
    expect(line[0]).toEqual({ x: 0, y: 1500 });
    expect(line).toHaveLength(played.length + 1);
    expect(stackLine([])).toEqual([]);
  });

  it('handles 200 hands quickly', () => {
    const many = playSession('cash', 200, 9).hands;
    const start = performance.now();
    summarize(many, play());
    handsInView(many, 'big');
    biggestMistakes(many);
    expect(performance.now() - start).toBeLessThan(400);
  });
});

describe('practice links', () => {
  it('opens the matching drill', () => {
    expect(practiceLink({ kind: 'preflop', spotId: 'RFI:CO', hand: 'AKs', action: 'raise' })).toEqual({ href: '#/train?spot=RFI%3ACO', label: 'CO open' });
    const postflop = { kind: 'postflop', choice: 'call', best: 'call', group: 'monster', result: 'correct', equity: 0.4 } as const;
    expect(practiceLink({ ...postflop, scenarioId: 'pf1:river:COvBB:caller:Kh7h:JhAdKd7s3c:x-b100-c/x-b75-c/x-b50' })).toEqual({ href: '#/postflop?drills=river&matchups=COvBB&roles=caller', label: 'River, CO vs BB' });
    expect(practiceLink({ ...postflop, scenarioId: 'nope' })).toBeNull();
    expect(practiceLink({ kind: 'preflop', spotId: 'nope', hand: 'AKs', action: 'raise' })).toBeNull();
    expect(practiceLink(undefined)).toBeNull();
  });
});
