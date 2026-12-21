/**
 * Spot (scenario) definitions: who opened, who 3-bet, what actions/sizes hero has.
 * The list of spots is generated from the positions so that it always matches the range data.
 */
import { POSITIONS, positionIndex, isInPositionPostflop, type Position } from './positions';

export const STACK_BB = 100;

export const SPOT_TYPES = ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'] as const;
export type SpotType = (typeof SPOT_TYPES)[number];

export const SPOT_TYPE_LABELS: Record<SpotType, string> = {
  RFI: 'RFI',
  vsOpen: 'vs Open',
  bbDefense: 'BB Defense',
  vs3bet: 'vs 3-bet',
};

export const SPOT_TYPE_DESCRIPTIONS: Record<SpotType, string> = {
  RFI: 'Folded to you — open or fold',
  vsOpen: 'Someone opened — fold, call or 3-bet',
  bbDefense: 'Defend your big blind vs an open',
  vs3bet: 'You opened and got 3-bet — fold, call or 4-bet',
};

/**
 * Generic action kinds. "raise" is the aggressive option of the spot
 * (open, 3-bet or 4-bet depending on the spot). "allin" is supported by the model
 * and UI for future spots (e.g. facing a 4-bet).
 */
export const ACTION_KINDS = ['fold', 'call', 'raise', 'allin'] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface SpotAction {
  kind: ActionKind;
  /** Button label, e.g. "3-bet" */
  label: string;
  /** Total bet size in big blinds after taking the action (0 for fold). */
  sizeBb: number;
}

export interface Spot {
  id: string;
  type: SpotType;
  hero: Position;
  /** Opener (vsOpen / bbDefense) or 3-bettor (vs3bet). */
  villain?: Position;
  title: string;
  actions: SpotAction[];
}

/** One seat's state in the action leading up to hero's decision. */
export interface SeatState {
  position: Position;
  /** Chips in front of the player (bb). */
  bet: number;
  folded: boolean;
  /** Short label of the last action shown on the table, e.g. "Raise 2.5". */
  lastAction?: string;
}

// ---- Bet sizes (bb) ----
export const OPEN_SIZE = 2.5;
export const SB_OPEN_SIZE = 3;

export function openSize(opener: Position): number {
  return opener === 'SB' ? SB_OPEN_SIZE : OPEN_SIZE;
}

/** 3-bet sizing: 3x in position, ~4x out of position (blinds). BB vs SB = 3x. */
export function threeBetSize(opener: Position, threeBettor: Position): number {
  const open = openSize(opener);
  if (threeBettor === 'BB' && opener === 'SB') return 9;
  if (threeBettor === 'SB' || threeBettor === 'BB') return 10;
  return open * 3;
}

/** 4-bet sizing: ~2.2x when in position, ~2.5x when out of position. */
export function fourBetSize(opener: Position, threeBettor: Position): number {
  const three = threeBetSize(opener, threeBettor);
  const ip = isInPositionPostflop(opener, threeBettor);
  return Math.round((ip ? 2.2 : 2.5) * three);
}

