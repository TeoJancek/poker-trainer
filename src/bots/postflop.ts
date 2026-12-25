/**
 * After the flop. The bot reads its hand, estimates everyone's range, plays the hand out against them and then
 * decides: value bets are bets that better than half of the calling hands pay off, bluffs need draws or fold
 * equity, calls need the pot odds. The style shifts every one of these bars and how often it goes for a bet.
 */
import type { GameAction } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { beatsShare, readBoard, readHand } from '../postflop/reading';
import type { BoardTexture, HandReading, WeightedCombo } from '../postflop/types';
import { toArrays } from '../postflop/strength';
import { topShare } from './board';
import { playOut, type PlayOut, type Rival } from './equity';
import { actingOrder } from './line';
import { callOrCheck, effectiveStack, giveUp, opponentsOf, potOdds, raiseTo, shove } from './moves';
import { continueShare, readOpponents } from './ranges';
import { onBubble } from './shortStack';
import { STYLES, styleOf, type Style } from './styles';
import type { BotStyle, TableView } from './types';

export type RangeReader = (view: TableView) => (WeightedCombo[] | null)[];

interface Opponent {
  rival: Rival;
  allIn: boolean;
  style: BotStyle;
}

interface Table {
  view: TableView;
  style: BotStyle;
  s: Style;
  random: RandomFn;
  samples: number;
  hand: HandReading;
  texture: BoardTexture;
  opponents: Opponent[];
  scores: Float32Array;
  /** Chips we can still win or lose. */
  stake: number;
  /** Acts last among those who can still bet. */
  inPosition: boolean;
  /** The seat with the lead from the previous street, or -1. */
  leader: number;
  river: boolean;
  /** Equity against everyone's whole range. */
  equity: number;
}

/** What happens when we put in `risk` more chips to win `pot`. */
function tryBet(t: Table, risk: number, pot: number): PlayOut {
  const rivals = t.opponents.map(({ rival, allIn, style }): Rival => (allIn ? rival : { range: rival.range, stays: topShare(rival.range, t.scores, continueShare(risk / pot, style)) }));
  return playOut(t.view.hole, t.view.board, rivals, t.samples, t.random);
}

/** Who bet or raised last on the previous street, or -1 when it was checked through: they are expected to go on. */
function leaderOf(view: TableView): number {
  const streets = ['preflop', 'flop', 'turn', 'river'] as const;
  const before = streets[streets.indexOf(view.street) - 1];
  return view.events.reduce((seat, e) => (e.type === 'action' && e.street === before && (e.action === 'bet' || e.action === 'raise') ? e.seat : seat), -1);
}

export function postflopAction(view: TableView, style: BotStyle, random: RandomFn, samples: number, readRanges: RangeReader): GameAction {
  const own = readOpponents(view);
  const count = view.players.length;
  const live = opponentsOf(view);
  // The coach's reading where it has one, else our own.
  const read = readRanges(view);
  const opponents = live.map((p): Opponent => {
    const known = read[p.seat];
    return { rival: { range: known?.length ? toArrays(known) : own.ranges.get(p.seat)! }, allIn: p.allIn, style: styleOf(view.styles[p.seat]) };
  });
  const order = actingOrder(count, view.button, view.seat);
  const t: Table = {
    view,
    style,
    s: STYLES[style],
    random,
    samples,
    hand: readHand(view.hole, view.board),
    texture: readBoard(view.board),
    opponents,
    scores: own.scores,
    stake: effectiveStack(view),
    inPosition: live.every((p) => p.allIn || actingOrder(count, view.button, p.seat) < order),
    leader: leaderOf(view),
    river: view.board.length === 5,
    equity: playOut(view.hole, view.board, opponents.map((o) => o.rival), samples, random).equity,
  };
  return view.legal.call ? facingBet(t) : firstToBet(t);
}

// ───────────── Nobody has bet ─────────────

/** A size as a fraction of the pot. The same sizes are used for strong hands and bluffs. */
function pickSize({ s, texture, river, random, opponents }: Table): number {
  const r = random();
  if (river) return r < 0.25 ? 0.33 : r < 0.6 - s.bigBets * 0.3 ? 0.5 : r < 1 - s.bigBets * 0.7 ? 0.75 : r < 1 - s.bigBets * 0.2 ? 1 : 1.25;
  // Dry boards need little, wet boards and crowds more.
  const base = { dry: 0.33, medium: 0.5, wet: 0.66 }[texture.wetness] + (opponents.length > 1 ? 0.12 : 0) + (texture.wetness !== 'dry' && r < s.bigBets ? 0.25 : 0);
  return r > 0.85 ? base + 0.17 : base;
}

