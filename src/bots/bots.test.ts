import { beforeAll, describe, expect, it } from 'vitest';
import type { GameAction, GameState } from '../engine/types';
import { canDeal, newCash, newSng } from '../play/session';
import { handState, legalize, viewOf } from '../play/table';
import type { HandRecord, PlaySession } from '../play/types';
import { seededRng } from '../postflop/random';
import { beatsShare } from '../postflop/reading';
import { cardToId } from '../postflop/scenario';
import { isRank, SUITS } from '../poker/cards';
import { playOut } from './equity';
import { decide, type BotOptions } from './index';
import { effectiveStack, potOdds } from './moves';
import { readOpponents } from './ranges';
import { StyleStats, playNext } from './testUtils';
import { BOT_STYLES, type BotStyle, type TableView } from './types';

/** Quicker than in the app: fewer showdowns per decision, and the bots' own range reading (what they use when the coach's has no answer). */
const FAST: BotOptions = { samples: 250, ranges: (view) => view.players.map(() => null) };
const ACES: [number, number] = [48, 49];

/** Everything that must hold for every single decision. */
class Referee {
  decisions = 0;
  aces = 0;
  nutsFacingBet = 0;
  /** Big or all-in calls, and those that had less than 25% equity without getting the price for it. */
  bigCalls: Record<BotStyle, number> = { nit: 0, tag: 0, lag: 0, station: 0 };
  hopeless: Record<BotStyle, number> = { nit: 0, tag: 0, lag: 0, station: 0 };
  private readonly random = seededRng(99);

  readonly watch = (view: TableView, style: BotStyle, action: GameAction, _state: GameState): void => {
    this.decisions++;
    const { legal, hole, board, street } = view;
    if (JSON.stringify(legalize(action, legal)) !== JSON.stringify(action)) throw new Error(`Not legal: ${JSON.stringify(action)} with ${JSON.stringify(legal)}`);
    if (action.type === 'fold') {
      if (legal.canCheck) throw new Error('Folded when checking was free');
      if (street === 'river' && beatsShare(hole, board) === 1) throw new Error('Folded the best possible hand');
    }
    if (street === 'river' && legal.call && beatsShare(hole, board) === 1) this.nutsFacingBet++;
    // The same spot with aces in the hand.
    if (street === 'preflop' && this.decisions % 8 === 0) {
      this.aces++;
      const withAces = decide({ ...view, hole: ACES }, style, this.random, FAST);
      if (withAces.type === 'fold') throw new Error(`${style} folded aces`);
    }
    if (action.type === 'call' && street !== 'preflop' && legal.call!.amount >= effectiveStack(view) * 0.4) {
      this.bigCalls[style]++;
      const ranges = [...readOpponents(view).ranges.values()].map((range) => ({ range }));
      const { equity } = playOut(hole, board, ranges, 400, this.random);
      if (equity < 0.25 && equity < potOdds(view) - 0.05) this.hopeless[style]++;
    }
  };
}

const chips = (session: PlaySession) => session.seats.reduce((sum, s) => sum + s.stack, 0);

function checkBooks(hand: HandRecord, state: GameState): void {
  const { net } = state.result!;
  if (net.reduce((a, b) => a + b, 0) !== 0) throw new Error('Chips appeared or disappeared');
  const before = hand.seats.reduce((sum, s) => sum + s.stack, 0);
  if (state.players.reduce((sum, p) => sum + p.stack, 0) !== before) throw new Error('The stacks don’t add up');
}