export function formatBb(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

// ---- Spot ids ----
export function spotId(type: SpotType, hero: Position, villain?: Position): string {
  return villain ? `${type}:${hero}:${villain}` : `${type}:${hero}`;
}

function makeSpot(type: SpotType, hero: Position, villain?: Position): Spot {
  const id = spotId(type, hero, villain);
  switch (type) {
    case 'RFI': {
      const size = openSize(hero);
      return {
        id,
        type,
        hero,
        title: `${hero} open`,
        actions: [
          { kind: 'fold', label: 'Fold', sizeBb: 0 },
          { kind: 'raise', label: 'Raise', sizeBb: size },
        ],
      };
    }
    case 'vsOpen':
    case 'bbDefense': {
      if (!villain) throw new Error(`${type} needs an opener`);
      const open = openSize(villain);
      return {
        id,
        type,
        hero,
        villain,
        title: `${hero} vs ${villain} open`,
        actions: [
          { kind: 'fold', label: 'Fold', sizeBb: 0 },
          { kind: 'call', label: 'Call', sizeBb: open },
          { kind: 'raise', label: '3-bet', sizeBb: threeBetSize(villain, hero) },
        ],
      };
    }
    case 'vs3bet': {
      if (!villain) throw new Error('vs3bet needs a 3-bettor');
      return {
        id,
        type,
        hero,
        villain,
        title: `${hero} open vs ${villain} 3-bet`,
        actions: [
          { kind: 'fold', label: 'Fold', sizeBb: 0 },
          { kind: 'call', label: 'Call', sizeBb: threeBetSize(hero, villain) },
          { kind: 'raise', label: '4-bet', sizeBb: fourBetSize(hero, villain) },
        ],
      };
    }
  }
}

function buildSpots(): Spot[] {
  const spots: Spot[] = [];
  const openers: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
  for (const hero of openers) spots.push(makeSpot('RFI', hero));
  for (const hero of ['HJ', 'CO', 'BTN', 'SB'] as const) {
    for (const opener of openers) {
      if (positionIndex(opener) < positionIndex(hero)) spots.push(makeSpot('vsOpen', hero, opener));
    }
  }
  for (const opener of openers) spots.push(makeSpot('bbDefense', 'BB', opener));
  for (const opener of openers) {
    for (const threeBettor of POSITIONS) {
      if (positionIndex(threeBettor) > positionIndex(opener)) spots.push(makeSpot('vs3bet', opener, threeBettor));
    }
  }
  return spots;
}

/** Every trainable spot (5 RFI + 10 vs open + 5 BB defense + 15 vs 3-bet = 35). */
export const SPOTS: readonly Spot[] = buildSpots();

const SPOTS_BY_ID = new Map(SPOTS.map((s) => [s.id, s]));

export function getSpot(id: string): Spot | undefined {
  return SPOTS_BY_ID.get(id);
}

/** The aggressive action's name for a spot type, for text (e.g. "3-bet"). */
export function raiseName(type: SpotType): string {
  switch (type) {
    case 'RFI':
      return 'open';
    case 'vsOpen':
    case 'bbDefense':
      return '3-bet';
    case 'vs3bet':
      return '4-bet';
  }
}

/** Table state when hero must act: blinds, opens, 3-bets and folds before hero. */
export function seatStates(spot: Spot): SeatState[] {
  const seats: SeatState[] = POSITIONS.map((position) => ({
    position,
    bet: position === 'SB' ? 0.5 : position === 'BB' ? 1 : 0,
    folded: false,
  }));
  const seat = (p: Position): SeatState => seats[positionIndex(p)];
  const foldAll = (positions: Position[]) => {
    for (const p of positions) {
      const s = seat(p);
      s.folded = true;
      s.lastAction = 'Fold';
    }
  };
  const heroIdx = positionIndex(spot.hero);

  if (spot.type === 'RFI') {
    foldAll(POSITIONS.slice(0, heroIdx));
  } else if (spot.type === 'vsOpen' || spot.type === 'bbDefense') {
    const opener = spot.villain!;
    const openIdx = positionIndex(opener);
    foldAll(POSITIONS.slice(0, openIdx));
    seat(opener).bet = openSize(opener);
    seat(opener).lastAction = `Raise ${formatBb(openSize(opener))}`;
    foldAll(POSITIONS.slice(openIdx + 1, heroIdx));
  } else {
    const threeBettor = spot.villain!;
    const tbIdx = positionIndex(threeBettor);
    foldAll(POSITIONS.slice(0, heroIdx));
    seat(spot.hero).bet = openSize(spot.hero);
    seat(spot.hero).lastAction = `Raise ${formatBb(openSize(spot.hero))}`;
    foldAll(POSITIONS.slice(heroIdx + 1, tbIdx));
    seat(threeBettor).bet = threeBetSize(spot.hero, threeBettor);
    seat(threeBettor).lastAction = `3-bet ${formatBb(seat(threeBettor).bet)}`;
    foldAll(POSITIONS.slice(tbIdx + 1));
  }
  return seats;
}

/** One-line description of the action before hero, e.g. "UTG raises 2.5bb, folds to you". */
export function describeAction(spot: Spot): string {
  switch (spot.type) {
    case 'RFI':
      return spot.hero === 'UTG' ? 'You are first to act.' : 'Folded to you.';
    case 'vsOpen':
    case 'bbDefense': {
      const v = spot.villain!;
      return `${v} raises to ${formatBb(openSize(v))}bb${positionIndex(spot.hero) - positionIndex(v) > 1 ? ', folds to you' : ''}.`;
    }
    case 'vs3bet': {
      const v = spot.villain!;
      return `You opened ${formatBb(openSize(spot.hero))}bb, ${v} 3-bets to ${formatBb(threeBetSize(spot.hero, v))}bb.`;
    }
  }
}

export function potBeforeHero(spot: Spot): number {
  return seatStates(spot).reduce((sum, s) => sum + s.bet, 0);
}
