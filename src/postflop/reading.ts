/**
 * Reads a hand and a board the way a player would.
 *
 * Only what the hole cards add counts: a pair, trips, straight or flush lying on the board belongs to
 * both players, so A5 on K-K-7 is just ace high and A7 on K-K-7 is second pair.
 *
 * Choices worth knowing:
 *  - Two pair needs both hole cards; one hole card pairing the board's highest rank is top pair, also on a paired board.
 *  - Second pair or worse PLUS a strong draw is a 'strongDraw' (it plays like one, with extra outs).
 *    Top pair and overpairs keep their group and mention the draw in the label.
 *  - A gutshot is a weak draw. So are a small one-card flush draw, and a straight draw on a one-suit board.
 *    Overcards alone are 'air'.
 *  - With four to a flush or straight on the board, two pair, sets and low flushes lose to any single
 *    card of the suit. When they beat under 75% of all possible hands they drop to top pair or weak pair.
 */
import { evaluate, evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { BoardTexture, HandReading, PostflopGroup } from './types';

const rankOf = (c: CardId) => c >> 2;
const suitOf = (c: CardId) => c & 3;

export const RANK_NAMES = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'] as const;
const plural = (r: number) => (r === 4 ? 'sixes' : `${RANK_NAMES[r]}s`);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const maskOf = (cards: readonly CardId[]) => cards.reduce((m, c) => m | (1 << rankOf(c)), 0);
/** Distinct ranks, highest first. */
const ranksDesc = (cards: readonly CardId[]) => [...new Set(cards.map(rankOf))].sort((a, b) => b - a);

/** Highest card of the best straight in a rank mask (3 = the wheel), or -1. */
function straightHigh(mask: number): number {
  for (let high = 12; high >= 4; high--) if (((mask >> (high - 4)) & 31) === 31) return high;
  return (mask & 0b1_0000_0000_1111) === 0b1_0000_0000_1111 ? 3 : -1;
}

/** Most ranks of a mask that fit in one straight. */
function straightDensity(mask: number): number {
  let best = 0;
  for (let high = 3; high <= 12; high++) {
    const window = high === 3 ? 0b1_0000_0000_1111 : 31 << (high - 4);
    let n = 0;
    for (let m = mask & window; m; m &= m - 1) n++;
    best = Math.max(best, n);
  }
  return best;
}

const maxSuitCount = (cards: readonly CardId[]) => Math.max(...[0, 1, 2, 3].map((s) => cards.filter((c) => suitOf(c) === s).length));

/** Share of all possible opposing hands this one beats or ties right now. */
export function beatsShare(hole: readonly [CardId, CardId], board: readonly CardId[]): number {
  const live = Array.from({ length: 52 }, (_, i) => i).filter((c) => !hole.includes(c) && !board.includes(c));
  const mine = evaluate([...hole, ...board]);
  let good = 0;
  let n = 0;
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const theirs = board.length === 5 ? evaluate7(live[i], live[j], board[0], board[1], board[2], board[3], board[4]) : evaluate([live[i], live[j], ...board]);
      if (mine >= theirs) good++;
      n++;
    }
  return good / n;
}

interface Made {
  group: 'monster' | 'overpair' | 'topPair' | 'weakPair';
  label: string;
}

function onePair(r: number, hole: readonly [CardId, CardId], board: readonly CardId[]): Made {
  const ranks = ranksDesc(board);
  const [a, b] = hole.map(rankOf);
  if (a === b) {
    if (r > ranks[0]) return { group: 'overpair', label: `Overpair, pocket ${plural(r)}` };
    const under = r < ranks[ranks.length - 1];
    return { group: 'weakPair', label: under ? `Underpair, pocket ${plural(r)}` : `Pocket ${plural(r)}, below top pair` };
  }
  const place = ranks.indexOf(r);
  if (place > 0) {
    const last = place === ranks.length - 1;
    return { group: 'weakPair', label: place === 1 ? 'Second pair' : last ? 'Bottom pair' : place === 2 ? 'Third pair' : 'Fourth pair' };
  }
  const kicker = a === r ? b : a;
  let top = 12;
  while (ranks.includes(top)) top--;
  const label = kicker === top ? 'top kicker' : kicker >= 9 || kicker === top - 1 ? 'good kicker' : kicker >= 7 ? 'medium kicker' : 'weak kicker';
  return { group: 'topPair', label: `Top pair, ${label}` };
}

