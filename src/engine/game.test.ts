import { describe, expect, it } from 'vitest';
import { fullDeck, shuffle } from './deck';
import { evaluate } from './evaluator';
import { applyAction, createHand, legalActions, potTotal } from './game';
import { replayHand } from './replay';
import { rigDeck, seededRandom } from './testUtils';
import type { GameAction, GameState, HandConfig, LegalActions } from './types';

function setup(stacks: number[], options: Partial<Omit<HandConfig, 'players'>> = {}): HandConfig {
  return {
    players: stacks.map((stack, i) => ({ id: `p${i}`, name: `P${i}`, stack })),
    button: 0,
    smallBlind: 50,
    bigBlind: 100,
    deck: fullDeck(),
    ...options,
  };
}

/** "f", "k" (check), "c", "b300" and "r900" for fold, check, call, bet to and raise to. */
function play(state: GameState, moves: string): GameState {
  for (const move of moves.split(' ').filter(Boolean)) {
    const to = Number(move.slice(1));
    const action = { f: { type: 'fold' }, k: { type: 'check' }, c: { type: 'call' }, b: { type: 'bet', to }, r: { type: 'raise', to } }[
      move[0]
    ] as GameAction;
    state = applyAction(state, action);
  }
  return state;
}

const legal = (state: GameState): LegalActions => legalActions(state)!;
const stacksOf = (state: GameState) => state.players.map((p) => p.stack);

/** Hole cards for up to 4 seats with a board where P0 > P1 > P2 > P3. */
const RANKED = {
  2: rigDeck('As Ad Ks Kd 2h 7c 9d Js 4c'),
  3: rigDeck('As Ad Ks Kd Qs Qd 2h 7c 9d Js 4c'),
  4: rigDeck('As Ad Ks Kd Qs Qd Ts Td 2h 7c 9d Js 4c'),
};
/** The royal flush on the board is everyone's hand. */
const BOARD_PLAYS_3 = rigDeck('2s 2d 3s 3d 4s 4d Ah Kh Qh Jh Th');

describe('createHand', () => {
  it('posts blinds and starts left of the big blind', () => {
    const state = createHand(setup([10_000, 10_000, 10_000, 10_000]));
    expect(state.players.map((p) => p.streetBet)).toEqual([0, 50, 100, 0]);
    expect(state.toAct).toBe(3);
    expect(state.currentBet).toBe(100);
    expect(legal(state)).toEqual({
      seat: 3,
      canFold: true,
      canCheck: false,
      call: { amount: 100, to: 100, allIn: false },
      raise: { min: 200, max: 10_000 },
    });
    expect(state.players[2].hole).toEqual([4, 5]);
  });

  it('heads-up: the button is the small blind, first preflop and last after it', () => {
    let state = createHand(setup([1000, 1000], { button: 1 }));
    expect(state.players.map((p) => p.streetBet)).toEqual([100, 50]);
    expect(state.toAct).toBe(1);
    state = play(state, 'c k');
    expect(state.street).toBe('flop');
    expect(state.toAct).toBe(0);
    expect(play(state, 'k').toAct).toBe(1);
  });

  it('takes antes before blinds, outside the street total', () => {
    const state = createHand(setup([1000, 1000, 1000], { ante: 10 }));
    expect(state.players.map((p) => p.totalBet)).toEqual([10, 60, 110]);
    expect(state.players.map((p) => p.streetBet)).toEqual([0, 50, 100]);
    expect(legal(state).call).toEqual({ amount: 100, to: 100, allIn: false });
    expect(state.events.map((e) => (e.type === 'post' ? `${e.seat}${e.kind}` : ''))).toEqual(['1ante', '2ante', '0ante', '1sb', '2bb']);
  });

  it('posts short when a stack cannot cover the ante or blind', () => {
    const state = createHand(setup([1000, 8, 40, 1000], { ante: 10 }));
    expect(state.players.map((p) => p.totalBet)).toEqual([10, 8, 40, 10]);
    expect(state.players.map((p) => p.allIn)).toEqual([false, true, true, false]);
    expect(state.events.filter((e) => e.type === 'post' && e.kind === 'sb')).toEqual([]);
    // The price stays one full big blind.
    expect(legal(state).call?.to).toBe(100);
    expect(legal(state).raise?.min).toBe(200);
  });

  it('rejects broken configs', () => {
    expect(() => createHand(setup([1000]))).toThrow('2 to 10');
    expect(() => createHand(setup([1000, 0]))).toThrow('Stack of P1');
    expect(() => createHand(setup([1000, 10.5]))).toThrow('whole number');
    expect(() => createHand(setup([1000, 1000], { button: 2 }))).toThrow('button');
    expect(() => createHand(setup([1000, 1000], { smallBlind: 200 }))).toThrow('small blind');
    expect(() => createHand(setup([1000, 1000], { deck: [...fullDeck().slice(1), 5] }))).toThrow('52 distinct');
  });
});

