/**
 * Spot (scenario) definitions: the action before hero, the bet sizes and hero's options.
 * Every spot carries an "action line" (limps, opens, calls, 3-bets, 4-bets) from which the
 * table state and the description under the title are generated.
 */
import { POSITIONS, positionIndex, isInPositionPostflop, type Position } from './positions';

export const STACK_BB = 100;

export const SPOT_TYPES = [
  'RFI',
  'vsOpen',
  'bbDefense',
  'vs3bet',
  'vsLimp',
  'bbVsLimp',
  'squeeze',
  'vs4bet',
  'cold4bet',
] as const;
export type SpotType = (typeof SPOT_TYPES)[number];

/** The four v1 spot types. */
export const CORE_SPOT_TYPES: SpotType[] = ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'];
/** Spot types added in v2 (limpers, squeezes, 4-bets). */
export const ADVANCED_SPOT_TYPES: SpotType[] = ['vsLimp', 'bbVsLimp', 'squeeze', 'vs4bet', 'cold4bet'];

export const SPOT_TYPE_LABELS: Record<SpotType, string> = {
  RFI: 'RFI',
  vsOpen: 'vs Open',
  bbDefense: 'BB Defense',
  vs3bet: 'vs 3-bet',
  vsLimp: 'vs Limpers',
  bbVsLimp: 'BB vs Limpers',
  squeeze: 'Squeeze',
  vs4bet: 'vs 4-bet',
  cold4bet: 'Cold 4-bet',
};

export const SPOT_TYPE_DESCRIPTIONS: Record<SpotType, string> = {
  RFI: 'Folded to you — open or fold',
  vsOpen: 'Someone opened — fold, call or 3-bet',
  bbDefense: 'Defend your big blind vs an open',
  vs3bet: 'You opened and got 3-bet — fold, call or 4-bet',
  vsLimp: 'Players limped — fold, overlimp or iso-raise',
  bbVsLimp: 'Only limpers in your BB — check or raise',
  squeeze: 'An open and a call — fold, call or squeeze',
  vs4bet: 'You 3-bet and got 4-bet — fold, call or jam',
  cold4bet: 'An open and a 3-bet — fold or cold 4-bet',
};

/**
 * Generic action kinds. "raise" is the aggressive option of the spot (open, iso-raise,
 * 3-bet, squeeze, 4-bet, cold 4-bet). "check" only exists in the big blind vs limpers.
 */
export const ACTION_KINDS = ['fold', 'check', 'call', 'raise', 'allin'] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface SpotAction {
  kind: ActionKind;
  /** Button label, e.g. "3-bet" */
  label: string;
  /** Total bet size in big blinds after taking the action (0 for fold). */
  sizeBb: number;
}

export type LineVerb = 'limp' | 'open' | 'call' | '3bet' | '4bet';

/** One action that happened before hero's decision. */
export interface LineAction {
  position: Position;
  verb: LineVerb;
  /** Total amount the player has put in after this action (bb). */
  to: number;
}

export interface Spot {
  id: string;
  type: SpotType;
  hero: Position;
  /** Main opponent: opener, 3-bettor, 4-bettor or first limper. */
  villain?: Position;
  /** Positions named in the id after hero (opener, caller, limpers, …). */
  others: Position[];
  title: string;
  /** Short scenario text without hero, e.g. "vs UTG + HJ limp". */
  scenario: string;
  actions: SpotAction[];
  /** Everything that happened before hero acts, in order. */
  line: LineAction[];
  /** True when hero already acted earlier in the hand (vs 3-bet, vs 4-bet). */
  heroActed: boolean;
}

/** One seat's state in the action leading up to hero's decision. */
export interface SeatState {
  position: Position;
  /** Chips in front of the player (bb). */
  bet: number;
  folded: boolean;
  /** Short label of the last action shown on the table, e.g. "Raise 2.5". */
  lastAction?: string;
  lastVerb?: LineVerb;
}

// ───────────────────────────── Bet sizes (bb) ─────────────────────────────
export const OPEN_SIZE = 2.5;
export const SB_OPEN_SIZE = 3;
export const ALL_IN = STACK_BB;

export function openSize(opener: Position): number {
  return opener === 'SB' ? SB_OPEN_SIZE : OPEN_SIZE;
}

/** 3-bet sizing: 3x in position, 10bb from the blinds. BB vs SB = 3x (9bb). */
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

