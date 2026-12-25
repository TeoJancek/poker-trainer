/**
 * Push or fold with about 15 big blinds or less. Simple rules of our own: the fewer players behind and the
 * shorter the stack, the wider the shove; all-ins are called by equity against a plausible shoving range.
 */
import type { GameAction } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { playOut } from './equity';
import { ALL_IN_RANK, classIndex, rangeFrom } from './hands';
import { playersBehind, type PreflopLine } from './line';
import { callOrCheck, effectiveStack, giveUp, opponentsOf, potOdds, raiseTo, shove } from './moves';
import { firstInWidth, preflopChances } from './ranges';
import { STYLES } from './styles';
import type { BotStyle, TableView } from './types';

export const SHORT_BB = 15;

/** Three players left, two get paid: busting now hurts more than doubling helps. */
export const onBubble = (view: TableView): boolean => view.game === 'sng' && view.players.length === 3;

/** Stack to play with, in big blinds, the chips already bet on this street included. */
export const stackDepth = (view: TableView): number => (effectiveStack(view) + view.players[view.seat].streetBet) / view.bigBlind;

export function shortStackAction(view: TableView, style: BotStyle, line: PreflopLine, random: RandomFn, samples: number): GameAction {
  const s = STYLES[style];
  const rank = ALL_IN_RANK[classIndex(...view.hole)];
  const aces = rank < 0.003;
  const depth = stackDepth(view);
  const behind = playersBehind(view, view.seat);
  const caution = onBubble(view) ? s.bubble : 0;
  const width = firstInWidth(behind, depth, style) * (1 - 2.5 * caution);
  // Hands near the edge go either way.
  const edge = rank + (random() - 0.5) * 0.05;
  const last = line.raises[line.raises.length - 1];

  if (!last) {
    const limpers = line.callers.length;
    if (edge < width) {
      // With room to fold later, a small raise now and then, mostly with the very best hands.
      const small = depth > 11 && !limpers && random() < (rank < 0.03 ? 0.6 : 0.3);
      return small ? raiseTo(view, view.bigBlind * (2 + (random() < 0.4 ? 0.2 : 0))) : shove(view);
    }
    if (view.legal.canCheck) return { type: 'check' };
    const cheap = potOdds(view) < 0.28 && rank < 0.6;
    const limps = depth > 5 && (style === 'station' ? rank < 0.5 : cheap && random() < (style === 'nit' ? 0.3 : 0.6));
    return limps ? callOrCheck(view) : { type: 'fold' };
  }

  const cost = view.legal.call?.amount ?? 0;
  const eager = opponentsOf(view).filter((p) => line.raises.some((r) => r.seat === p.seat) || line.callers.includes(p.seat));
  const { equity } = playOut(view.hole, [], eager.map((p) => ({ range: rangeFrom(preflopChances(view, p.seat), view.hole) })), samples, random);
  const odds = potOdds(view);
  const active = opponentsOf(view).filter((p) => !p.allIn && !eager.includes(p)).length;
  const margin = s.allInMargin + caution + active * 0.015 + (random() - 0.5) * 0.02;
  const raiser = view.players[last.seat];
  const stake = effectiveStack(view);
  // Going all-in means winning what's there plus one more stack.
  const need = stake / (view.pot + 2 * stake - cost);
  if (raiser.allIn || view.legal.call?.allIn) {
    if (!aces && equity < odds + margin) return giveUp(view);
    // Pushing the players behind out is for good hands; the rest just take the price.
    return active > 0 && equity > 0.5 ? shove(view) : callOrCheck(view);
  }
  // Over a small raise there is still something to fold, so good hands need less than the full price.
  const reraise = equity > need - 0.03 + margin && edge < 0.17 * (style === 'lag' ? 1.5 : style === 'tag' ? 1.1 : 0.7) * Math.sqrt(10 / depth);
  if (aces || reraise) return shove(view);
  // A call that takes a fifth of the stack has no way back: in or out.
  if (cost >= stake * 0.2) return equity >= need + margin ? shove(view) : giveUp(view);
  return equity * 0.85 > odds + margin ? callOrCheck(view) : giveUp(view);
}