describe('betting', () => {
  it('gives the big blind an option in a limped pot', () => {
    const state = play(createHand(setup([1000, 1000, 1000])), 'c c');
    expect(legal(state)).toEqual({ seat: 2, canFold: false, canCheck: true, raise: { min: 200, max: 1000 } });
    expect(play(state, 'k').street).toBe('flop');
    const raised = play(state, 'r300');
    expect(raised.toAct).toBe(0);
    expect(legal(raised).raise?.min).toBe(500);
  });

  it('starts later streets with the first live seat left of the button', () => {
    const state = play(createHand(setup([1000, 1000, 1000])), 'c f k');
    expect(state.toAct).toBe(2);
    expect(state.currentBet).toBe(0);
    expect(legal(state).bet).toEqual({ min: 100, max: 900 });
  });

  it('sizes the minimum raise by the last full raise', () => {
    let state = play(createHand(setup([5000, 5000, 5000])), 'r300');
    expect(legal(state).raise?.min).toBe(500);
    state = play(state, 'r1000');
    expect(legal(state).raise?.min).toBe(1700);
    expect(() => play(state, 'r1699')).toThrow('outside 1700');
    // Resets on the next street.
    state = play(state, 'c c k b150');
    expect(legal(state).raise?.min).toBe(300);
  });

  it('lets a short stack bet or raise all-in below the minimum', () => {
    let state = play(createHand(setup([1000, 1000, 160])), 'c c');
    expect(legal(state).raise).toEqual({ min: 160, max: 160 });
    state = play(state, 'k k');
    expect(legal(state).bet).toEqual({ min: 60, max: 60 });
  });

  it('refuses illegal actions', () => {
    const state = createHand(setup([1000, 1000, 1000]));
    for (const move of ['k', 'b300', 'r150', 'r1001', 'r250.5', 'rNaN']) expect(() => play(state, move)).toThrow('Illegal action');
    const flop = play(state, 'c c k');
    for (const move of ['f', 'c', 'r300', 'b99', 'b901']) expect(() => play(flop, move)).toThrow('Illegal action');
    expect(() => applyAction(state, { type: 'shove' } as unknown as GameAction)).toThrow('unknown type');
    const over = play(state, 'f f');
    expect(legalActions(over)).toBeNull();
    expect(() => play(over, 'f')).toThrow('the hand is over');
  });
});

describe('short all-ins and reopening', () => {
  // Flop, P1 first to act: everyone put in 100 before it.
  const flop = (stacks: number[]) => {
    const state = createHand(setup(stacks.map((s) => s + 100)));
    return play(state, `${'c '.repeat(stacks.length - 1)}k`);
  };

  it('does not reopen for players who already acted', () => {
    // P1 bets 300, P2 calls, P0 is all-in for 450.
    let state = play(flop([450, 5000, 5000]), 'b300 c r450');
    expect(state.toAct).toBe(1);
    expect(state.lastRaise).toBe(300);
    expect(legal(state)).toEqual({ seat: 1, canFold: true, canCheck: false, call: { amount: 150, to: 450, allIn: false } });
    expect(() => play(state, 'r1000')).toThrow('cannot raise');
    state = play(state, 'c');
    expect(legal(state).raise).toBeUndefined();
    expect(play(state, 'c').street).toBe('turn');
  });

  it('stays open for players who have not acted yet', () => {
    // P1 bets 300, P2 is all-in for 450, P0 is still to act.
    const state = play(flop([5000, 5000, 450]), 'b300 r450');
    expect(state.toAct).toBe(0);
    expect(legal(state).raise).toEqual({ min: 750, max: 5000 });
    // P0's full raise reopens it for P1.
    expect(legal(play(state, 'r1000')).raise?.min).toBe(1550);
    // A flat call doesn't.
    expect(legal(play(state, 'c')).raise).toBeUndefined();
  });

  it('reopens when several short all-ins add up to a full raise', () => {
    // P1 bets 300, P2 all-in 500, P3 all-in 650, P0 calls 650: P1 faces 350 more.
    const state = play(flop([5000, 5000, 500, 650]), 'b300 r500 r650 c');
    expect(state.toAct).toBe(1);
    expect(legal(state).raise).toEqual({ min: 950, max: 5000 });
  });

  it('judges each player by what they face themselves', () => {
    // P1 bets 300, P2 all-in 500, P3 calls 500, P4 all-in 650. P1 faces 350, P3 only 150.
    const state = play(flop([5000, 5000, 500, 5000, 650]), 'b300 r500 c r650 f');
    expect(state.toAct).toBe(1);
    expect(legal(state).raise?.min).toBe(950);
    const p3 = play(state, 'c');
    expect(p3.toAct).toBe(3);
    expect(legal(p3).raise).toBeUndefined();
  });

  it('does not reopen for a checker facing an all-in below the minimum bet', () => {
    // P1 checks, P2 is all-in for 60.
    const state = play(flop([5000, 5000, 60]), 'k b60');
    expect(legal(state).raise).toEqual({ min: 160, max: 5000 });
    expect(legal(play(state, 'c')).raise).toBeUndefined();
  });

  it('offers no raise when nobody could call it', () => {
    const state = play(createHand(setup([5000, 1000])), 'c r1000');
    expect(legal(state)).toEqual({ seat: 0, canFold: true, canCheck: false, call: { amount: 900, to: 1000, allIn: false } });
  });
});

