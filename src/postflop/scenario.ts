/**
 * Scenario ids and the chip maths of a scenario. An id holds the whole question, so it can be saved
 * in history, the review deck or a link and always rebuilds the same spot:
 *
 *   pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d3s:x-b33-c/x-b75-c/x
 *       drill  matchup role hole board     line (streets split by "/", out-of-position player first)
 */
import type { CardId } from '../engine/types';
import { RANKS, SUITS, classify, type Card, type HandClass } from '../poker/cards';
import { isInPositionPostflop, type Position } from '../poker/positions';
import { OPEN_SIZE, STACK_BB } from '../poker/spots';
import {
  MATCHUPS,
  POSTFLOP_CHOICES,
  POSTFLOP_DRILLS,
  type Matchup,
  type PostflopChoice,
  type PostflopDrill,
  type PostflopOption,
  type PostflopScenario,
  type PostflopSituation,
  type PostflopStreet,
} from './types';

const PREFIX = 'pf1';

// ───────────── Cards ─────────────

export const cardToId = (card: Card): CardId => (12 - RANKS.indexOf(card.rank)) * 4 + SUITS.indexOf(card.suit);
export const idToCard = (id: CardId): Card => ({ rank: RANKS[12 - (id >> 2)], suit: SUITS[id & 3] });
export const cardCode = (id: CardId): string => `${RANKS[12 - (id >> 2)]}${SUITS[id & 3]}`;

function parseCardCodes(text: string): CardId[] | null {
  if (text.length % 2) return null;
  const ids: CardId[] = [];
  for (let i = 0; i < text.length; i += 2) {
    const r = RANKS.indexOf(text[i] as Card['rank']);
    const s = SUITS.indexOf(text[i + 1] as Card['suit']);
    if (r < 0 || s < 0) return null;
    ids.push((12 - r) * 4 + s);
  }
  return ids;
}

// ───────────── Ids ─────────────

export function scenarioId(s: PostflopScenario): string {
  return [PREFIX, s.drill, s.matchup, s.role, s.hole.map(cardCode).join(''), s.board.map(cardCode).join(''), s.line.map((l) => l.map((c) => (c === 'check' ? 'x' : c === 'call' ? 'c' : c)).join('-')).join('/')].join(':');
}

const cache = new Map<string, PostflopScenario | null>();

/** The scenario behind an id, or undefined when the id is malformed, has clashing cards or an impossible line. */
export function parseScenario(id: string): PostflopScenario | undefined {
  let s = cache.get(id);
  if (s === undefined) {
    s = parse(id);
    if (cache.size > 5000) cache.clear();
    cache.set(id, s);
  }
  return s ?? undefined;
}

export const isScenarioId = (id: unknown): id is string => typeof id === 'string' && id.startsWith(`${PREFIX}:`) && parseScenario(id) !== undefined;

function parse(id: string): PostflopScenario | null {
  const [prefix, drill, matchup, role, hole, board, line, ...rest] = id.split(':');
  if (prefix !== PREFIX || line === undefined || rest.length) return null;
  if (!(POSTFLOP_DRILLS as readonly string[]).includes(drill) || !(MATCHUPS as readonly string[]).includes(matchup)) return null;
  if (role !== 'pfr' && role !== 'caller') return null;
  const h = parseCardCodes(hole);
  const b = parseCardCodes(board);
  if (!h || !b || h.length !== 2 || b.length < 3 || b.length > 5 || new Set([...h, ...b]).size !== h.length + b.length) return null;
  const parsedLine = line.split('/').map((street) =>
    street === '' ? [] : street.split('-').map((t) => (t === 'x' ? 'check' : t === 'c' ? 'call' : t) as PostflopChoice),
  );
  if (parsedLine.flat().some((c) => !POSTFLOP_CHOICES.includes(c)) || parsedLine.length !== b.length - 2) return null;
  const scenario: PostflopScenario = { drill: drill as PostflopDrill, matchup: matchup as Matchup, role, hole: [h[0], h[1]], board: b, line: parsedLine };
  const street = STREET_BY_CARDS[b.length];
  if ((drill === 'turn' && street !== 'turn') || (drill === 'river' && street !== 'river') || ((drill === 'cbet' || drill === 'vsCbet') && street !== 'flop')) return null;
  if ((drill === 'cbet' && role !== 'pfr') || (drill === 'vsCbet' && role !== 'caller')) return null;
  try {
    const situation = situationOf(scenario);
    if (drill === 'vsCbet' && situation.toCall === 0) return null;
    if (drill === 'cbet' && situation.toCall > 0) return null;
  } catch {
    return null;
  }
  return scenario;
}

// ───────────── Chips ─────────────

const STREET_BY_CARDS: Record<number, PostflopStreet> = { 3: 'flop', 4: 'turn', 5: 'river' };
export const BET_FRACTIONS: Partial<Record<PostflopChoice, number>> = { b33: 0.33, b50: 0.5, b75: 0.75, b100: 1 };
/** A raise is to this many times the bet it faces. */
export const RAISE_MULTIPLE = 3;

const round1 = (x: number) => Math.round(x * 10) / 10;

export function matchupPositions(matchup: Matchup): { pfr: Position; caller: Position } {
  const [pfr, caller] = matchup.split('v') as [Position, Position];
  return { pfr, caller };
}