/** What the hole cards make together with the board, or null for nothing. */
function madeHand(hole: readonly [CardId, CardId], board: readonly CardId[]): Made | null {
  const value = evaluate([...hole, ...board]);
  if (board.length === 5 && value === evaluate(board)) return null;
  const category = value >> 20;
  const [a, b] = hole.map(rankOf);
  const pocket = a === b;
  const rankAt = (i: number) => (value >> (16 - 4 * i)) & 15;
  const holds = (r: number) => a === r || b === r;
  let made: Made;
  if (category === 0) return null;
  if (category === 1) return holds(rankAt(0)) ? onePair(rankAt(0), hole, board) : null;
  if (category === 2) {
    const high = holds(rankAt(0));
    const low = holds(rankAt(2));
    if (!high && !low) return null;
    if (pocket || !(high && low)) return onePair(high ? rankAt(0) : rankAt(2), hole, board);
    const ranks = ranksDesc(board);
    made = { group: 'monster', label: rankAt(0) === ranks[0] && rankAt(2) === ranks[1] ? 'Top two pair' : 'Two pair' };
  } else if (category === 3) {
    if (!holds(rankAt(0))) return null;
    made = { group: 'monster', label: pocket ? `Set of ${plural(rankAt(0))}` : `Trips, ${plural(rankAt(0))}` };
  } else if (category === 4) made = { group: 'monster', label: 'Straight' };
  else if (category === 5) {
    const suit = [0, 1, 2, 3].find((s) => [...hole, ...board].filter((c) => suitOf(c) === s).length >= 5)!;
    const mine = hole.filter((c) => suitOf(c) === suit).map(rankOf);
    // A sixth suited card on the board side can leave the hole cards out of it.
    if (!mine.length) return null;
    made = { group: 'monster', label: higherUnseen(Math.max(...mine), suit, [...hole, ...board]) === 0 ? 'Nut flush' : 'Flush' };
  } else if (category === 6) {
    if (!holds(rankAt(0)) && !holds(rankAt(3))) return null;
    made = { group: 'monster', label: 'Full house' };
  } else if (category === 7) {
    if (!holds(rankAt(0))) return null;
    made = { group: 'monster', label: 'Four of a kind' };
  } else made = { group: 'monster', label: 'Straight flush' };

  if (category <= 5 && (maxSuitCount(board) >= 4 || straightDensity(maskOf(board)) >= 4)) {
    const share = beatsShare(hole, board);
    if (share < 0.75) {
      const danger = maxSuitCount(board) >= 4 ? 'four to a flush' : 'four to a straight';
      const label = category === 5 ? 'Low flush' : category === 4 && maxSuitCount(board) < 4 ? 'Low end of the straight' : `${made.label}, ${danger} on board`;
      return { group: share >= 0.6 ? 'topPair' : 'weakPair', label };
    }
  }
  return made;
}

/** Cards of a suit above `rank` that nobody has seen. */
function higherUnseen(rank: number, suit: number, seen: readonly CardId[]): number {
  let n = 0;
  for (let r = rank + 1; r <= 12; r++) if (!seen.includes(r * 4 + suit)) n++;
  return n;
}

interface Draws {
  outs: number;
  flushDraw: boolean;
  straightDraw: HandReading['straightDraw'];
  strength: 'none' | 'weak' | 'strong';
  label: string;
}

const NO_DRAWS: Draws = { outs: 0, flushDraw: false, straightDraw: 'none', strength: 'none', label: '' };

function readDraws(hole: readonly [CardId, CardId], board: readonly CardId[]): Draws {
  if (board.length === 5) return NO_DRAWS;
  const all = [...hole, ...board];
  if (evaluate(all) >> 20 >= 5) return NO_DRAWS;

  let flushSuit = -1;
  let flushLabel = '';
  let smallFlushDraw = false;
  for (let s = 0; s < 4; s++) {
    const mine = hole.filter((c) => suitOf(c) === s).map(rankOf);
    if (!mine.length || mine.length + board.filter((c) => suitOf(c) === s).length !== 4) continue;
    const better = higherUnseen(Math.max(...mine), s, all);
    flushSuit = s;
    smallFlushDraw = mine.length === 1 && better >= 3;
    flushLabel = better === 0 ? 'nut flush draw' : smallFlushDraw ? 'small flush draw' : 'flush draw';
  }

  const mask = maskOf(all);
  const boardMask = maskOf(board);
  const fills: number[] = [];
  if (straightHigh(mask) < 0) {
    for (let r = 0; r <= 12; r++) {
      if (mask & (1 << r)) continue;
      const high = straightHigh(mask | (1 << r));
      if (high >= 0 && high > straightHigh(boardMask | (1 << r))) fills.push(r);
    }
  }
  const straightDraw = fills.length >= 2 ? 'open' : fills.length === 1 ? 'gutshot' : 'none';
  const flushDraw = flushSuit >= 0;
  if (!flushDraw && straightDraw === 'none') return NO_DRAWS;

  const oneSuited = !flushDraw && maxSuitCount(board) >= 3;
  const strong = (flushDraw && !smallFlushDraw) || (straightDraw === 'open' && !oneSuited);
  // Four ranks in a row are open-ended; other two-way draws are double gutshots.
  const inARow = fills.length >= 2 && fills[fills.length - 1] - fills[0] === 5;
  const straightLabel = straightDraw === 'open' ? (inARow ? 'open-ended straight draw' : 'double gutshot') : straightDraw === 'gutshot' ? 'gutshot' : '';
  return {
    outs: (flushDraw ? 9 : 0) + fills.length * (flushDraw ? 3 : 4),
    flushDraw,
    straightDraw,
    strength: strong ? 'strong' : 'weak',
    label: [flushLabel, straightLabel].filter(Boolean).join(' and '),
  };
}