describe('bots against bots', () => {
  const referee = new Referee();
  const cash = new StyleStats();

  beforeAll(() => {
    const random = seededRng(2);
    for (let table = 0; table < 60; table++) {
      const heroStyle = BOT_STYLES[table % 4];
      let session = newCash('s', 1, random);
      session = { ...session, seats: session.seats.map((s, i) => (i ? s : { ...s, style: heroStyle })) };
      for (let i = 0; i < 60; i++) {
        const next = playNext(session, random, FAST, heroStyle, referee.watch);
        checkBooks(next.hand, next.state);
        cash.add(next.hand, next.state, heroStyle);
        session = next.session;
      }
    }
  }, 60_000);

  it('plays thousands of cash hands with only legal actions, and never folds for free, aces or the nuts', () => {
    expect(referee.decisions).toBeGreaterThan(15_000);
    expect(referee.aces).toBeGreaterThan(1000);
    expect(referee.nutsFacingBet).toBeGreaterThan(3);
  });

  it('gives every style its own numbers', () => {
    const { nit, tag, lag, station } = Object.fromEntries(BOT_STYLES.map((s) => [s, cash.read(s)])) as Record<BotStyle, ReturnType<StyleStats['read']>>;
    const within = (value: number, low: number, high: number) => {
      expect(value).toBeGreaterThanOrEqual(low);
      expect(value).toBeLessThanOrEqual(high);
    };
    within(nit.vpip, 13, 18);
    within(nit.pfr, 10, 15);
    within(tag.vpip, 20, 26);
    within(tag.pfr, 16, 22);
    within(lag.vpip, 30, 40);
    within(lag.pfr, 24, 32);
    within(station.vpip, 39, 55);
    within(station.pfr, 4, 12);
    within(nit.threeBet, 2, 6);
    within(tag.threeBet, 5, 9);
    within(lag.threeBet, 9, 15);
    within(station.threeBet, 0.5, 3);
    expect(nit.vpip).toBeLessThan(tag.vpip);
    expect(tag.vpip).toBeLessThan(lag.vpip);
    expect(lag.vpip).toBeLessThan(station.vpip);
    for (const other of [nit, tag, lag]) {
      expect(station.aggression).toBeLessThan(other.aggression);
      expect(station.showdown).toBeGreaterThan(other.showdown);
      expect(station.foldToBet).toBeLessThan(other.foldToBet);
    }
    expect(station.aggression).toBeLessThan(1);
    within(tag.aggression, 2, 6);
    expect(lag.aggression).toBeGreaterThan(nit.aggression);
  });

  it('plays Sit & Gos from the first hand to the last', () => {
    const random = seededRng(3);
    const before = referee.decisions;
    let finished = 0;
    for (let n = 0; n < 20; n++) {
      const heroStyle = BOT_STYLES[n % 4];
      let session = newSng('s', 1, random);
      const total = chips(session);
      for (let i = 0; i < 500 && canDeal(session); i++) {
        const next = playNext(session, random, FAST, heroStyle, referee.watch);
        checkBooks(next.hand, next.state);
        session = next.session;
        if (chips(session) !== total) throw new Error('The tournament lost chips');
      }
      if (session.place) finished++;
    }
    expect(finished).toBe(20);
    expect(referee.decisions - before).toBeGreaterThan(3000);
  }, 60_000);

  it('plays by the same rules with the coach’s range reading, as in the app', () => {
    const random = seededRng(4);
    const before = referee.decisions;
    for (const start of [newCash('s', 1, random), newSng('s', 1, random)]) {
      let session: PlaySession = start;
      for (let i = 0; i < 80 && canDeal(session); i++) {
        const next = playNext(session, random, { samples: 250 }, 'tag', referee.watch);
        checkBooks(next.hand, next.state);
        session = next.session;
      }
    }
    expect(referee.decisions - before).toBeGreaterThan(500);
  }, 60_000);

  it('doesn’t call off a stack with next to nothing', () => {
    const { bigCalls, hopeless } = referee;
    const solid = bigCalls.nit + bigCalls.tag + bigCalls.lag;
    expect(solid).toBeGreaterThan(20);
    expect((hopeless.nit + hopeless.tag + hopeless.lag) / solid).toBeLessThan(0.05);
    expect(hopeless.station / bigCalls.station).toBeLessThan(0.35);
  });
});

// ───────────── Single spots ─────────────

const cards = (text: string): number[] =>
  text.split(' ').map((code) => {
    const suit = SUITS.find((s) => s === code[1]);
    if (!isRank(code[0]) || !suit) throw new Error(code);
    return cardToId({ rank: code[0], suit });
  });

