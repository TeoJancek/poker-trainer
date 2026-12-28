/** Reads the preflop action of a hand: who limped, raised and called, and which of the app's charts fits a decision. */
import type { TableView } from '../bots/types';
import { seatPositions } from '../play/table';
import { DEFAULT_DEPTH, nearestDepth, type Depth } from '../poker/sizes';
import { spotsAt, type Spot, type SpotType } from '../poker/spots';
import { POSITIONS, positionIndex, type Position } from '../poker/positions';

export interface Raise {
  seat: number;
  /** Street total in chips. */
  to: number;
  allIn: boolean;
  /** Players who still had to answer it, the blinds included. */
  behind: number;
}

/** What happened before a preflop decision. */
export interface PreflopSpot {
  seat: number;
  position: Position;
  /** In order. The seats that put in just the big blind before anyone raised (a checking big blind isn't one). */
  limpers: number[];
  raises: Raise[];
  /** Who called the last raise. */
  callers: number[];
  /** Everyone who called an earlier raise and got raised again. */
  earlierCallers: number[];
  /** Players still in who can act after this one (a raise counts everybody else who isn't all-in). */
  behind: number;
  /** Two players were dealt in: the button opens far more hands than any chart. */
  headsUp: boolean;
  /** Chips this player had put in before acting. */
  own: number;
  /** Highest street total to match, at least the big blind. */
  price: number;
  /** In the middle before acting. */
  pot: number;
  /** The most this player can win or lose against the others still in, in big blinds, from the start of the hand. */
  effective: number;
}

export interface PreflopStep extends PreflopSpot {
  action: 'fold' | 'check' | 'call' | 'bet' | 'raise';
  to: number;
  allIn: boolean;
}

/** The chart name of each seat. Heads-up the button posts the small blind and plays its charts. */
export function chartPositions(view: TableView): Position[] {
  const positions = seatPositions(view.players.length, view.button);
  return view.players.length === 2 ? positions.map((p) => (p === 'BTN' ? 'SB' : p)) : positions;
}

export const startStacks = (view: TableView): number[] => view.players.map((p) => p.stack + p.totalBet);

export interface PreflopLine {
  steps: PreflopStep[];
  /** The spot of the player to act, when the hand is still before the flop. */
  now?: PreflopSpot;
}

export function preflopLine(view: TableView): PreflopLine {
  const n = view.players.length;
  const positions = chartPositions(view);
  const start = startStacks(view);
  const bets = new Array<number>(n).fill(0);
  const folded = new Array<boolean>(n).fill(false);
  /** Voluntarily acted since the last raise. */
  let acted = new Set<number>();
  let limpers: number[] = [];
  let raises: Raise[] = [];
  let callers: number[] = [];
  let earlierCallers: number[] = [];
  let pot = 0;
  const spot = (seat: number): PreflopSpot => {
    const others = start.filter((_, i) => i !== seat && !folded[i]);
    return {
      seat,
      position: positions[seat],
      limpers,
      raises,
      callers,
      earlierCallers,
      behind: bets.filter((b, i) => i !== seat && !folded[i] && b < start[i] && !acted.has(i)).length,
      headsUp: n === 2,
      own: bets[seat],
      price: Math.max(view.bigBlind, ...bets),
      pot,
      effective: Math.min(start[seat], Math.max(...others)) / view.bigBlind,
    };
  };
  const steps: PreflopStep[] = [];
  for (const e of view.events) {
    if (e.type === 'post') {
      if (e.kind !== 'ante') bets[e.seat] = e.amount;
      pot += e.amount;
    }
    if (e.type !== 'action' || e.street !== 'preflop') continue;
    const before = spot(e.seat);
    steps.push({ ...before, action: e.action, to: e.to, allIn: e.allIn });
    bets[e.seat] = e.to;
    pot += e.added;
    if (e.action === 'fold') folded[e.seat] = true;
    else if (e.action === 'raise' || e.action === 'bet') {
      const behind = bets.filter((b, i) => i !== e.seat && !folded[i] && b < start[i]).length;
      earlierCallers = [...earlierCallers, ...callers].filter((s) => s !== e.seat);
      raises = [...raises, { seat: e.seat, to: e.to, allIn: e.allIn, behind }];
      callers = [];
      acted = new Set();
    } else if (e.action === 'call') {
      if (raises.length) callers = [...callers, e.seat];
      else limpers = [...limpers, e.seat];
    }
    acted.add(e.seat);
  }
  return { steps, ...(view.street === 'preflop' ? { now: spot(view.seat) } : {}) };
}

