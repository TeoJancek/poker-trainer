/**
 * What the others can hold, judged by their actions and the style on their seat (postflop.ts asks
 * src/live/ranges.ts first and uses this where it has no answer). The preflop part runs the same
 * plans the bots play by. After the flop each action moves the weights: bets and raises towards strong hands,
 * draws and some bluffs, calls towards the better part of the range, checks away from the best hands.
 */
import type { CardId } from '../engine/types';
import type { RangeArrays } from '../postflop/strength';
import { pairKey, scoreBoard, topShare } from './board';
import { allInShare, planFor } from './charts';
import { ALL_IN_RANK, rangeFrom, topHands } from './hands';
import { playersBehind, readLine } from './line';
import { STYLES, styleOf } from './styles';
import type { BotStyle, TableView } from './types';

/** Nobody is read perfectly: every action keeps at least this much of each hand. */
const FLOOR = 0.015;

/** Raising this many times the usual size is played with a narrow range of strong hands. */
const HUGE = 2.6;

/** Share of hands worth shoving first in with 10bb, by players still behind. */
const FIRST_IN = [1, 0.57, 0.38, 0.27, 0.2, 0.16];

export const firstInWidth = (behind: number, stackBb: number, style: BotStyle): number =>
  Math.min(0.95, FIRST_IN[Math.min(5, behind)] * Math.sqrt(10 / Math.max(1, stackBb)) * STYLES[style].shove);

/** Chance per hand class of what `seat` did before the flop. */
export function preflopChances(view: TableView, seat: number): Float64Array {
  const style = styleOf(view.styles[seat]);
  const chances = new Float64Array(169).fill(1);
  view.events.forEach((e, index) => {
    if (e.type !== 'action' || e.seat !== seat || e.street !== 'preflop' || e.action === 'fold') return;
    const line = readLine(view, seat, index);
    const plan = planFor(line, style);
    const bb = e.to / view.bigBlind;
    const own: ArrayLike<number> = (() => {
      if (e.action === 'call') {
        // A call of a big all-in is about strength, not about playing well after the flop.
        const allIn = line.raises.length > 0 && bb >= 12 && line.sizeRatio > 1.5;
        return allIn ? topHands(ALL_IN_RANK, Math.min(0.3, 1.4 / bb) * STYLES[style].sticky) : plan.call;
      }
      if (e.action === 'check') return plan.raise.map((r) => 1 - r);
      if (e.allIn && !line.raises.length && !line.callers.length && line.spot.stack <= 15 && bb >= 8 && bb <= 20) return plan.raise.map((r, i) => r * allInShare(line, i));
      if (e.allIn && !line.raises.length && bb <= 16) return topHands(ALL_IN_RANK, firstInWidth(playersBehind(view, seat, index), bb, style));
      if (e.allIn && bb <= 25) return topHands(ALL_IN_RANK, Math.min(0.4, 2.2 / bb) * (style === 'nit' || style === 'station' ? 0.6 : 1));
      const usual = Math.max(2.5, line.spot.actions[line.spot.actions.length - 1].sizeBb);
      if (bb > usual * HUGE) return topHands(ALL_IN_RANK, style === 'nit' ? 0.04 : 0.075);
      return plan.raise;
    })();
    for (let i = 0; i < 169; i++) chances[i] *= Math.max(FLOOR, own[i]);
  });
  return chances;
}

const REST: Record<BotStyle, number> = { nit: 0.02, tag: 0.03, lag: 0.05, station: 0.16 };

/** Multiplies the weights by how likely each hand takes this action. */
function narrow(range: RangeArrays, scores: Float32Array, action: string, size: number, river: boolean, silent: boolean, style: BotStyle): void {
  if (!range.n) return;
  const { sticky, bluffy } = STYLES[style];
  const rest = REST[style];
  const apply = (weight: (i: number, score: number) => number) => {
    for (let i = 0; i < range.n; i++) range.weight[i] *= Math.max(FLOOR, weight(i, scores[pairKey(range.a[i], range.b[i])]));
  };
  if (action === 'check') {
    const best = topShare(range, scores, 0.3);
    apply((i) => 1 - (silent ? 0.1 : 0.5) * best[i]);
  } else if (action === 'call') {
    const stays = topShare(range, scores, continueShare(size, style));
    const best = topShare(range, scores, 0.07);
    apply((i) => rest + (1 - rest) * stays[i] * (1 - 0.5 * best[i]));
  } else {
    const raise = action === 'raise';
    const value = topShare(range, scores, raise ? 0.12 / Math.max(1, sticky) : Math.max(0.15, 0.46 - 0.18 * size) * (style === 'nit' ? 0.85 : 1));
    const bluff = Math.min(0.6, (raise ? 0.05 : river ? 0.3 : 0.32) * bluffy);
    apply((i, score) => {
      // Before the river draws are the usual bluffs, on the river the worst hands.
      const fit = river ? (score < 0.35 ? 1 : 0.15) : score > 0.45 && score < 0.88 ? 0.9 : 0.55;
      return value[i] + (1 - value[i]) * bluff * fit;
    });
  }
}

/** How much of a range goes on against a bet of `size` (fraction of the pot). */
export const continueShare = (size: number, style: BotStyle): number => Math.min(0.93, Math.max(0.08, (0.95 / (1 + size)) * STYLES[style].sticky));

export interface Reader {
  /** By seat; only opponents who are still in. */
  ranges: Map<number, RangeArrays>;
  /** Scores of every hand on the current board. */
  scores: Float32Array;
}

/** Ranges of everybody still in, after all actions so far. */
export function readOpponents(view: TableView): Reader {
  const live = view.players.filter((p) => !p.folded && p.seat !== view.seat).map((p) => p.seat);
  const dead: CardId[] = [...view.hole, ...view.board];
  const ranges = new Map(live.map((seat) => [seat, rangeFrom(preflopChances(view, seat), dead)]));
  let scores: Float32Array = new Float32Array(0);
  let board: CardId[] = [];
  let pot = 0;
  let bets = new Map<number, number>();
  let leader = -1;
  for (const e of view.events) {
    if (e.type === 'street') {
      board = [...board, ...e.cards];
      scores = scoreBoard(board);
      bets = new Map();
    } else if (e.type === 'post') pot += e.amount;
    else if (e.type === 'action') {
      const range = ranges.get(e.seat);
      const facing = Math.max(0, ...bets.values());
      const cost = e.action === 'bet' || e.action === 'raise' ? e.to - facing : e.added;
      const before = Math.max(1, e.action === 'raise' ? pot + facing : pot - (e.action === 'call' ? e.added : 0));
      // Checking to the player who had the lead says little.
      if (range && e.street !== 'preflop') narrow(range, scores, e.action, Math.min(2, cost / before), board.length === 5, leader !== -1 && leader !== e.seat && facing === 0, styleOf(view.styles[e.seat]));
      if (e.action === 'bet' || e.action === 'raise') leader = e.seat;
      pot += e.added;
      bets.set(e.seat, e.to);
    }
  }
  return { ranges, scores };
}