describe('ending without a showdown', () => {
  it('returns the uncalled bet and pays the rest', () => {
    const state = play(createHand(setup([1000, 1000, 1000])), 'r300 f f');
    expect(state.events.slice(-2)).toEqual([
      { type: 'refund', seat: 0, amount: 200 },
      { type: 'win', seat: 0, amount: 250, pot: 0 },
    ]);
    expect(state.result).toEqual({
      pots: [{ amount: 250, eligible: [0] }],
      winnings: [250, 0, 0],
      net: [150, -50, -100],
      showdown: false,
    });
    expect(state.board).toEqual([]);
  });

  it('gives the big blind a walk', () => {
    expect(play(createHand(setup([1000, 1000, 1000])), 'f f').result?.net).toEqual([0, -50, 50]);
    // Short big blinds: only what the small blind didn't match comes back.
    const short = play(createHand(setup([1000, 1000, 80])), 'f f');
    expect(short.events.at(-2)).toEqual({ type: 'refund', seat: 2, amount: 30 });
    expect(short.result?.net).toEqual([0, -50, 50]);
    expect(stacksOf(short)).toEqual([1000, 950, 130]);
  });
});

describe('all-in and showdown', () => {
  it('deals the rest of the board and refunds the bigger stack', () => {
    const state = play(createHand(setup([5000, 1000], { deck: RANKED[2] })), 'r5000 c');
    expect(state.street).toBe('river');
    expect(state.board).toHaveLength(5);
    expect(state.events.map((e) => e.type).slice(4)).toEqual(['refund', 'street', 'street', 'street', 'show', 'show', 'win']);
    expect(state.result).toEqual({ pots: [{ amount: 2000, eligible: [0, 1] }], winnings: [2000, 0], net: [1000, -1000], showdown: true });
  });

  it('runs out when the blinds put a player all-in and the other already covers it', () => {
    // Heads-up, the big blind has 30: the small blind's 50 is enough.
    const shortBig = createHand(setup([1000, 30], { deck: RANKED[2] }));
    expect(shortBig.toAct).toBeNull();
    expect(shortBig.events).toContainEqual({ type: 'refund', seat: 0, amount: 20 });
    expect(shortBig.result?.net).toEqual([30, -30]);
    const shortSmall = createHand(setup([20, 1000], { deck: RANKED[2] }));
    expect(shortSmall.result?.net).toEqual([20, -20]);
    expect(shortSmall.events).toContainEqual({ type: 'refund', seat: 1, amount: 80 });
  });

  it('only charges what a lone short big blind has', () => {
    const state = createHand(setup([1000, 80]));
    expect(legal(state)).toEqual({ seat: 0, canFold: true, canCheck: false, call: { amount: 30, to: 80, allIn: false } });
    // Three-handed the full blind is due while others can still bet.
    const three = createHand(setup([1000, 1000, 80]));
    expect(legal(three).call?.amount).toBe(100);
    expect(legal(play(three, 'f')).call?.amount).toBe(30);
    expect(legal(play(three, 'c')).call?.amount).toBe(50);
  });

  it('keeps betting on the side when only one player is all-in', () => {
    const state = play(createHand(setup([300, 5000, 5000], { deck: RANKED[3] })), 'r300 c c');
    expect(state.street).toBe('flop');
    const done = play(state, 'b400 c k k k k');
    expect(done.result?.pots).toEqual([
      { amount: 900, eligible: [0, 1, 2] },
      { amount: 800, eligible: [1, 2] },
    ]);
    expect(done.result?.net).toEqual([600, 100, -700]);
  });

  it('builds several side pots', () => {
    // The best hand has the shortest stack, and so on down.
    const state = play(createHand(setup([200, 500, 900, 2000], { deck: RANKED[4] })), 'r2000 c c c');
    expect(state.result).toEqual({
      pots: [
        { amount: 800, eligible: [0, 1, 2, 3] },
        { amount: 900, eligible: [1, 2, 3] },
        { amount: 800, eligible: [2, 3] },
      ],
      winnings: [800, 900, 800, 0],
      net: [600, 400, -100, -900],
      showdown: true,
    });
    expect(state.events).toContainEqual({ type: 'refund', seat: 3, amount: 1100 });
  });

  it("leaves folded players' chips in the pots they paid into", () => {
    // P3 raises to 300 and folds to all-ins of 200 (P0), 700 (P1) and 1000 (P2).
    const state = play(createHand(setup([200, 700, 1000, 5000], { deck: RANKED[4] })), 'r300 c r700 r1000 f');
    expect(state.result?.pots).toEqual([
      { amount: 800, eligible: [0, 1, 2] },
      { amount: 1100, eligible: [1, 2] },
    ]);
    expect(state.result?.net).toEqual([600, 400, -700, -300]);
    expect(state.events.filter((e) => e.type === 'show').map((e) => e.seat)).toEqual([1, 2, 0]);
  });

  it('awards dead money above every all-in to the player who covered it', () => {
    // P0 limps behind a big blind of 30, the small blind folds: 20 of its chips are out of P2's reach.
    const state = play(createHand(setup([1000, 1000, 30], { deck: rigDeck('Ks Kd Qs Qd As Ad 2h 7c 9d Js 4c') })), 'c f');
    expect(state.events).toContainEqual({ type: 'refund', seat: 0, amount: 50 });
    expect(state.result?.pots).toEqual([
      { amount: 90, eligible: [0, 2] },
      { amount: 40, eligible: [0] },
    ]);
    expect(state.result?.net).toEqual([-10, -50, 60]);
  });

  it('splits pots, odd chips going left of the button first', () => {
    const config = setup([1000, 1000, 1000, 1000], {
      smallBlind: 1,
      bigBlind: 2,
      button: 3,
      deck: rigDeck('2s 2d 3s 3d 4s 4d 5s 5d Ah Kh Qh Jh Th'),
    });
    // The small blind (P0) folds 1 chip; 7 chips for P1, P2 and P3 (the button).
    const state = play(createHand(config), 'c c f k k k k k k k k k k');
    expect(state.result?.pots).toEqual([{ amount: 7, eligible: [1, 2, 3] }]);
    expect(state.result?.winnings).toEqual([0, 3, 2, 2]);
  });

  it('splits each side pot among its own winners', () => {
    const state = play(createHand(setup([201, 500, 500], { deck: BOARD_PLAYS_3, button: 2 })), 'r500 c c');
    expect(state.result?.pots.map((p) => p.amount)).toEqual([603, 598]);
    expect(state.result?.winnings).toEqual([201, 500, 500]);
    expect(state.result?.net).toEqual([0, 0, 0]);
  });
});

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** Net results worked out one contribution level at a time, as an independent check. */
function expectedNet(state: GameState): number[] {
  const { players, board } = state;
  const net = players.map((p) => -p.totalBet);
  const live = players.filter((p) => !p.folded);
  const strength = (seat: number) => (live.length === 1 ? 0 : evaluate([...players[seat].hole, ...board]));
  let carried = 0;
  let previous = 0;
  for (const level of [...new Set(players.map((p) => p.totalBet))].sort((a, b) => a - b)) {
    const contenders = live.filter((p) => p.totalBet >= level);
    carried += players.filter((p) => p.totalBet >= level).length * (level - previous);
    previous = level;
    if (contenders.length === 0) continue;
    const best = Math.max(...contenders.map((p) => strength(p.seat)));
    const winners = contenders.filter((p) => strength(p.seat) === best);
    for (const p of winners) net[p.seat] += carried / winners.length;
    carried = 0;
  }
  return net;
}