function highCardLabel(hole: readonly [CardId, CardId], board: readonly CardId[]): string {
  if (board.length === 5 && evaluate([...hole, ...board]) === evaluate(board)) return 'Playing the board';
  const [low, high] = hole.map(rankOf).sort((a, b) => a - b);
  if (high === low) return `Pocket ${plural(high)}, beaten by the board`;
  if (high < 12 && low > ranksDesc(board)[0]) return 'Two overcards';
  return `${capitalize(RANK_NAMES[high])} high`;
}

export function readHand(hole: readonly [CardId, CardId], board: readonly CardId[]): HandReading {
  const made = madeHand(hole, board);
  const draws = readDraws(hole, board);
  const { outs, flushDraw, straightDraw } = draws;
  let group: PostflopGroup;
  let label: string;
  if (made) {
    group = made.group === 'weakPair' && draws.strength === 'strong' ? 'strongDraw' : made.group;
    label = draws.label ? `${made.label} and ${draws.label}` : made.label;
  } else if (draws.strength !== 'none') {
    group = draws.strength === 'strong' ? 'strongDraw' : 'weakDraw';
    const overcards = hole.every((c) => rankOf(c) > ranksDesc(board)[0]);
    label = capitalize(draws.label) + (overcards ? ' with two overcards' : '');
  } else {
    group = 'air';
    label = highCardLabel(hole, board);
  }
  return { group, label, outs, flushDraw, straightDraw };
}

/**
 * How draw-heavy a board is. Points: a possible flush 2, a flush draw 1; a possible straight 2,
 * two neighbours such as J-T 1.5, a one-gap such as 9-7 1; a paired board takes off half a point. 2.5 or more is wet, 1 or less dry.
 */
export function readBoard(board: readonly CardId[]): BoardTexture {
  const ranks = ranksDesc(board);
  const suited = maxSuitCount(board);
  const paired = ranks.length < board.length;
  const river = board.length === 5;
  const density = straightDensity(maskOf(board));
  // Ranks that make straight draws: J-T or 9-7, but not A-K (one-sided) or 3-2.
  const gap = Math.min(...ranks.map((r, i) => (i + 1 < ranks.length && r < 12 && r > 3 ? r - ranks[i + 1] : 9)));
  const drawy = river ? 0 : gap === 1 ? 1.5 : gap === 2 ? 1 : 0;
  // On the river two of a suit means nothing any more.
  const suits = suited >= 3 ? 'monotone' : suited === 2 && !river ? 'twoTone' : 'rainbow';
  const connected = density >= 3;
  const points = (suits === 'monotone' ? 2 : suits === 'twoTone' ? 1 : 0) + (connected ? 2 : drawy) + (suited >= 4 || density >= 4 ? 1 : 0) - (paired ? 0.5 : 0);
  const wetness = points >= 2.5 ? 'wet' : points > 1 ? 'medium' : 'dry';
  const suitText = board.length === 3 ? { rainbow: 'rainbow', twoTone: 'two-tone', monotone: 'one suit' }[suits] : suits === 'monotone' ? 'flush possible' : suits === 'twoTone' ? 'flush draw possible' : 'no flush';
  const label = [
    capitalize(wetness),
    suitText,
    `${RANK_NAMES[ranks[0]]}-high`,
    ...(paired ? ['paired'] : []),
    ...(connected ? ['connected'] : []),
  ].join(', ');
  return { wetness, suits, paired, connected, label };
}