/** Iso-raise vs limpers: 3.5bb + 1bb per extra limper, +1bb out of position (SB). */
export function isoRaiseSize(hero: Position, limpers: number): number {
  return 3.5 + (limpers - 1) + (hero === 'SB' ? 1 : 0);
}

/** Big blind raise vs limpers: 4bb + 1bb per extra limper. */
export function bbRaiseVsLimpSize(limpers: number): number {
  return 4 + (limpers - 1);
}

/** Squeeze: the normal 3-bet size + one open size per caller. */
export function squeezeSize(opener: Position, hero: Position, callers: number): number {
  return threeBetSize(opener, hero) + openSize(opener) * callers;
}

/** Cold 4-bet: ~2.5x the 3-bet in position, ~2.8x out of position. */
export function cold4BetSize(opener: Position, threeBettor: Position, hero: Position): number {
  const three = threeBetSize(opener, threeBettor);
  return Math.round(three * (isInPositionPostflop(hero, threeBettor) ? 2.5 : 2.8));
}

export function formatBb(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

// ───────────────────────────── Spot ids ─────────────────────────────
/** e.g. spotId('RFI','CO') → "RFI:CO", spotId('squeeze','BTN','HJ','CO') → "squeeze:BTN:HJ+CO". */
export function spotId(type: SpotType, hero: Position, ...others: Position[]): string {
  return others.length ? `${type}:${hero}:${others.join('+')}` : `${type}:${hero}`;
}

const VERB_LABEL: Record<LineVerb, string> = { limp: 'Limp', open: 'Raise', call: 'Call', '3bet': '3-bet', '4bet': '4-bet' };

function fold(): SpotAction {
  return { kind: 'fold', label: 'Fold', sizeBb: 0 };
}

function makeSpot(type: SpotType, hero: Position, others: Position[] = []): Spot {
  const id = spotId(type, hero, ...others);
  const base = { id, type, hero, others };
  switch (type) {
    case 'RFI':
      return {
        ...base,
        title: `${hero} open`,
        scenario: 'folded to you',
        actions: [fold(), { kind: 'raise', label: 'Raise', sizeBb: openSize(hero) }],
        line: [],
        heroActed: false,
      };
    case 'vsOpen':
    case 'bbDefense': {
      const [opener] = others;
      const open = openSize(opener);
      return {
        ...base,
        villain: opener,
        title: `${hero} vs ${opener} open`,
        scenario: `vs ${opener} open`,
        actions: [
          fold(),
          { kind: 'call', label: 'Call', sizeBb: open },
          { kind: 'raise', label: '3-bet', sizeBb: threeBetSize(opener, hero) },
        ],
        line: [{ position: opener, verb: 'open', to: open }],
        heroActed: false,
      };
    }
    case 'vs3bet': {
      const [threeBettor] = others;
      const three = threeBetSize(hero, threeBettor);
      return {
        ...base,
        villain: threeBettor,
        title: `${hero} open vs ${threeBettor} 3-bet`,
        scenario: `vs ${threeBettor} 3-bet`,
        actions: [
          fold(),
          { kind: 'call', label: 'Call', sizeBb: three },
          { kind: 'raise', label: '4-bet', sizeBb: fourBetSize(hero, threeBettor) },
        ],
        line: [
          { position: hero, verb: 'open', to: openSize(hero) },
          { position: threeBettor, verb: '3bet', to: three },
        ],
        heroActed: true,
      };
    }
    case 'vsLimp': {
      const names = others.join(' + ');
      return {
        ...base,
        villain: others[0],
        title: `${hero} vs ${names} limp${others.length > 1 ? 's' : ''}`,
        scenario: `vs ${names} limp${others.length > 1 ? 's' : ''}`,
        actions: [
          fold(),
          { kind: 'call', label: 'Overlimp', sizeBb: 1 },
          { kind: 'raise', label: 'Iso-raise', sizeBb: isoRaiseSize(hero, others.length) },
        ],
        line: others.map((p) => ({ position: p, verb: 'limp', to: 1 })),
        heroActed: false,
      };
    }
    case 'bbVsLimp': {
      const names = others.join(' + ');
      return {
        ...base,
        villain: others[0],
        title: `BB vs ${names} limp${others.length > 1 ? 's' : ''}`,
        scenario: `vs ${names} limp${others.length > 1 ? 's' : ''}`,
        actions: [
          { kind: 'check', label: 'Check', sizeBb: 1 },
          { kind: 'raise', label: 'Raise', sizeBb: bbRaiseVsLimpSize(others.length) },
        ],
        line: others.map((p) => ({ position: p, verb: 'limp', to: 1 })),
        heroActed: false,
      };
    }
    case 'squeeze': {
      const [opener, ...callers] = others;
      const open = openSize(opener);
      return {
        ...base,
        villain: opener,
        title: `${hero} vs ${opener} open + ${callers.join(' + ')} call`,
        scenario: `vs ${opener} open + ${callers.join(' + ')} call`,
        actions: [
          fold(),
          { kind: 'call', label: 'Call', sizeBb: open },
          { kind: 'raise', label: 'Squeeze', sizeBb: squeezeSize(opener, hero, callers.length) },
        ],
        line: [
          { position: opener, verb: 'open', to: open },
          ...callers.map((p): LineAction => ({ position: p, verb: 'call', to: open })),
        ],
        heroActed: false,
      };
    }
    case 'vs4bet': {
      const [opener] = others;
      const four = fourBetSize(opener, hero);
      return {
        ...base,
        villain: opener,
        title: `${hero} 3-bet vs ${opener} 4-bet`,
        scenario: `vs ${opener} 4-bet`,
        actions: [
          fold(),
          { kind: 'call', label: 'Call', sizeBb: four },
          { kind: 'allin', label: 'All-in', sizeBb: ALL_IN },
        ],
        line: [
          { position: opener, verb: 'open', to: openSize(opener) },
          { position: hero, verb: '3bet', to: threeBetSize(opener, hero) },
          { position: opener, verb: '4bet', to: four },
        ],
        heroActed: true,
      };
    }
    case 'cold4bet': {
      const [opener, threeBettor] = others;
      return {
        ...base,
        villain: threeBettor,
        title: `${hero} vs ${opener} open + ${threeBettor} 3-bet`,
        scenario: `vs ${opener} open + ${threeBettor} 3-bet`,
        actions: [fold(), { kind: 'raise', label: 'Cold 4-bet', sizeBb: cold4BetSize(opener, threeBettor, hero) }],
        line: [
          { position: opener, verb: 'open', to: openSize(opener) },
          { position: threeBettor, verb: '3bet', to: threeBetSize(opener, threeBettor) },
        ],
        heroActed: false,
      };
    }
  }
}

// The scenarios for the v2 spot types. Add a row here (and a range in rangeData.ts) to add a spot.
const LIMP_SPOTS: [Position, Position[]][] = [
  ['HJ', ['UTG']],
  ['CO', ['UTG']],
  ['BTN', ['UTG']],
  ['BTN', ['CO']],
  ['SB', ['UTG']],
  ['SB', ['BTN']],
  ['CO', ['UTG', 'HJ']],
  ['BTN', ['UTG', 'HJ']],
  ['BTN', ['HJ', 'CO']],
  ['SB', ['UTG', 'BTN']],
];
const BB_LIMP_SPOTS: Position[][] = [['UTG'], ['CO'], ['BTN'], ['SB'], ['UTG', 'BTN'], ['CO', 'SB']];
/** [hero, [opener, caller]] */
const SQUEEZE_SPOTS: [Position, Position[]][] = [
  ['CO', ['UTG', 'HJ']],
  ['BTN', ['UTG', 'CO']],
  ['BTN', ['HJ', 'CO']],
  ['SB', ['HJ', 'BTN']],
  ['SB', ['CO', 'BTN']],
  ['BB', ['CO', 'BTN']],
  ['BB', ['BTN', 'SB']],
];
/** [hero (3-bettor), opener (4-bettor)] */
const VS4BET_SPOTS: [Position, Position][] = [
  ['CO', 'HJ'],
  ['BTN', 'HJ'],
  ['BTN', 'CO'],
  ['SB', 'CO'],
  ['SB', 'BTN'],
  ['BB', 'BTN'],
  ['BB', 'SB'],
];
/** [hero, [opener, 3-bettor]] */
const COLD4BET_SPOTS: [Position, Position[]][] = [
  ['CO', ['UTG', 'HJ']],
  ['BTN', ['UTG', 'CO']],
  ['BTN', ['HJ', 'CO']],
  ['SB', ['CO', 'BTN']],
  ['BB', ['CO', 'BTN']],
  ['BB', ['BTN', 'SB']],
];

function buildSpots(): Spot[] {
  const spots: Spot[] = [];
  const openers: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
  for (const hero of openers) spots.push(makeSpot('RFI', hero));
  for (const hero of ['HJ', 'CO', 'BTN', 'SB'] as const) {
    for (const opener of openers) {
      if (positionIndex(opener) < positionIndex(hero)) spots.push(makeSpot('vsOpen', hero, [opener]));
    }
  }
  for (const opener of openers) spots.push(makeSpot('bbDefense', 'BB', [opener]));
  for (const opener of openers) {
    for (const threeBettor of POSITIONS) {
      if (positionIndex(threeBettor) > positionIndex(opener)) spots.push(makeSpot('vs3bet', opener, [threeBettor]));
    }
  }
  for (const [hero, limpers] of LIMP_SPOTS) spots.push(makeSpot('vsLimp', hero, limpers));
  for (const limpers of BB_LIMP_SPOTS) spots.push(makeSpot('bbVsLimp', 'BB', limpers));
  for (const [hero, others] of SQUEEZE_SPOTS) spots.push(makeSpot('squeeze', hero, others));
  for (const [hero, opener] of VS4BET_SPOTS) spots.push(makeSpot('vs4bet', hero, [opener]));
  for (const [hero, others] of COLD4BET_SPOTS) spots.push(makeSpot('cold4bet', hero, others));
  return spots;
}

/** Every trainable spot (35 core + 36 v2 = 71). */
export const SPOTS: readonly Spot[] = buildSpots();

const SPOTS_BY_ID = new Map(SPOTS.map((s) => [s.id, s]));

export function getSpot(id: string): Spot | undefined {
  return SPOTS_BY_ID.get(id);
}

/**
 * The range hero must have taken to reach this spot, if any: vs a 3-bet you opened (RFI),
 * vs a 4-bet you 3-bet (vs open / BB defense). Used to deal only realistic hands.
 */
export function entryRangeSpotId(spot: Spot): string | undefined {
  if (spot.type === 'vs3bet') return spotId('RFI', spot.hero);
  if (spot.type === 'vs4bet') {
    return spot.hero === 'BB' ? spotId('bbDefense', 'BB', spot.villain!) : spotId('vsOpen', spot.hero, spot.villain!);
  }
  return undefined;
}

/** Table state when hero must act: blinds, limps, opens, calls, 3-bets, 4-bets and folds. */
export function seatStates(spot: Spot): SeatState[] {
  const seats: SeatState[] = POSITIONS.map((position) => ({
    position,
    bet: position === 'SB' ? 0.5 : position === 'BB' ? 1 : 0,
    folded: false,
  }));
  const acted = new Set<Position>();
  for (const a of spot.line) {
    const seat = seats[positionIndex(a.position)];
    seat.bet = a.to;
    seat.lastVerb = a.verb;
    seat.lastAction = `${VERB_LABEL[a.verb]} ${formatBb(a.to)}`;
    acted.add(a.position);
  }
  const heroIdx = positionIndex(spot.hero);
  for (const seat of seats) {
    if (seat.position === spot.hero || acted.has(seat.position)) continue;
    // Before hero's first decision only earlier seats have folded; once hero has acted, everyone else has.
    if (spot.heroActed || positionIndex(seat.position) < heroIdx) {
      seat.folded = true;
      seat.lastAction = 'Fold';
    }
  }
  return seats;
}

function describeLineAction(a: LineAction, isHero: boolean): string {
  const amount = `${formatBb(a.to)}bb`;
  if (isHero) {
    switch (a.verb) {
      case 'open':
        return `You opened ${amount}`;
      case '3bet':
        return `you 3-bet to ${amount}`;
      default:
        return `you ${a.verb}`;
    }
  }
  switch (a.verb) {
    case 'limp':
      return `${a.position} limps`;
    case 'open':
      return `${a.position} raises to ${amount}`;
    case 'call':
      return `${a.position} calls`;
    case '3bet':
      return `${a.position} 3-bets to ${amount}`;
    case '4bet':
      return `${a.position} 4-bets to ${amount}`;
  }
}

/** One-line description of the action before hero, e.g. "UTG limps, HJ limps, folds to you." */
export function describeAction(spot: Spot): string {
  if (spot.line.length === 0) return spot.hero === 'UTG' ? 'You are first to act.' : 'Folded to you.';
  const parts = spot.line.map((a) => describeLineAction(a, a.position === spot.hero));
  const last = spot.line[spot.line.length - 1].position;
  if (!spot.heroActed && positionIndex(spot.hero) - positionIndex(last) > 1) parts.push('folds to you');
  const text = parts.join(', ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export function potBeforeHero(spot: Spot): number {
  return seatStates(spot).reduce((sum, s) => sum + s.bet, 0);
}
