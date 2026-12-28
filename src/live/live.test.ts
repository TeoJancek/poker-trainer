import { describe, expect, it } from 'vitest';
import { fullDeck, shuffle } from '../engine/deck';
import type { BotStyle } from '../bots/types';
import type { GameAction } from '../engine/types';
import { SNG_LEVELS, dealHand, newCash, newSng } from '../play/session';
import { handState, legalize, viewOf, withAction } from '../play/table';
import { ALL_HANDS, combos } from '../poker/cards';
import { grade } from '../poker/grading';
import { getFrequencies } from '../poker/ranges';
import { getSpot } from '../poker/spots';
import { analyze } from '../postflop/analyze';
import { seededRng } from '../postflop/random';
import { gradeDecision } from '.';
import { callLimit, shoveLimit } from './pushFold';
import { prizeShare } from './priced';
import { readRanges } from './ranges';
import { spotView, type Setup } from './testUtils';
import { actionText } from './text';

const FOLD: GameAction = { type: 'fold' };
const CHECK: GameAction = { type: 'check' };
const CALL: GameAction = { type: 'call' };
const raise = (bb: number): GameAction => ({ type: 'raise', to: bb * 100 });
const bet = (bb: number): GameAction => ({ type: 'bet', to: bb * 100 });
const gradeOf = (setup: Setup, action: GameAction) => gradeDecision(spotView(setup), action);

// Hero is seat 0. Button 3 puts hero under the gun, 2 hijack, 1 cutoff, 0 button, 5 small blind, 4 big blind.

describe('preflop, deep', () => {
  it('knows the obvious hands', () => {
    expect(gradeOf({ hole: 'As Ah', button: 3, actions: '' }, FOLD).result).toBe('mistake');
    expect(gradeOf({ hole: '7s 2h', button: 3, actions: '' }, FOLD).result).toBe('correct');
    expect(gradeOf({ hole: '7s 2h', button: 3, actions: '' }, raise(2.5)).result).toBe('mistake');
    expect(gradeOf({ hole: 'As Ah', button: 3, actions: '' }, raise(2.5))).toMatchObject({ result: 'correct', best: 'Raise to 2.5bb', cost: 0, hand: 'AA', basis: 'chart' });
    // The bigger mistake costs more.
    expect(gradeOf({ hole: 'As Ah', button: 3, actions: '' }, FOLD).cost).toBeGreaterThan(gradeOf({ hole: 'Ks Jd', button: 1, actions: 'f f' }, FOLD).cost);
  });

  it('never lets aces go, whatever happened before', () => {
    for (const actions of ['r250', 'r250 r750', 'r250 r750 r2000', 'r250 r750 r2000 r10000', 'r1500'])
      expect(gradeOf({ hole: 'As Ah', button: 4, actions: `${actions}${' f'.repeat(5 - actions.split(' ').length)}` }, FOLD).result, actions).toBe('mistake');
    expect(gradeOf({ hole: 'As Ah', button: 4, actions: 'c c c f f' }, CHECK).result).toBe('mistake');
  });

  it('grades exact chart spots like the drill and sends them to training', () => {
    const cases: [Setup, GameAction, string, 'fold' | 'call' | 'raise' | 'check' | 'allin'][] = [
      [{ hole: 'Ks 9d', button: 0, actions: 'f f f' }, raise(2.5), 'RFI:BTN', 'raise'],
      [{ hole: 'Js Ts', button: 0, actions: 'f f r250' }, CALL, 'vsOpen:BTN:CO', 'call'],
      [{ hole: '9s 8s', button: 4, actions: 'f f f r250 f' }, FOLD, 'bbDefense:BB:BTN', 'fold'],
      [{ hole: 'As 5s', button: 1, actions: 'f f r250 r750 f f' }, raise(17), 'vs3bet:CO:BTN', 'raise'],
      [{ hole: 'As Kd', button: 4, actions: 'c f f f f' }, CHECK, 'bbVsLimp:BB:UTG', 'check'],
      [{ hole: 'Qs Qd', button: 0, actions: 'f r250 c' }, raise(11), 'squeeze:BTN:HJ+CO', 'raise'],
    ];
    for (const [setup, action, spotId, kind] of cases) {
      const g = gradeOf(setup, action);
      const { hand } = g;
      expect(g.training, spotId).toEqual({ kind: 'preflop', spotId, hand, action: kind });
      expect(g.result, spotId).toBe(grade(getSpot(spotId)!, getFrequencies(spotId, hand!), kind));
    }
  });

  it('keeps approximations out of training', () => {
    const open: Setup = { hole: 'As Kd', button: 0, actions: 'f f f' };
    expect(gradeOf({ ...open, stacks: 40 }, raise(2.5)).training).toBeUndefined();
    expect(gradeOf({ ...open, players: 5, actions: 'f f' }, raise(2.5)).training).toBeUndefined();
    // A limp has no button in the drill, and a raise to 12bb isn't the drill's raise.
    expect(gradeOf(open, CALL)).toMatchObject({ result: 'mixed', best: 'Raise to 2.5bb' });
    expect(gradeOf(open, CALL).training).toBeUndefined();
    expect(gradeOf(open, raise(12))).toMatchObject({ result: 'mixed' });
    expect(gradeOf(open, raise(12)).explanation).toMatch(/bigger than needed/);
    expect(gradeOf({ ...open, hole: '7s 2d' }, CALL).result).toBe('mistake');
  });

  it('opens wide on the button heads-up', () => {
    const g = gradeOf({ hole: 'Ks 9d', button: 0, players: 2, actions: '' }, raise(2.5));
    expect(g).toMatchObject({ result: 'correct', basis: 'chart' });
    expect(g.explanation).toMatch(/on the button/);
  });
});

