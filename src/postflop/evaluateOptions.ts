/**
 * Rough EV and a grade for every option. This is coach advice from a simple model, not a solver:
 * one street is worked out with villain's estimated range, later streets are rules of thumb.
 *
 * ── EV, in chips relative to folding now ────────────────────────────────────────────────────
 *  - Call:  equity × realisation × final pot − price. Realisation (REALISE) says how much of the raw equity a
 *           hand turns into money before the river: more in position and with strong hands or draws that
 *           get paid when they hit, less out of position and with weak pairs or nothing. 1 on the river.
 *  - Bet:   folds × pot + calls × (equity against the hands that call × final pot − bet) + raises (hero
 *           continues when that pays, otherwise the bet is lost). Strong hands add FUTURE for later streets.
 *  - Check: equity × realisation × pot, plus a share of FUTURE for strong hands.
 *  - SIZE_COST shifts close decisions to small bets on dry boards and bigger ones on wet boards.
 *
 * ── Grades ──────────────────────────────────────────────────────────────────────────────────
 * The EV gap to the best option, as a share of the pot, decides (GAPS, FOLD_GAPS). `ceiling` and `floor` then
 * correct what a one-street model gets wrong: huge all-ins, raising medium hands, slow-playing, checking weak hands.
 */
import { evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import type { Result } from '../poker/grading';
import { pickRunouts, type RangeArrays } from './strength';
import type { BoardTexture, HandReading, PostflopChoice, PostflopGroup, PostflopSituation, PostflopStreet } from './types';
import { defend, type HandState } from './villain';

const FLOP_RUNOUTS = 47 * 6;

/** Equity realisation out of position / in position. */
const REALISE: Record<'flop' | 'turn', Record<PostflopGroup, [number, number]>> = {
  flop: { monster: [1.05, 1.1], overpair: [0.95, 1.02], topPair: [0.92, 1], weakPair: [0.8, 0.92], strongDraw: [0.95, 1.05], weakDraw: [0.82, 0.94], air: [0.58, 0.76] },
  turn: { monster: [1.05, 1.1], overpair: [0.97, 1.02], topPair: [0.94, 1], weakPair: [0.86, 0.94], strongDraw: [1.18, 1.3], weakDraw: [0.95, 1.08], air: [0.7, 0.8] },
};
export const realisation = (street: PostflopStreet, group: PostflopGroup, inPosition: boolean) => (street === 'river' ? 1 : REALISE[street][group][inPosition ? 1 : 0]);

/** Later-street winnings of a hand that is ahead, as a share of the pot. */
const FUTURE: Record<PostflopStreet, number> = { flop: 0.4, turn: 0.28, river: 0 };
const FUTURE_AFTER_CHECK: Record<PostflopStreet, number> = { flop: 0.5, turn: 0.3, river: 0 };

/** On a wet board callers keep more hands that won't fold later, so bluffing with nothing costs extra. */
const AIR_ON_WET = 0.07;

type BetSize = 'b33' | 'b50' | 'b75' | 'b100';
const SIZE_COST: Record<BoardTexture['wetness'], Record<BetSize, number>> = {
  dry: { b33: 0, b50: 0.035, b75: 0.09, b100: 0.16 },
  medium: { b33: 0.04, b50: 0, b75: 0.02, b100: 0.09 },
  wet: { b33: 0.1, b50: 0.02, b75: 0, b100: 0.04 },
};

export interface OptionNumbers {
  choice: PostflopChoice;
  /** Chips relative to folding. */
  ev: number;
  result: Result;
  foldFrequency?: number;
  equityWhenCalled?: number;
}

export interface Numbers {
  equity: number;
  potOdds?: number;
  options: OptionNumbers[];
  best: PostflopChoice;
}

/** Hero's equity against each combo of villain's range, and against the whole range. */
export function equityByCombo(hole: [CardId, CardId], board: CardId[], villain: RangeArrays, random: RandomFn): { each: Float64Array; total: number } {
  const runouts = pickRunouts(board, hole, board.length === 3 ? FLOP_RUNOUTS : 46, random);
  const won = new Float64Array(villain.n);
  const seen = new Float64Array(villain.n);
  for (const runout of runouts) {
    const [r, s] = [runout[0] ?? -1, runout[1] ?? -1];
    const [c0, c1, c2, c3, c4] = [...board, ...runout];
    const mine = evaluate7(hole[0], hole[1], c0, c1, c2, c3, c4);
    for (let i = 0; i < villain.n; i++) {
      const x = villain.a[i];
      const y = villain.b[i];
      if (villain.weight[i] <= 0 || x === r || y === r || x === s || y === s) continue;
      const theirs = evaluate7(x, y, c0, c1, c2, c3, c4);
      won[i] += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
      seen[i]++;
    }
  }
  let sum = 0;
  let total = 0;
  for (let i = 0; i < villain.n; i++) {
    if (!seen[i]) continue;
    won[i] /= seen[i];
    sum += won[i] * villain.weight[i];
    total += villain.weight[i];
  }
  return { each: won, total: total ? sum / total : 0.5 };
}

/** `answer`: how villain responds to a bet. Live play passes one that knows the player's style. */
export function evaluateOptions(hole: [CardId, CardId], board: CardId[], spot: PostflopSituation, state: HandState, hand: HandReading, texture: BoardTexture, random: RandomFn, answer: typeof defend = defend): Numbers {
  const { street, heroInPosition: ip, toCall } = spot;
  const { villain, villainStrength } = state;
  const { each, total: equity } = equityByCombo(hole, board, villain, random);
  const real = realisation(street, hand.group, ip);
  const pot = spot.pot;
  const facing = toCall > 0;
  const potOdds = facing ? toCall / (pot + toCall) : undefined;

  const future = (share: number, eq: number, finalPot: number, behind: number) => share * Math.max(0, 2 * eq - 1) * Math.min(finalPot, behind);

  const aggressive = (choice: PostflopChoice, to: number, adds: number): OptionNumbers => {
    // Villain can't put in more than their stack; the rest comes back.
    const risk = Math.min(adds, spot.villainStack + spot.villainBet - spot.heroBet);
    const price = to - (adds - risk) - spot.villainBet;
    const { continues, raises } = answer(villain, villainStrength, { street, wetness: texture.wetness }, risk, pot);
    let folds = 0;
    let called = 0;
    let calledWon = 0;
    let raised = 0;
    let raisedWon = 0;
    for (let i = 0; i < villain.n; i++) {
      const w = villain.weight[i];
      if (w <= 0) continue;
      const canRaise = choice !== 'allin';
      const r = canRaise ? raises[i] : 0;
      const c = continues[i] - r;
      folds += w * (1 - continues[i]);
      called += w * c;
      calledWon += w * c * each[i];
      raised += w * r;
      raisedWon += w * r * each[i];
    }
    const all = folds + called + raised;
    const eqCalled = called ? calledWon / called : 0.5;
    const eqRaised = raised ? raisedWon / raised : 0.5;
    const finalPot = pot + risk + price;
    const behind = Math.min(spot.heroStack - risk, spot.villainStack - price);
    const evCalled = eqCalled * (choice === 'allin' ? 1 : real) * finalPot - risk + future(FUTURE[street], eqCalled, finalPot, behind);
    // Raised to three times our bet: go on when that pays, else give up the bet.
    const more = Math.min(behind, 2 * risk);
    const evRaised = Math.max(-risk, eqRaised * real * (finalPot + 2 * more) - risk - more);
    // On the river size follows the hand, not the texture: a small bluff folds out too little.
    const sizeCost = street !== 'river' ? SIZE_COST[texture.wetness][choice as BetSize] : choice === 'b33' && equity < 0.2 ? 0.05 : 0;
    const airCost = street !== 'river' && hand.group === 'air' && texture.wetness === 'wet' ? AIR_ON_WET : 0;
    const cost = facing || choice === 'allin' ? 0 : sizeCost + airCost;
    return {
      choice,
      result: 'mistake',
      ev: (folds * pot + called * evCalled + raised * evRaised) / all - cost * pot,
      foldFrequency: folds / all,
      equityWhenCalled: called + raised ? (calledWon + raisedWon) / (called + raised) : 0.5,
    };
  };

  const options = spot.options.map(({ choice, to, adds }): OptionNumbers => {
    if (choice === 'fold') return { choice, ev: 0, result: 'mistake' };
    if (choice === 'call') return { choice, ev: equity * real * (pot + toCall) - toCall + future(FUTURE[street] * 0.5, equity, pot + toCall, spot.heroStack - toCall), result: 'mistake' };
    if (choice === 'check') {
      // Out of position on the river villain still acts: strong hands can win a bet, the rest sometimes face one.
      const last = street === 'river' && !ip ? (equity > 0.8 ? 1.12 : 0.94) : 1;
      return { choice, ev: equity * Math.min(real, 1.05) * last * pot + future(FUTURE_AFTER_CHECK[street], equity, pot, spot.heroStack), result: 'mistake' };
    }
    return aggressive(choice, to, adds);
  });

  const best = grade(options, { spot, hand, texture, equity, potOdds });
  return { equity, potOdds, options, best };
}

// ───────────── Grades ─────────────

/** Largest EV gap to the best option, as a share of the pot, that still counts as good / OK. */
const GAPS = { flop: { good: 0.045, ok: 0.16 }, turn: { good: 0.045, ok: 0.16 }, river: { good: 0.03, ok: 0.12 } };
/** Folding, or calling when folding is best, is compared more strictly: there the price is known. */
const FOLD_GAPS = { good: 0.02, ok: 0.08 };
/** Letting go of a hand that has nothing yet costs little: more room for a fold to be OK. */
const WEAK_FOLD_OK = 0.12;
/** How far a strong draw may be below the pot odds for a flop call to still be OK. */
const DRAW_ROOM = 0.03;

interface Context {
  spot: PostflopSituation;
  hand: HandReading;
  texture: BoardTexture;
  equity: number;
  potOdds?: number;
}

const RANK: Record<Result, number> = { mistake: 0, mixed: 1, correct: 2 };
const VALUE_GROUPS: readonly PostflopGroup[] = ['monster', 'overpair', 'topPair'];
const BET_SIZES: readonly PostflopChoice[] = ['b33', 'b50', 'b75', 'b100'];

/** The best grade an option can get, whatever the model says. */
function ceiling(o: OptionNumbers, ctx: Context, options: readonly OptionNumbers[]): Result {
  const { spot, hand, equity } = ctx;
  const { street, pot } = spot;
  const { group } = hand;
  const called = o.equityWhenCalled ?? 0;
  if (o.choice === 'fold') return group === 'monster' ? 'mistake' : 'correct';
  if (o.choice === 'allin') {
    const adds = Math.min(spot.heroStack, spot.villainStack + spot.villainBet - spot.heroBet);
    if (spot.toCall > 0 && !options.some((x) => x.choice === 'raise')) {
      // All-in is the only raise left.
      return raiseCeiling(group, street, called);
    }
    const ratio = adds / pot;
    // With a normal raise available, shoving is at most an alternative.
    if (spot.toCall > 0) return called >= 0.6 && ratio <= 1.5 ? 'mixed' : 'mistake';
    // Many times the pot only gets called by better hands.
    if (ratio > 3 || called < 0.6) return ratio <= 1.25 && group !== 'weakPair' ? 'correct' : 'mistake';
    return ratio <= 1.5 ? 'correct' : street === 'flop' || equity < 0.9 ? 'mistake' : 'mixed';
  }
  if (o.choice === 'raise') return raiseCeiling(group, street, called);
  // The board plays: betting only folds out hands that split the pot, and people don't fold those.
  if (o.choice !== 'check' && hand.label === 'Playing the board' && equity > 0.25) return 'mistake';
  if (group === 'weakPair' && equity >= 0.2) {
    // A weak pair wants a cheap showdown, not a big pot. (One that never wins is just a bluff.)
    if (o.choice === 'b100') return 'mistake';
    if (o.choice === 'b75') return called >= 0.5 ? 'correct' : street === 'flop' ? 'mixed' : 'mistake';
    if (o.choice === 'b50' && called < 0.45) return 'mixed';
  }
  return 'correct';
}

function raiseCeiling(group: PostflopGroup, street: PostflopStreet, called: number): Result {
  switch (group) {
    case 'monster':
      return called >= 0.5 ? 'correct' : called >= 0.4 ? 'mixed' : 'mistake';
    case 'overpair':
      return called >= 0.6 && street === 'flop' ? 'correct' : called >= 0.5 ? 'mixed' : 'mistake';
    case 'topPair':
      return called >= (street === 'flop' ? 0.5 : 0.6) ? 'mixed' : 'mistake';
    case 'strongDraw':
      return street === 'flop' ? 'correct' : 'mixed';
    case 'weakDraw':
      return street === 'flop' ? 'mixed' : 'mistake';
    default:
      return 'mistake';
  }
}

/** The worst grade an option can get, whatever the model says. */
function floor(o: OptionNumbers, ctx: Context): Result {
  const { spot, hand, texture, equity, potOdds = 0 } = ctx;
  const { street, heroInPosition } = spot;
  const { group } = hand;
  if (o.choice === 'check') {
    // Giving up with a weak hand or taking a free card is never a blunder. Medium hands like checking.
    if (group !== 'monster' && group !== 'overpair') return 'mixed';
    // Trapping: fine on a dry board, or out of position on the river, where villain can still bet.
    if (street !== 'river' && texture.wetness === 'dry') return 'mixed';
    return street === 'river' && !heroInPosition ? 'mixed' : 'mistake';
  }
  if (o.choice === 'call') {
    if (group === 'monster') return street === 'flop' && texture.wetness === 'dry' ? 'correct' : 'mixed';
    // A call that makes money is never a mistake, even if raising is better.
    if (group === 'strongDraw' && street === 'flop') {
      if (equity >= potOdds) return 'correct';
      // A little short of the price: hitting the draw wins more later.
      if (equity >= potOdds - DRAW_ROOM) return 'mixed';
    }
    if (o.ev >= FOLD_GAPS.good * spot.pot) return 'mixed';
  }
  // With the best hands a big bet is always fine.
  if (group === 'monster' && equity >= 0.85 && (o.choice === 'b75' || (o.choice === 'b100' && street === 'river'))) return 'correct';
  if (BET_SIZES.includes(o.choice) && VALUE_GROUPS.includes(group) && o.equityWhenCalled! >= 0.5) {
    return street === 'flop' && texture.wetness === 'dry' && (o.choice === 'b33' || o.choice === 'b50') ? 'correct' : 'mixed';
  }
  return 'mistake';
}

/** Checking gets some extra room: without the lead or a strong hand it's a matter of style. */
function checkRoom({ hand, spot }: Context): number {
  if (spot.street === 'river' || VALUE_GROUPS.includes(hand.group)) return 0;
  return (spot.heroInPosition ? 0 : 0.03) + (hand.group === 'weakPair' ? 0.02 : 0);
}

/** Sets results in place, keeps the EVs in line with them, and returns the best choice. */
function grade(options: OptionNumbers[], ctx: Context): PostflopChoice {
  const unit = ctx.spot.pot;
  const limits = options.map((o) => ({ high: ceiling(o, ctx, options), low: floor(o, ctx) }));
  let best = options.find((o) => o.choice === (ctx.spot.toCall > 0 ? 'call' : 'check'))!;
  options.forEach((o, i) => {
    if (limits[i].high === 'correct' && o.ev > best.ev) best = o;
  });
  // Without a good raise it's call or fold.
  const top = best.ev;
  options.forEach((o, i) => {
    const strict = o.choice === 'fold' || best.choice === 'fold';
    const gaps = !strict ? GAPS[ctx.spot.street] : o.choice === 'fold' && (ctx.hand.group === 'air' || ctx.hand.group === 'weakDraw') ? { ...FOLD_GAPS, ok: WEAK_FOLD_OK } : FOLD_GAPS;
    const room = o.choice === 'check' ? checkRoom(ctx) : 0;
    const gap = (top - o.ev) / unit - room;
    let result: Result = gap <= gaps.good ? 'correct' : gap <= gaps.ok ? 'mixed' : 'mistake';
    if (RANK[result] > RANK[limits[i].high]) result = limits[i].high;
    if (RANK[result] < RANK[limits[i].low]) result = limits[i].low;
    o.result = result;
  });
  // The size next to a good one can't be a blunder.
  BET_SIZES.forEach((size, n) => {
    const i = options.findIndex((o) => o.choice === size);
    if (i < 0 || options[i].result !== 'mistake' || limits[i].high === 'mistake') return;
    const near = [BET_SIZES[n - 1], BET_SIZES[n + 1]];
    if (options.some((o) => near.includes(o.choice) && o.result === 'correct')) options[i].result = 'mixed';
  });
  // Before the river, a smaller bluff can't be a blunder when a bigger one is fine: it risks less.
  if (ctx.spot.street !== 'river' && !VALUE_GROUPS.includes(ctx.hand.group)) {
    let biggerIsFine = false;
    for (const size of [...BET_SIZES].reverse()) {
      const i = options.findIndex((o) => o.choice === size);
      if (i < 0) continue;
      if (options[i].result !== 'mistake') biggerIsFine = true;
      else if (biggerIsFine && limits[i].high !== 'mistake') options[i].result = 'mixed';
    }
  }
  const gaps = GAPS[ctx.spot.street];
  // An option that was marked down or up shows an EV that fits its grade.
  for (const o of options) {
    if (o === best || o.choice === 'fold') continue;
    if (o.result === 'mixed') o.ev = Math.min(top - gaps.good * unit, Math.max(top - gaps.ok * unit, o.ev));
    else if (o.result === 'mistake') o.ev = Math.min(top - gaps.ok * unit, o.ev);
    else o.ev = Math.min(top, Math.max(top - gaps.good * unit, o.ev));
  }
  return best.choice;
}
