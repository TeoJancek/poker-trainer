/** Reads the preflop action the way the charts name it: who opened, who called, what the player to act is facing. */
import { positionIndex, type Position } from '../poker/positions';
import { SPOTS, type Spot, type SpotType } from '../poker/spots';
import { seatPositions } from '../play/table';
import type { PreflopKind } from './styles';
import type { TableView } from './types';

export interface PreflopLine {
  seat: number;
  position: Position;
  /** Only two players were dealt in. */
  headsUp: boolean;
  kind: PreflopKind;
  /** The chart for this spot, or the nearest one. */
  spot: Spot;
  /** This player's own last action before the flop. */
  acted: 'none' | 'call' | 'raise';
  raises: { seat: number; to: number }[];
  /** Everyone who called since the last raise (limpers when nobody raised). */
  callers: number[];
  /** Range multiplier for spots the charts don't have: a caller who gets raised is weaker than the chart's player. */
  discount: number;
  /** How the last raise compares with the chart's size (1 = the same). */
  sizeRatio: number;
}

const isBlind = (p: Position) => p === 'SB' || p === 'BB';

/** How far two spots of one type are apart. */
function distance(spot: Spot, hero: Position, others: readonly Position[]): number {
  let d = Math.abs(positionIndex(spot.hero) - positionIndex(hero)) * 2;
  if (isBlind(spot.hero) !== isBlind(hero)) d += 6;
  d += Math.abs(spot.others.length - others.length);
  spot.others.forEach((p, i) => (d += Math.abs(positionIndex(p) - positionIndex(others[Math.min(i, others.length - 1)]))));
  return d;
}

const nearest = new Map<string, Spot>();

export function findSpot(type: SpotType, hero: Position, others: readonly Position[]): Spot {
  const key = `${type}:${hero}:${others.join('+')}`;
  let best = nearest.get(key);
  if (!best) {
    for (const spot of SPOTS) if (spot.type === type && (!best || distance(spot, hero, others) < distance(best, hero, others))) best = spot;
    nearest.set(key, best!);
  }
  return best!;
}

/** The spot `seat` was in after the first `count` events. */
export function readLine(view: TableView, seat = view.seat, count = view.events.length): PreflopLine {
  const seats = seatPositions(view.players.length, view.button);
  const raises: PreflopLine['raises'] = [];
  let callers: number[] = [];
  let acted: PreflopLine['acted'] = 'none';
  for (let i = 0; i < count; i++) {
    const e = view.events[i];
    if (e.type !== 'action' || e.street !== 'preflop') continue;
    if (e.action === 'raise' || e.action === 'bet') {
      raises.push({ seat: e.seat, to: e.to });
      callers = [];
    } else if (e.action === 'call') callers.push(e.seat);
    if (e.seat === seat && e.action !== 'fold' && e.action !== 'check') acted = e.action === 'call' ? 'call' : 'raise';
  }
  const position = seats[seat];
  const others = (list: readonly number[]) => list.filter((s) => s !== seat).map((s) => seats[s]);
  const base = { seat, position, headsUp: seats.length === 2, acted, raises, callers: callers.filter((s) => s !== seat) };
  const last = raises[raises.length - 1];
  const make = (kind: PreflopKind, spot: Spot, discount = 1): PreflopLine => {
    const standard = spot.line.reduce((max, a) => Math.max(max, a.to), 0);
    return { ...base, kind, spot, discount, sizeRatio: last && standard ? last.to / view.bigBlind / standard : 1 };
  };

  if (!last) {
    const limpers = others(callers);
    if (!limpers.length) return make('open', findSpot('RFI', position === 'BB' ? 'SB' : position, []));
    return position === 'BB' ? make('limped', findSpot('bbVsLimp', 'BB', limpers)) : make('limped', findSpot('vsLimp', position, limpers));
  }
  const raiser = seats[last.seat];
  if (raises.length === 1) {
    const cold = others(callers);
    if (acted === 'none' && cold.length) return make('raised', findSpot('squeeze', position, [raiser, ...cold]));
    // Heads-up the button is the small blind, and the big blind defends as against one.
    const opener = base.headsUp ? 'SB' : raiser;
    if (position === 'BB') return make('raised', findSpot('bbDefense', 'BB', [opener]));
    return make('raised', findSpot('vsOpen', position, [opener]), acted === 'call' ? 0.9 : 1);
  }
  const opened = raises[0].seat === seat;
  if (raises.length === 2) {
    if (opened) return make('threeBet', findSpot('vs3bet', position, [raiser]));
    if (acted === 'call') return make('threeBet', findSpot('vs3bet', position, [raiser]), 0.5);
    return make('threeBet', findSpot('cold4bet', position, [seats[raises[0].seat], raiser]));
  }
  // Four bets and more: only a player who raised before has a wide enough range to use the chart as it is.
  const own = acted === 'raise' && raises.length === 3 ? 1 : 0.5;
  return make('fourBet', findSpot('vs4bet', position, [raiser]), own);
}

/** Players who can still answer when `seat` moves in before the flop, at the time of event `index`: those behind, and limpers. */
export function playersBehind(view: TableView, seat: number, index = view.events.length): number {
  const out = new Set<number>([seat]);
  for (let i = 0; i < index; i++) {
    const e = view.events[i];
    if (e.type === 'action' && e.action !== 'call') out.add(e.seat);
  }
  return Math.max(1, view.players.length - out.size);
}

/** Order of acting after the flop: 0 = first. */
export const actingOrder = (count: number, button: number, seat: number): number => (seat - button - 1 + count) % count;