describe('two players left', () => {
  const open = (hole: string): Setup => ({ hole, players: 2, button: 0, stacks: 40, actions: '', game: 'sng' });
  it('opens far more hands on the button than the charts for a full table', () => {
    for (const hole of ['As Ah', 'Kd 4c', 'Qs 5s', '9h 7c', 'Td 6d']) {
      expect(gradeOf(open(hole), raise(2.5)).result, hole).toBe('correct');
      expect(gradeOf(open(hole), FOLD).result, hole).not.toBe('correct');
    }
    expect(gradeOf(open('As Ah'), FOLD).result).toBe('mistake');
    expect(gradeOf(open('7s 2d'), FOLD)).toMatchObject({ result: 'correct', best: 'Fold', cost: 0 });
    expect(gradeOf(open('7s 2d'), raise(2.5)).result).toBe('mistake');
    expect(gradeOf(open('Kd 4c'), raise(40))).toMatchObject({ result: 'mistake', best: 'Raise to 250' });
  });
});

describe('prizes', () => {
  it('knows what stacks are worth when two of three get paid', () => {
    const even = [3000, 3000, 3000];
    for (const i of [0, 1, 2]) expect(prizeShare(even, i)).toBeCloseTo(1 / 3, 6);
    expect(prizeShare([9000, 0, 0], 0)).toBeCloseTo(0.65, 6);
    const uneven = [5000, 3000, 1000];
    expect(uneven.reduce((sum, _, i) => sum + prizeShare(uneven, i), 0)).toBeCloseTo(1, 6);
    // Doubling up doesn't double your share.
    expect(prizeShare([6000, 0, 3000], 0)).toBeLessThan(2 / 3);
  });

  it('calls all-ins tighter near the money', () => {
    const bubble: Setup = { hole: 'As 7d', players: 3, button: 1, stacks: 12, actions: 'f r1200', game: 'sng' };
    expect(gradeOf(bubble, FOLD)).toMatchObject({ result: 'correct', best: 'Fold' });
    expect(gradeOf({ ...bubble, game: 'cash' }, CALL)).toMatchObject({ result: 'correct', best: 'Call' });
  });
});