describe('random hands', () => {
  it('always ends legally with every chip accounted for', () => {
    const random = seededRandom(7);
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
    const endings = { fold: 0, showdown: 0, sidePots: 0, refunds: 0, split: 0 };

    for (let hand = 0; hand < 6000; hand++) {
      const n = int(2, 9);
      // Mix of tiny, short and deep stacks to hit the all-in corner cases.
      const stacks = Array.from({ length: n }, () => int(1, [120, 600, 3000, 20_000][int(0, 3)]));
      const total = stacks.reduce((a, b) => a + b, 0);
      const config = setup(stacks, { button: int(0, n - 1), ante: int(0, 2) * 7, deck: shuffle(fullDeck(), (max) => int(0, max - 1)) });
      let state = deepFreeze(createHand(config));
      const steps = [state];

      const check = (ok: boolean, what: string) => {
        if (!ok) throw new Error(`Hand ${hand}: ${what}\n${JSON.stringify(state)}`);
      };
      const checkState = () => {
        const inStacks = state.players.reduce((sum, p) => sum + p.stack, 0);
        check(inStacks + (state.result ? 0 : potTotal(state)) === total, 'chips not conserved');
        check(state.players.every((p) => p.stack >= 0 && Number.isInteger(p.stack)), 'bad stack');
        check((state.toAct === null) === (state.result !== undefined), 'over without a result');
      };
      checkState();

      while (state.toAct !== null) {
        check(steps.length < 500, 'does not end');
        const options = legal(state);
        const player = state.players[options.seat];
        check(options.seat === state.toAct && !player.folded && !player.allIn, 'wrong player to act');
        check(options.canCheck !== (options.call !== undefined), 'check and call must exclude each other');
        const all = player.streetBet + player.stack;
        if (options.call) check(options.call.amount > 0 && options.call.amount <= player.stack, 'bad call');
        const range = options.bet ?? options.raise;
        const kind = options.bet ? 'bet' : 'raise';
        if (range) check(range.min <= range.max && range.max === all && range.min > state.currentBet, 'bad range');

        const illegal: GameAction[] = [options.canCheck ? { type: 'call' } : { type: 'check' }, { type: kind, to: all + 1 }];
        if (range) illegal.push({ type: kind, to: range.min - 1 }, { type: kind === 'bet' ? 'raise' : 'bet', to: range.min });
        for (const action of illegal) {
          let threw = false;
          try {
            applyAction(state, action);
          } catch {
            threw = true;
          }
          check(threw, `accepted ${JSON.stringify(action)}`);
        }

        const roll = random();
        let action: GameAction = options.canCheck ? { type: 'check' } : { type: 'call' };
        if (range && roll < 0.35) {
          const to = [range.min, range.max, int(range.min, range.max), Math.min(range.max, range.min * 2)][int(0, 3)];
          action = { type: kind, to };
        } else if (options.canFold && roll > 0.75) action = { type: 'fold' };
        state = deepFreeze(applyAction(state, action));
        steps.push(state);
        checkState();
      }

      const result = state.result!;
      check(result.net.reduce((a, b) => a + b, 0) === 0, 'net does not sum to 0');
      check(result.pots.reduce((a, p) => a + p.amount, 0) === potTotal(state), 'pots do not match the bets');
      check(result.winnings.reduce((a, b) => a + b, 0) === potTotal(state), 'winnings do not match the pots');
      const expected = expectedNet(state);
      // Odd chips move at most one chip per pot.
      check(result.net.every((x, seat) => Math.abs(x - expected[seat]) <= result.pots.length), 'wrong payout');
      check(result.showdown === (state.players.filter((p) => !p.folded).length > 1), 'wrong showdown flag');
      check(!result.showdown || state.board.length === 5, 'showdown without a full board');
      if (hand % 20 === 0) expect(replayHand(config, state.events)).toEqual(steps);

      if (result.showdown) endings.showdown++;
      else endings.fold++;
      if (result.pots.length > 1) endings.sidePots++;
      if (state.events.some((e) => e.type === 'refund')) endings.refunds++;
      if (result.winnings.filter((w) => w > 0).length > 1 && result.pots.length === 1) endings.split++;
    }
    // The generator must actually reach the interesting endings.
    for (const count of Object.values(endings)) expect(count).toBeGreaterThan(20);
  }, 30_000);
});