export interface ChartMatch {
  spot: Spot;
  /** The positions are exactly those of the chart (sizes and stacks are not looked at). */
  exact: boolean;
}

const isBlind = (p: Position) => p === 'SB' || p === 'BB';
const distance = (a: Position, b: Position) => Math.abs(positionIndex(a) - positionIndex(b)) + (isBlind(a) === isBlind(b) ? 0 : 2);

/** The depth whose charts fit a decision. Cash games always use the 100bb charts, a Sit & Go the nearest depth. */
export const chartDepth = (view: TableView, spot: PreflopSpot): Depth => (view.game === 'sng' ? nearestDepth(spot.effective) : DEFAULT_DEPTH);

/** The chart of a type with the closest positions. Limpers, squeezes and 4-bets only have charts for 100bb. */
function nearest(type: SpotType, hero: Position, others: Position[], depth: Depth): ChartMatch {
  const own = spotsAt(depth).filter((s) => s.type === type);
  let best: Spot | undefined;
  let bestCost = Infinity;
  for (const s of own.length ? own : spotsAt(DEFAULT_DEPTH)) {
    if (s.type !== type) continue;
    const cost = 3 * distance(s.hero, hero) + 4 * Math.abs(s.others.length - others.length) + s.others.reduce((sum, p, i) => sum + distance(p, others[Math.min(i, others.length - 1)]), 0);
    if (cost < bestCost) [best, bestCost] = [s, cost];
  }
  return { spot: best!, exact: bestCost === 0 };
}

const clockwise = (seats: number[], positions: Position[]) => seats.map((s) => positions[s]).sort((a, b) => POSITIONS.indexOf(a) - POSITIONS.indexOf(b));

/** The chart that covers a decision, or null for lines no chart comes close to (limping and getting raised, a 5-bet, ...). */
export function chartFor(spot: PreflopSpot, positions: Position[], depth: Depth = DEFAULT_DEPTH): ChartMatch | null {
  const { seat, position, limpers, raises, callers, earlierCallers } = spot;
  const at = (s: number) => positions[s];
  const loose = (match: ChartMatch): ChartMatch => ({ ...match, exact: false });
  if (limpers.includes(seat) || callers.includes(seat) || earlierCallers.includes(seat)) return null;
  if (!raises.length) {
    if (!limpers.length) return position === 'BB' ? null : nearest('RFI', position, [], depth);
    return nearest(position === 'BB' ? 'bbVsLimp' : 'vsLimp', position, clockwise(limpers, positions), depth);
  }
  // A raise over limpers plays a lot like an open, but no chart is made for it.
  const adjust = limpers.length || earlierCallers.length ? loose : (m: ChartMatch) => m;
  const opener = raises[0].seat;
  if (raises.length === 1) {
    if (positionIndex(at(opener)) > positionIndex(position)) return null;
    if (callers.length) return adjust(nearest('squeeze', position, [at(opener), ...clockwise(callers, positions)], depth));
    return adjust(nearest(position === 'BB' ? 'bbDefense' : 'vsOpen', position, [at(opener)], depth));
  }
  if (raises.length === 2) {
    if (callers.length) return null;
    const threeBettor = raises[1].seat;
    if (opener === seat) return adjust(nearest('vs3bet', position, [at(threeBettor)], depth));
    return adjust(nearest('cold4bet', position, [at(opener), at(threeBettor)], depth));
  }
  if (raises.length === 3 && !callers.length && raises[1].seat === seat && raises[2].seat === opener) return adjust(nearest('vs4bet', position, [at(opener)], depth));
  return null;
}