describe('what the review found', () => {
  it('lets the worst hands go in the big blind with a short stack, and defends the good ones', () => {
    const facing = (hole: string, stacks: number): Setup => ({ hole, button: 4, stacks, actions: 'f f f r200 f', game: 'sng' });
    for (const stacks of [10, 15, 20]) {
      for (const hole of ['7s 2d', '3s 2d', '9s 4d']) expect(gradeOf(facing(hole, stacks), FOLD).result, `${hole} ${stacks}`).not.toBe('mistake');
      for (const hole of ['7s 2d', '3s 2d']) expect(gradeOf(facing(hole, stacks), raise(stacks)).result, `${hole} ${stacks}`).toBe('mistake');
      for (const hole of ['As Jd', '9s 9d', 'Ks Qs']) expect(gradeOf(facing(hole, stacks), FOLD).result, `${hole} ${stacks}`).toBe('mistake');
    }
  });

  it('calls a deep all-in with an ordinary hand a mistake', () => {
    for (const [hole, button, actions] of [['7s 6s', 0, 'f f f'], ['Ks Jd', 3, ''], ['As Js', 3, '']] as const) expect(gradeOf({ hole, button, actions }, raise(100)).result, hole).toBe('mistake');
  });

  it("doesn't recommend bluffing a calling station", () => {
    const river = (style: BotStyle): Setup => ({ hole: '6s 5h', board: 'Ts 9s 2d Kh Ad', button: 0, actions: 'f f f r250 f c x b250 c x b600 c x', style });
    expect(gradeOf(river('tag'), bet(17)).result).toBe('correct');
    expect(gradeOf(river('station'), bet(13)).result).toBe('mistake');
    expect(gradeOf(river('station'), CHECK)).toMatchObject({ result: 'correct', best: 'Check' });
  });

  it('never folds the best possible hand, also when the board gives it to everyone', () => {
    const royal: Setup = { hole: '2s 3h', board: 'Ad Kd Qd Jd Td', button: 4, stacks: 50, actions: 'f f f r250 f c x x x x x b4750' };
    expect(gradeOf(royal, FOLD)).toMatchObject({ result: 'mistake', best: 'Call' });
    expect(gradeOf(royal, CALL).result).toBe('correct');
  });

  it('never lets an OK decision cost more than a few big blinds', () => {
    expect(gradeOf({ hole: 'As Ah', button: 3, actions: '' }, raise(100))).toMatchObject({ result: 'mixed', cost: 3 });
  });
});

describe('push or fold', () => {
  const width = (limit: (hand: string) => number, stack: number) => ALL_HANDS.reduce((sum, h) => sum + (limit(h) >= stack ? combos(h) : 0), 0) / 13.26;

  it('has sensible ranges', () => {
    expect(width((h) => shoveLimit(h, 1), 5)).toBeGreaterThan(65);
    // Known heads-up equilibrium at 10bb: about 58% all-in, 37% call.
    expect(width((h) => shoveLimit(h, 1), 10)).toBeCloseTo(58, -0.7);
    expect(width((h) => callLimit(h, 1, 'BB'), 10)).toBeCloseTo(37, -0.7);
    expect(width((h) => shoveLimit(h, 5), 15)).toBeLessThan(12);
    for (let behind = 1; behind <= 5; behind++) {
      expect(shoveLimit('AA', behind)).toBe(20);
      for (const caller of ['BB', 'SB', 'other'] as const) expect(callLimit('AA', behind, caller)).toBe(20);
      if (behind > 1) for (const stack of [5, 10, 15]) expect(width((h) => shoveLimit(h, behind), stack)).toBeLessThan(width((h) => shoveLimit(h, behind - 1), stack));
    }
  });

  it('grades the first all-in by stack and position', () => {
    const sng = (hole: string, button: number, stacks: number, actions: string): Setup => ({ hole, button, stacks, actions, game: 'sng' });
    expect(gradeOf(sng('Ts 6s', 5, 5, 'f f f f'), raise(5))).toMatchObject({ result: 'correct', basis: 'pushfold', best: 'All-in' });
    expect(gradeOf(sng('Ts 6s', 3, 15, ''), raise(15))).toMatchObject({ result: 'mistake', best: 'Fold' });
    expect(gradeOf(sng('As 7d', 0, 9, 'f f f'), FOLD)).toMatchObject({ result: 'mistake', best: 'All-in' });
    expect(gradeOf(sng('As 7d', 0, 9, 'f f f'), raise(9)).explanation).toMatch(/A7o is a clear all-in on the button\. With about 10bb/);
    // Small raises are never better than OK at 10 to 15bb, and a mistake below that.
    expect(gradeOf(sng('As 9d', 0, 12, 'f f f'), raise(2)).result).toBe('mixed');
    expect(gradeOf(sng('As 9d', 0, 7, 'f f f'), raise(2)).result).toBe('mistake');
    for (const stack of [3, 6, 10, 15]) expect(gradeOf(sng('As Ah', 3, stack, ''), FOLD).result).toBe('mistake');
  });

  it('gets no stricter with fewer chips', () => {
    for (const hole of ['As 7d', 'Ks 9d', '5s 5d', 'Js Ts', 'Qs 8d'])
      for (const button of [0, 1, 3, 5]) {
        const good = (stacks: number) => gradeOf({ hole, button, stacks, actions: Array((3 - button + 6) % 6).fill('f').join(' '), game: 'sng' }, raise(stacks)).result === 'correct';
        if (good(10)) expect(good(6), `${hole}, button ${button}`).toBe(true);
      }
  });

  it('calls an all-in by equity and price', () => {
    const facing = (hole: string, players = 6): Setup => ({ hole, players, button: players === 3 ? 1 : 4, stacks: 10, actions: players === 3 ? 'r1000 f' : 'f f f r1000 f', game: 'sng' });
    const good = gradeOf(facing('As Td'), CALL);
    expect(good).toMatchObject({ result: 'correct', best: 'Call', basis: 'pushfold' });
    expect(good.equity!).toBeGreaterThan(good.potOdds!);
    expect(good.explanation).toMatch(/You have \d+% equity .* need \d+% to call/);
    expect(gradeOf(facing('7s 2d'), CALL)).toMatchObject({ result: 'mistake', best: 'Fold' });
    // One place from the money a close call becomes worse.
    const close = ALL_HANDS.filter((h) => h.endsWith('o')).map((h) => `${h[0]}s ${h[1]}d`);
    const calls = (players: number) => close.filter((hole) => gradeOf({ ...facing(hole, 3), ...(players === 3 ? {} : { game: 'cash' as const }) }, FOLD).best === 'Call').length;
    expect(calls(3)).toBeLessThan(calls(6));
  });
});