function firstToBet(t: Table): GameAction {
  const { view, s, hand, random, opponents, river, stake, equity } = t;
  const check: GameAction = { type: 'check' };
  const pot = view.pot;
  if (!view.legal.bet || stake <= 0) return check;
  const flop = view.street === 'flop';
  const crowd = opponents.length;
  const leading = t.leader === view.seat;
  // Someone else has the lead and still has to act: usually let them bet.
  const theirs = !leading && t.leader >= 0 && !view.players[t.leader].folded && !view.players[t.leader].allIn;
  const acted = view.events.some((e) => e.type === 'action' && e.street === view.street && e.seat === t.leader);
  if (theirs && !acted && random() < (t.style === 'station' ? 0.75 : 0.9)) return check;

  let size = pickSize(t);
  const strong = hand.group === 'monster' || equity > 0.88;
  const bet = (fraction: number): GameAction => {
    const chips = fraction * pot;
    // Betting more than half of a short stack, or leaving less than a third of the pot, means all of it
    // (on the river only with a hand that wants the bigger bet called).
    return (chips >= stake * 0.55 && stake < pot * 1.3 && (!river || strong)) || stake - chips < pot * 0.35 ? shove(view) : raiseTo(view, chips);
  };
  let plan = tryBet(t, Math.min(stake, size * pot), pot);
  const bar = (river ? s.riverValueBar : s.valueBar) + (t.inPosition ? 0 : 0.02);
  if (plan.equity < bar && size > 0.4 && equity > 0.5 && random() < 0.6) {
    // Too much for the hands we beat: a small bet may still get paid by worse.
    size = 0.33;
    plan = tryBet(t, Math.min(stake, size * pot), pot);
  }

  const made = hand.group !== 'air' && hand.group !== 'weakDraw';
  if ((made || equity > 0.7) && plan.equity >= bar) {
    // Last chance to be paid: checking behind with a very strong hand wins nothing.
    if (strong && river && (t.inPosition ? equity > 0.8 : equity > 0.93) && random() < (t.style === 'station' ? 0.8 : t.inPosition ? 0.98 : 0.9)) return bet(size);
    if (strong && !river && t.texture.wetness !== 'wet' && random() < s.slowPlay) return check;
    const eager = strong && (river || view.street === 'turn') ? Math.min(0.97, s.valueBet + 0.12 + (t.style === 'station' ? 0.15 : 0)) : s.valueBet;
    return random() < eager ? bet(size) : check;
  }

  // Bluffs and semi-bluffs, and small bets that make better hands think.
  let often = river ? s.riverBluff : leading ? (flop ? s.cBet : s.barrel) : s.cBet * s.stab;
  if (hand.group === 'strongDraw') often = Math.min(0.92, often * 1.35);
  else if (hand.group === 'weakDraw') often *= 1.15;
  else if (made) often *= river ? 0.1 : flop ? 0.55 : 0.3;
  else if (river && equity > 0.3) often *= 0.25;
  if (crowd > 1) often *= 0.45 ** (crowd - 1);
  const commits = size * pot > stake * 0.4;
  if (commits && hand.group !== 'strongDraw') often *= river ? 0.6 : 0.25;
  if (random() >= often) return check;
  const risk = Math.min(size * pot, stake);
  const betting = plan.folds * pot + (1 - plan.folds) * (plan.equity * (pot + 2 * risk) - risk);
  const checking = equity * pot * (river ? 1 : t.inPosition ? 0.85 : 0.7);
  const slack = t.style === 'lag' ? 0.06 : t.style === 'tag' ? 0.02 : 0;
  return betting > checking - slack * pot ? bet(size) : check;
}

// ───────────── Facing a bet ─────────────

