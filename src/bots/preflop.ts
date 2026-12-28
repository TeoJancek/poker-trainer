/** Before the flop: the app's charts bent by style, then pot odds when a raise costs a big part of the stack. */
import type { GameAction } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { isInPositionPostflop } from '../poker/positions';
import { DEFAULT_DEPTH, openSizeAt } from '../poker/sizes';
import { allInShare, planFor } from './charts';
import { playOut } from './equity';
import { classIndex, playability, rangeFrom } from './hands';
import { readLine, type PreflopLine } from './line';
import { callOrCheck, effectiveStack, giveUp, opponentsOf, potOdds, raiseTo, shove, winnablePot } from './moves';
import { preflopChances } from './ranges';
import { SHORT_BB, onBubble, shortStackAction, stackDepth } from './shortStack';
import { STYLES } from './styles';
import { seatPositions } from '../play/table';
import type { BotStyle, TableView } from './types';

const ACES = 0;
const KINGS = 14;
const CHEAP_LIMP: Record<BotStyle, number> = { nit: 0.3, tag: 0.6, lag: 0.8, station: 1 };

/** The chart's sizes (spots.ts), applied to the real bets so far. */
function raiseTotal(view: TableView, style: BotStyle, line: PreflopLine, random: RandomFn): number {
  const seats = seatPositions(view.players.length, view.button);
  const bb = view.bigBlind;
  const last = line.raises[line.raises.length - 1];
  const callers = line.callers.length;
  const { sizeNoise } = STYLES[style];
  const noise = 1 + (random() * 2 - 1) * sizeNoise;
  const depth = stackDepth(view);
  if (!last) {
    if (callers) return bb * ((line.position === 'BB' ? 4 : line.position === 'SB' ? 4.5 : 3.5) + callers - 1) * noise;
    if (line.spot.stack !== DEFAULT_DEPTH) return bb * openSizeAt(line.spot.stack, line.position) * noise;
    // Smaller opens with a tournament stack.
    const open = line.position === 'SB' ? 3 : 2.5;
    return bb * (depth < 40 ? open - 0.3 : open) * noise;
  }
  const raiser = seats[last.seat];
  const inPosition = isInPositionPostflop(line.position, raiser) && !(line.headsUp && line.position === 'BB');
  let factor: number;
  if (line.raises.length === 1) factor = inPosition ? 3 : line.position === 'BB' && raiser === 'SB' ? 3 : 4;
  else factor = inPosition ? 2.2 : 2.5;
  if (depth < 40) factor *= 0.85;
  return (last.to * factor + last.to * callers) * noise;
}

export function preflopAction(view: TableView, style: BotStyle, random: RandomFn, samples: number): GameAction {
  const s = STYLES[style];
  const line = readLine(view);
  if (stackDepth(view) <= SHORT_BB) return shortStackAction(view, style, line, random, samples);

  const hand = classIndex(...view.hole);
  const premium = hand === ACES || (hand === KINGS && line.raises.length < 4);
  const plan = planFor(line, style);
  const roll = random();
  let wish: 'raise' | 'call' | 'fold' = premium || roll < plan.raise[hand] ? 'raise' : roll < plan.raise[hand] + plan.call[hand] ? 'call' : 'fold';
  // Now and then a big pair just calls, so a call doesn't rule it out.
  if (premium && line.raises.length > 0 && random() < (style === 'station' ? 0.45 : 0.1)) wish = 'call';

  const last = line.raises[line.raises.length - 1];
  // Half a blind into a limped pot: worth it with anything playable, though the tight ones often don't bother.
  if (!last && wish === 'fold' && line.callers.length && potOdds(view) < 0.2 && playability().rank[hand] < 0.65 && random() < CHEAP_LIMP[style]) wish = 'call';
  if (last) {
    const cost = view.legal.call?.amount ?? 0;
    const stake = effectiveStack(view);
    const involved = opponentsOf(view).filter((p) => line.raises.some((r) => r.seat === p.seat) || line.callers.includes(p.seat));
    const waiting = opponentsOf(view).filter((p) => !p.allIn && !involved.includes(p)).length;
    const equity = () => playOut(view.hole, [], involved.map((p) => ({ range: rangeFrom(preflopChances(view, p.seat), view.hole) })), samples, random).equity;
    const odds = potOdds(view);

    // All-in, or so much that there is no folding later: only equity against the odds counts.
    if (view.players[last.seat].allIn || cost >= stake * 0.3) {
      const margin = s.allInMargin + (onBubble(view) ? s.bubble : 0) + waiting * 0.015 + (random() - 0.5) * 0.02;
      const against = equity();
      const open = opponentsOf(view).some((p) => !p.allIn);
      if (cost >= stake * 0.3 && open && !view.legal.call?.allIn) {
        const need = stake / (winnablePot(view) + 2 * stake - cost);
        return premium || against >= Math.max(odds, need) + margin ? shove(view) : giveUp(view);
      }
      if (!premium && against < odds + margin) return giveUp(view);
      return premium && open ? raiseTo(view, raiseTotal(view, style, line, random)) : callOrCheck(view);
    }
    // A bargain: with a good price almost anything that can improve sees a flop.
    if (wish === 'fold' && odds < 0.2 && equity() * 0.72 > odds + Math.max(0, s.allInMargin)) wish = 'call';
    // Small pairs and suited connectors need stacks behind to win.
    if (wish === 'call' && stake < cost * 8 && plan.raise[hand] < 0.2 && style !== 'station' && equity() < odds + 0.12) wish = 'fold';
  }

  if (wish === 'fold') return giveUp(view);
  if (wish === 'call' || !(view.legal.raise ?? view.legal.bet)) return callOrCheck(view);
  if (random() < allInShare(line, hand)) return shove(view);
  const to = raiseTotal(view, style, line, random);
  const total = effectiveStack(view) + view.players[view.seat].streetBet;
  // After three raises, or when the raise is most of the stack, it might as well be everything.
  if (line.raises.length >= 3 || to >= total * 0.42) return shove(view);
  return raiseTo(view, to);
}