describe('postflop', () => {
  // Button opens, hero calls in the big blind.
  const bigBlind = (more: Partial<Setup>): Setup => ({ hole: 'Ks Jd', board: 'Kd 8h 3c 5s 2d', button: 4, actions: 'f f f r250 f c', ...more });

  it('grades a drill spot exactly like the drill', () => {
    const g = gradeOf(bigBlind({ actions: 'f f f r250 f c x b180' }), CALL);
    expect(g).toMatchObject({ result: 'correct', basis: 'postflop', hand: 'Top pair, good kicker', training: { kind: 'postflop', scenarioId: 'pf1:vsCbet:BTNvBB:caller:KsJd:Kd8h3c:x-b33', choice: 'call' } });
    const analysis = analyze('pf1:vsCbet:BTNvBB:caller:KsJd:Kd8h3c:x-b33');
    expect(g.explanation).toBe(analysis.options.find((o) => o.choice === 'call')!.explanation);
    expect(g.equity).toBe(analysis.equity);
    // Stacks that are too short, or a bet far from the drill's sizes: the general version.
    for (const other of [bigBlind({ actions: 'f f f r250 f c x b180', stacks: 50 }), bigBlind({ actions: 'f f f r250 f c x b1000' })]) expect(gradeOf(other, CALL).training).toBeUndefined();
  });

  it('knows a river call from a river fold', () => {
    // Hero 3-bets, then checks and calls until a big river bet.
    const facing = (hole: string): Setup => ({ hole, board: 'Qd 8h 3c 5s 2d', button: 4, actions: 'f f f r250 f r1000 c x b700 c x b1700 c x b4000' });
    const air = gradeOf(facing('Js Ts'), CALL);
    expect(air).toMatchObject({ result: 'mistake', best: 'Fold' });
    expect(air.equity!).toBeLessThan(air.potOdds!);
    expect(gradeOf(facing('Js Ts'), FOLD).result).toBe('correct');
    // The nuts: 6-4 of any suit makes the straight.
    const nuts = gradeOf(facing('6s 4s'), FOLD);
    expect(nuts.result).toBe('mistake');
    expect(nuts.cost).toBeGreaterThan(20);
    expect(gradeOf(facing('6s 4s'), CALL).result).not.toBe('mistake');
  });

  it('counts only the price when a call ends the betting', () => {
    const allIn: Setup = { hole: 'As Qs', board: 'Qd 8h 3c 5s 2d', button: 4, stacks: 20, actions: 'f f f r250 f c x x x x x b1750' };
    const g = gradeOf(allIn, CALL);
    expect(g).toMatchObject({ basis: 'equity', best: 'Call', result: 'correct' });
    expect(gradeOf({ ...allIn, hole: '7s 6h' }, CALL)).toMatchObject({ best: 'Fold', result: 'mistake' });
  });

  it('bluffs less into several players and bets strong hands', () => {
    const three = (hole: string): Setup => ({ hole, board: 'Kd 8h 3c', button: 1, actions: 'f f r250 c f c x' });
    expect(gradeOf(three('6s 5s'), bet(4)).result).not.toBe('correct');
    expect(gradeOf(three('6s 5s'), CHECK).result).toBe('correct');
    expect(gradeOf(three('8s 8d'), bet(4))).toMatchObject({ result: 'correct', basis: 'equity', hand: 'Set of eights' });
    expect(gradeOf(three('8s 8d'), CHECK).result).not.toBe('correct');
  });

  it('never calls a huge overbet better than OK', () => {
    const g = gradeOf(bigBlind({ button: 0, hole: 'Ks Kc', actions: 'f f f r250 f c x' }), bet(15));
    expect(g.result).not.toBe('correct');
    expect(g.explanation).toMatch(/% of the pot/);
    expect(g.training).toBeUndefined();
  });
});

