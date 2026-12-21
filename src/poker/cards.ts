/**
 * Cards, hand classes and the 13x13 grid. Pure TypeScript — no UI code.
 */

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export type Rank = (typeof RANKS)[number];

export const SUITS = ['s', 'h', 'd', 'c'] as const;
export type Suit = (typeof SUITS)[number];

export interface Card {
  rank: Rank;
  suit: Suit;
}

/** A starting-hand class such as "AA", "AKs" or "72o". There are 169 of them. */
export type HandClass = string;

/** 0 = Ace … 12 = Two (index into RANKS; lower = stronger). */
export function rankIndex(rank: Rank): number {
  return RANKS.indexOf(rank);
}

export function isRank(value: string): value is Rank {
  return (RANKS as readonly string[]).includes(value);
}

export function cardToString(card: Card): string {
  return `${card.rank}${card.suit}`;
}

/**
 * Hand class at grid cell (row, col). Rows and columns run A→2.
 * Upper-right triangle = suited, lower-left = offsuit, diagonal = pairs.
 */
export function handAt(row: number, col: number): HandClass {
  const r1 = RANKS[row];
  const r2 = RANKS[col];
  if (row === col) return `${r1}${r2}`;
  if (row < col) return `${r1}${r2}s`;
  return `${r2}${r1}o`;
}

/** All 169 hand classes in grid order (row by row). */
export const ALL_HANDS: readonly HandClass[] = (() => {
  const hands: HandClass[] = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) hands.push(handAt(row, col));
  }
  return hands;
})();

export interface HandInfo {
  high: Rank;
  low: Rank;
  pair: boolean;
  suited: boolean;
}

export function parseHandClass(hand: HandClass): HandInfo {
  const high = hand[0];
  const low = hand[1];
  if (!isRank(high) || !isRank(low)) throw new Error(`Invalid hand class: ${hand}`);
  const pair = high === low;
  if (pair) {
    if (hand.length !== 2) throw new Error(`Invalid hand class: ${hand}`);
    return { high, low, pair, suited: false };
  }
  const suffix = hand[2];
  if (hand.length !== 3 || (suffix !== 's' && suffix !== 'o') || rankIndex(high) > rankIndex(low)) {
    throw new Error(`Invalid hand class: ${hand}`);
  }
  return { high, low, pair, suited: suffix === 's' };
}

/** Grid coordinates for a hand class (inverse of handAt). */
export function gridPosition(hand: HandClass): { row: number; col: number } {
  const info = parseHandClass(hand);
  const hi = rankIndex(info.high);
  const lo = rankIndex(info.low);
  if (info.pair) return { row: hi, col: hi };
  return info.suited ? { row: hi, col: lo } : { row: lo, col: hi };
}

/** Number of card combinations: pairs 6, suited 4, offsuit 12. */
export function combos(hand: HandClass): number {
  const info = parseHandClass(hand);
  if (info.pair) return 6;
  return info.suited ? 4 : 12;
}

export const TOTAL_COMBOS = 1326;

/** Convert two concrete cards into their hand class. */
export function classify(a: Card, b: Card): HandClass {
  const [hi, lo] = rankIndex(a.rank) <= rankIndex(b.rank) ? [a, b] : [b, a];
  if (hi.rank === lo.rank) return `${hi.rank}${lo.rank}`;
  return `${hi.rank}${lo.rank}${hi.suit === lo.suit ? 's' : 'o'}`;
}

export type RandomFn = () => number;

function pick<T>(items: readonly T[], random: RandomFn): T {
  return items[Math.floor(random() * items.length)];
}

/** Deal two specific random cards that belong to the given hand class. */
export function dealCardsForHand(hand: HandClass, random: RandomFn = Math.random): [Card, Card] {
  const info = parseHandClass(hand);
  if (info.pair) {
    const s1 = pick(SUITS, random);
    const s2 = pick(
      SUITS.filter((s) => s !== s1),
      random,
    );
    return [
      { rank: info.high, suit: s1 },
      { rank: info.low, suit: s2 },
    ];
  }
  const s1 = pick(SUITS, random);
  const s2 = info.suited
    ? s1
    : pick(
        SUITS.filter((s) => s !== s1),
        random,
      );
  return [
    { rank: info.high, suit: s1 },
    { rank: info.low, suit: s2 },
  ];
}