/** A six-handed hand with 100bb each and the button on seat 3, so seat 0 opens. */
function spot(hole: string, actions: string, board = '2s 7h Jd 3c 9s', styles: (BotStyle | undefined)[] = [undefined, 'tag', 'tag', 'tag', 'tag', 'tag']): TableView {
  const known = [...cards(board)];
  const seat = spotSeat(actions);
  const mine = cards(hole);
  const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.includes(c) && !mine.includes(c));
  const dealt = Array.from({ length: 12 }, (_, i) => (i >> 1 === seat ? mine[i & 1] : rest.pop()!));
  const hand: HandRecord = {
    id: 'h',
    sessionId: 's',
    ts: 1,
    game: 'cash',
    number: 1,
    seats: styles.map((style, i) => ({ id: `p${i}`, name: `P${i}`, stack: 10_000, ...(style ? { style } : {}) })),
    button: 3,
    smallBlind: 50,
    bigBlind: 100,
    cards: [...dealt, ...known],
    actions,
    decisions: [],
  };
  return viewOf(hand, handState(hand));
}

/** Who acts next depends only on the actions, not on the cards. */
function spotSeat(actions: string): number {
  const hand: HandRecord = {
    id: 'h', sessionId: 's', ts: 1, game: 'cash', number: 1, button: 3, smallBlind: 50, bigBlind: 100, actions, decisions: [],
    seats: Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, stack: 10_000 })),
    cards: Array.from({ length: 17 }, (_, i) => i),
  };
  return handState(hand).toAct!;
}

const answers = (view: TableView, style: BotStyle, count = 60) => Array.from({ length: count }, (_, i) => decide(view, style, seededRng(i + 1)));
const share = (list: GameAction[], ...types: GameAction['type'][]) => list.filter((a) => types.includes(a.type)).length / list.length;

describe('single spots', () => {
  it('gives the same answer for the same random numbers and varies with others', () => {
    // K9s under the gun: the chart opens it sometimes.
    const view = spot('Kd 9d', '');
    for (const style of BOT_STYLES) expect(decide(view, style, seededRng(5))).toEqual(decide(view, style, seededRng(5)));
    expect(new Set(answers(view, 'tag').map((a) => a.type)).size).toBeGreaterThan(1);
    // Top pair in position after a check: bets of different sizes and checks.
    const flop = spot('Ah Jc', 'f f f r250 f c x');
    expect(new Set(answers(flop, 'lag').map((a) => JSON.stringify(a))).size).toBeGreaterThan(2);
  });

  it('opens by the charts: aces always, seven-deuce never', () => {
    for (const style of BOT_STYLES) {
      expect(share(answers(spot('As Ad', ''), style), 'raise')).toBe(1);
      expect(share(answers(spot('7s 2d', ''), style), 'fold')).toBe(1);
    }
  });

  it('doesn’t call a 60bb shove because a chart calls a normal 3-bet', () => {
    const view = spot('6s 5s', 'f f f r250 f r6000');
    for (const style of BOT_STYLES) expect(share(answers(view, style), 'fold')).toBe(1);
    for (const style of BOT_STYLES) expect(share(answers(spot('Ks Kd', 'f f f r250 f r6000'), style), 'fold')).toBe(0);
  });

  it('keeps nits from 3-betting junk', () => {
    expect(share(answers(spot('8s 2d', 'f f f r250 f'), 'nit'), 'raise')).toBe(0);
    expect(share(answers(spot('Ks Kd', 'f f f r250 f'), 'nit'), 'raise')).toBeGreaterThan(0.7);
  });

  it('calls a small bet with a fair hand, and lets the station call much lighter', () => {
    // Third pair on the river against a small bet, then against a pot-sized one.
    const line = 'f f f r250 f c x b200 c x x';
    const small = spot('3h Ac', `${line} b200`, '2s 7h Jd 3c 9s', ['tag', 'tag', 'tag', 'tag', 'tag', 'tag']);
    expect(share(answers(small, 'station'), 'call', 'raise')).toBeGreaterThan(0.8);
    const big = spot('3h Ac', `${line} b950`, '2s 7h Jd 3c 9s', ['tag', 'tag', 'tag', 'tag', 'tag', 'tag']);
    expect(share(answers(big, 'nit'), 'fold')).toBeGreaterThan(share(answers(big, 'station'), 'fold'));
  });

  it('raises or calls with the nuts on the river, never folds', () => {
    const view = spot('Th 8h', 'f f f r250 f c x b200 c x x b900', '2s 7h Jd 3c 9s');
    expect(beatsShare(view.hole, view.board)).toBe(1);
    for (const style of BOT_STYLES) expect(share(answers(view, style), 'fold')).toBe(0);
    expect(share(answers(view, 'tag'), 'raise')).toBeGreaterThan(0.8);
  });
});