describe('ranges', () => {
  const show = (view: ReturnType<typeof spotView>, seat: number) => readRanges(view)[seat]!;
  const size = (range: { weight: number }[]) => range.reduce((sum, c) => sum + c.weight, 0);

  it('follows the style', () => {
    const opens = (style: 'nit' | 'tag' | 'lag') => size(show(spotView({ hole: '7s 2d', button: 4, actions: 'f f r250 f f', style }), 3));
    expect(opens('nit')).toBeLessThan(opens('tag'));
    expect(opens('tag')).toBeLessThan(opens('lag'));
    const calls = (style: 'nit' | 'station') => size(show(spotView({ hole: '7s 2d', button: 4, actions: 'f f r250 c f', style }), 4));
    expect(calls('station')).toBeGreaterThan(2 * calls('nit'));
  });

  it('leaves out hero’s cards and the board, but not from hero’s own range', () => {
    const view = spotView({ hole: 'Ks Jd', board: 'Kd 8h 3c', button: 4, actions: 'f f f r250 f c x b180' });
    const ranges = readRanges(view);
    expect(ranges.map((r) => r !== null)).toEqual([true, false, false, false, true, false]);
    for (const { cards } of ranges[4]!) for (const c of cards) expect([...view.hole, ...view.board]).not.toContain(c);
    for (const { cards } of ranges[0]!) for (const c of cards) expect(view.board).not.toContain(c);
    expect(ranges[0]!.some((c) => c.cards.includes(view.hole[0]))).toBe(true);
  });

  it('gets stronger with every bet', () => {
    const tops = (actions: string) => {
      const range = show(spotView({ hole: '7s 2d', board: 'Kd 8h 3c 5s 2h', button: 4, actions: `f f f r250 f c ${actions}` }), 4);
      return range.filter((c) => c.cards.some((x) => x >> 2 === 11)).reduce((s, c) => s + c.weight, 0) / size(range);
    };
    expect(tops('x b400')).toBeGreaterThan(tops('x x'));
    expect(tops('x b400 c x b1000')).toBeGreaterThan(tops('x b400'));
  });
});

describe('any hand', () => {
  const TEXT = /^(Fold|Check|Call|All-in|Bet [\d.,]+(bb)?|Raise to [\d.,]+(bb)?)$/;

  it('grades every decision of random hands', { timeout: 60_000 }, () => {
    const random = seededRng(20261225);
    let decisions = 0;
    let slowest = 0;
    let total = 0;
    for (let n = 0; n < 200; n++) {
      let session = n % 2 ? newCash('s', 1, random) : newSng('s', 1, random);
      if (session.game === 'sng') {
        // Two to six players with any stacks, at any level.
        const players = 2 + Math.floor(random() * 5);
        session = { ...session, button: Math.floor(random() * players), hands: 8 * Math.floor(random() * SNG_LEVELS.length), seats: session.seats.map((s, i) => ({ ...s, stack: i < players ? 1 + Math.floor(random() * 4000) : 0 })) };
      }
      let hand = dealHand(session, `h${n}`, 1, shuffle(fullDeck(), (max) => Math.floor(random() * max))).hand!;
      for (;;) {
        const state = handState(hand);
        if (state.result) break;
        const view = viewOf(hand, state);
        const { legal } = view;
        const range = legal.bet ?? legal.raise;
        const r = random();
        const wish: GameAction = range && r < 0.25 ? { type: 'raise', to: r < 0.03 ? range.max : r < 0.06 ? range.min : range.min + Math.floor(random() * Math.min(view.pot * 1.5, range.max - range.min)) } : r < 0.72 ? CALL : FOLD;
        const action = legalize(wish, legal);
        const start = performance.now();
        const g = gradeDecision(view, action);
        const took = performance.now() - start;
        slowest = Math.max(slowest, took);
        total += took;
        decisions++;
        const at = `${hand.actions} → ${actionText(view, action)}: ${JSON.stringify(g)}`;
        expect(g.explanation, at).toMatch(/\S.{15,}/);
        expect(JSON.stringify(g), at).not.toMatch(/NaN|undefined|null|Infinity/);
        expect(g.explanation, at).not.toMatch(/villain/i);
        if (view.game === 'sng' && view.street !== 'preflop') expect(g.explanation, at).not.toMatch(/\dbb/);
        expect(g.best, at).toMatch(TEXT);
        expect(g.cost >= 0 && Number.isFinite(g.cost), at).toBe(true);
        expect(g.cost === 0, at).toBe(g.result === 'correct');
        if (g.best === actionText(view, action)) expect(g.result, at).toBe('correct');
        for (const x of [g.equity, g.potOdds]) if (x !== undefined) expect(x >= 0 && x <= 1, at).toBe(true);
        expect(g.potOdds === undefined || legal.call !== undefined, at).toBe(true);
        if (g.best === 'Check') expect(legal.canCheck, at).toBe(true);
        if (g.best === 'Fold') expect(legal.canFold, at).toBe(true);
        if (g.best === 'Call') expect(legal.call, at).toBeDefined();
        if (g.best.startsWith('Raise')) expect(legal.raise, at).toBeDefined();
        if (g.best.startsWith('Bet')) expect(legal.bet, at).toBeDefined();
        if (n % 20 === 0) expect(gradeDecision(view, action), at).toEqual(g);
        hand = withAction(hand, action);
      }
    }
    expect(decisions).toBeGreaterThan(1000);
    // Generous: about 5 ms on average and 50 ms at worst when nothing else runs.
    expect(total / decisions).toBeLessThan(40);
    expect(slowest).toBeLessThan(500);
  });
});