function facingBet(t: Table): GameAction {
  const { view, s, style, hand, random, opponents, river, stake, equity } = t;
  const call = view.legal.call!;
  const pot = view.pot;
  const odds = potOdds(view);
  const me = view.players[view.seat];
  const top = Math.max(...view.players.map((p) => p.streetBet));
  const facing = pot - call.amount > 0 ? call.amount / (pot - call.amount) : 1;
  const noMoreBets = call.allIn || opponents.every((o) => o.allIn) || river;
  const weak = hand.group === 'weakPair' || hand.group === 'air';

  // ── Raise? ──
  if (view.legal.raise && stake > call.amount) {
    const step = (random() < s.bigBets ? 1 : 0.75) * (pot + call.amount);
    let to = top + Math.max(step, (top - me.streetBet) * 1.3);
    const allIn = to - me.streetBet >= stake * 0.6;
    if (allIn) to = me.streetBet + stake;
    const risk = to - me.streetBet;
    const plan = tryBet(t, risk - call.amount, pot + call.amount);
    const raises = view.events.filter((e) => e.type === 'action' && e.street === view.street && e.action === 'raise').length;
    const bar = 0.56 + (river ? 0.05 : 0) + (style === 'nit' ? 0.05 : style === 'station' ? 0.08 : 0) + raises * 0.05 - (allIn && !river ? 0.03 : 0);
    const raise = () => (allIn ? shove(view) : raiseTo(view, to));
    const value = (hand.group === 'monster' || hand.group === 'overpair' || hand.group === 'topPair' || equity > 0.85) && plan.equity >= bar;
    if (value) {
      const nuts = equity > 0.95 && river;
      const trap = !river && t.texture.wetness === 'dry' && hand.group === 'monster' ? 0.6 : 1;
      const often = nuts ? (style === 'station' ? 0.75 : 0.97) : s.valueRaise * (hand.group === 'monster' ? 1.25 : 0.7) * trap;
      if (random() < often) return raise();
    } else if (raises === 0 && !river && random() < (hand.group === 'strongDraw' ? s.drawRaise : hand.group === 'air' && opponents.length === 1 && view.street === 'flop' ? s.bluffRaise : 0)) {
      const now = plan.folds * pot + (1 - plan.folds) * (plan.equity * (pot + 2 * risk) - risk);
      if (now > 0) return raise();
    }
  }

  // ── Call or fold ──
  // Not all equity gets to showdown: later bets cost money, more so out of position and with weak hands.
  let real = equity;
  if (!noMoreBets) {
    real *= t.inPosition ? 1 : 0.93;
    // A hand that hopes to win unimproved pays for two more streets on the flop and one on the turn.
    if (weak && style !== 'station') real *= view.street === 'flop' ? (hand.outs >= 4 ? 0.82 : 0.66) : 0.94;
    // Draws win extra when they come in and there are chips behind.
    if (hand.group === 'strongDraw' && stake > pot) real *= 1.12;
    else if (hand.outs >= 4 && stake > pot * 2) real *= 1.06;
  }
  let margin = s.callMargin + (random() - 0.5) * 0.04;
  // On the river somebody has to look up the bluffs: the reads of a range are never exact.
  if (river && style !== 'station' && hand.group !== 'air') margin -= style === 'nit' ? 0.03 : 0.07;
  if (style === 'nit') margin += 0.05 * Math.max(0, facing - 0.5);
  // A station calls with any piece of the board; with nothing at all it lets go more easily.
  if (style === 'station') margin = hand.group === 'air' ? -0.02 : margin - (facing <= 0.8 ? 0.05 : 0) - (river && call.amount <= stake * 0.4 ? 0.12 : 0);
  if (onBubble(view) && call.amount > stake * 0.4) margin += s.bubble;
  // Loose is one thing, but for a big part of the stack everyone thinks twice.
  if (margin < 0 && call.amount > stake * 0.4) margin *= style === 'station' ? 0.75 : 0.25;
  // Small prices never get folded away by caution.
  if (odds < 0.15) margin = Math.min(margin, 0.01);
  // Nobody can beat the best possible hand, also when the board makes it for everyone.
  if (equity > 0.9 || (river && beatsShare(view.hole, view.board) === 1)) return callOrCheck(view);

  // Calling most of the stack before the river leaves nothing to play with: all of it or none of it.
  const left = stake - call.amount;
  if (!noMoreBets && left > 0 && left < (pot + call.amount) * 0.4) {
    const all = stake / (pot + call.amount + 2 * left);
    return equity >= all + margin ? shove(view) : giveUp(view);
  }
  return real >= odds + margin ? callOrCheck(view) : giveUp(view);
}