/** Pot when the flop comes: open + call + dead blinds. */
export function flopPot(matchup: Matchup): number {
  const { caller } = matchupPositions(matchup);
  return OPEN_SIZE * 2 + (caller === 'BB' ? 0.5 : 1.5);
}

export function bettingTotal(choice: PostflopChoice, pot: number, facing: number, own: number, stack: number): number {
  const allIn = round1(own + stack);
  if (choice === 'allin') return allIn;
  if (choice === 'raise') return Math.min(allIn, round1(facing * RAISE_MULTIPLE));
  return Math.min(allIn, Math.max(1, round1(pot * (BET_FRACTIONS[choice] ?? 0))));
}

/** Replays the line and returns the spot hero faces. Throws on an impossible line. */
export function situationOf(s: PostflopScenario): PostflopSituation {
  const { pfr, caller } = matchupPositions(s.matchup);
  const hero = s.role === 'pfr' ? pfr : caller;
  const villain = s.role === 'pfr' ? caller : pfr;
  const heroInPosition = isInPositionPostflop(hero, villain);
  const heroIndex = heroInPosition ? 1 : 0;
  const stacks = [STACK_BB - OPEN_SIZE, STACK_BB - OPEN_SIZE];
  let middle = flopPot(s.matchup);
  let bets = [0, 0];
  let turn = 0;
  s.line.forEach((actions, streetIndex) => {
    const last = streetIndex === s.line.length - 1;
    bets = [0, 0];
    turn = 0;
    let closed = false;
    for (const choice of actions) {
      if (closed) throw new Error('Action after the street ended');
      const other = 1 - turn;
      const facing = bets[other] - bets[turn];
      if (choice === 'check') {
        if (facing > 0) throw new Error('Check facing a bet');
        if (turn === 1) closed = true;
      } else if (choice === 'call') {
        if (facing <= 0) throw new Error('Nothing to call');
        const add = Math.min(facing, stacks[turn]);
        stacks[turn] = round1(stacks[turn] - add);
        bets[turn] = round1(bets[turn] + add);
        closed = true;
      } else if (choice === 'fold') {
        throw new Error('The hand is over');
      } else {
        if ((choice === 'raise') !== facing > 0 && choice !== 'allin') throw new Error('Bet/raise mismatch');
        const to = bettingTotal(choice, middle, bets[other], bets[turn], stacks[turn]);
        if (to <= bets[other]) throw new Error('Raise too small');
        stacks[turn] = round1(stacks[turn] - (to - bets[turn]));
        bets[turn] = to;
      }
      turn = 1 - turn;
    }
    if (closed === last) throw new Error('Street not finished');
    if (!last) {
      middle = round1(middle + bets[0] + bets[1]);
      bets = [0, 0];
      if (stacks[0] <= 0 || stacks[1] <= 0) throw new Error('Already all-in');
    }
  });
  if (turn !== heroIndex) throw new Error('Not hero’s turn');
  const heroStack = stacks[heroIndex];
  const villainStack = stacks[1 - heroIndex];
  const heroBet = bets[heroIndex];
  const villainBet = bets[1 - heroIndex];
  const toCall = round1(Math.min(villainBet - heroBet, heroStack));
  const options: PostflopOption[] = [];
  const add = (choice: PostflopChoice, label: string, to: number) => options.push({ choice, label, to, adds: round1(Math.max(0, to - heroBet)) });
  const allIn = round1(heroBet + heroStack);
  if (toCall > 0) {
    options.push({ choice: 'fold', label: 'Fold', to: 0, adds: 0 });
    add('call', 'Call', round1(heroBet + toCall));
    // Villain all-in, or our whole stack needed to call: nothing left to raise.
    if (villainStack > 0 && heroStack > toCall) {
      const to = bettingTotal('raise', middle, villainBet, heroBet, heroStack);
      if (to < allIn) add('raise', 'Raise', to);
      add('allin', 'All-in', allIn);
    }
  } else {
    options.push({ choice: 'check', label: 'Check', to: 0, adds: 0 });
    for (const [choice, label] of [['b33', 'Bet 33%'], ['b50', 'Bet 50%'], ['b75', 'Bet 75%'], ['b100', 'Bet pot']] as const) {
      const to = bettingTotal(choice, middle, 0, heroBet, heroStack);
      if (to < allIn) add(choice, label, to);
    }
    add('allin', 'All-in', allIn);
  }
  return {
    street: STREET_BY_CARDS[s.board.length],
    hero,
    villain,
    heroInPosition,
    pot: round1(middle + bets[0] + bets[1]),
    potBeforeStreet: middle,
    heroStack,
    villainStack,
    heroBet,
    villainBet,
    toCall,
    options,
  };
}

/** The hand class of hero's cards, e.g. "AKs" (used as the review card's hand). Throws on an invalid id. */
export function scenarioHand(id: string): HandClass {
  const s = parseScenario(id);
  if (!s) throw new Error(`Invalid scenario: ${id}`);
  return classify(idToCard(s.hole[0]), idToCard(s.hole[1]));
}

/** "BTN vs BB · turn" */
export function scenarioTitle(s: PostflopScenario): string {
  const { street, hero, villain } = situationOf(s);
  return `${hero} vs ${villain} · ${street}`;
}