describe('stack depths in the Sit & Go', () => {
  const sng = (hole: string, button: number, stacks: number | number[], actions: string, more: Partial<Setup> = {}): Setup => ({ hole, button, stacks, actions, game: 'sng', ...more });

  it('uses the chart nearest to the effective stack: the smaller of the two', () => {
    const depth = (setup: Setup) => {
      const g = gradeOf(setup, FOLD);
      return g.training?.kind === 'preflop' ? g.training.spotId : undefined;
    };
    // Hero on the button (button 0), folded to them.
    expect(depth(sng('Ks 9d', 0, 100, 'f f f'))).toBe('RFI:BTN');
    expect(depth(sng('Ks 9d', 0, 38, 'f f f'))).toBe('RFI:BTN@40');
    expect(depth(sng('Ks 9d', 0, 27, 'f f f'))).toBe('RFI:BTN@25');
    expect(depth(sng('Ks 9d', 0, 15, 'f f f'))).toBe('RFI:BTN@15');
    expect(depth(sng('Ks 9d', 0, 10, 'f f f'))).toBe('RFI:BTN@10');
    // 60bb, but both blinds have 10bb: a 10bb hand.
    expect(depth(sng('Ks 9d', 0, [60, 10, 10, 60, 60, 60], 'f f f'))).toBe('RFI:BTN@10');
    // Against a raise the raiser's stack counts too.
    expect(depth(sng('As Jd', 0, 25, 'f f r200'))).toBe('vsOpen:BTN:CO@25');
    // The cash game keeps the 100bb charts.
    expect(depth({ ...sng('Ks 9d', 0, 40, 'f f f'), game: 'cash' })).toBeUndefined();
  });

  it('knows the small raise and the all-in with 15bb', () => {
    const open = (hole: string, action: GameAction) => gradeOf(sng(hole, 0, 15, 'f f f'), action);
    expect(open('As Ah', raise(2))).toMatchObject({ result: 'correct' });
    expect(open('As Ah', raise(15)).result).toBe('mixed');
    expect(open('7s 7h', raise(15))).toMatchObject({ result: 'correct', best: 'All-in' });
    expect(open('7s 7h', raise(2))).toMatchObject({ result: 'mixed', best: 'All-in' });
    expect(open('7s 2h', raise(15))).toMatchObject({ result: 'mistake', best: 'Fold' });
    expect(open('As Ah', FOLD).result).toBe('mistake');
  });

  it('grades 10bb with the calculated ranges', () => {
    expect(gradeOf(sng('Ks 2d', 5, 10, 'f f f f'), raise(10))).toMatchObject({ result: 'correct', training: { spotId: 'RFI:SB@10', action: 'allin' } });
    expect(gradeOf(sng('As 2d', 3, 10, ''), raise(10)).result).toBe('mistake');
  });
});
