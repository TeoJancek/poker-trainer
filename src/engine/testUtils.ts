/** Shared helpers for the engine tests (not used by the app). */
import { RANKS, SUITS, type Rank, type Suit } from '../poker/cards';
import type { CardId } from './types';

/** "As Td 2c" → card ids. */
export function ids(text: string): CardId[] {
  return text.split(' ').map((card) => {
    const rank = RANKS.indexOf(card[0] as Rank);
    const suit = SUITS.indexOf(card[1] as Suit);
    if (card.length !== 2 || rank < 0 || suit < 0) throw new Error(`Invalid card: ${card}`);
    return (12 - rank) * 4 + suit;
  });
}

/** A full deck starting with these cards; the rest follow in id order. */
export function rigDeck(first: string): CardId[] {
  const top = ids(first);
  return [...top, ...Array.from({ length: 52 }, (_, card) => card).filter((card) => !top.includes(card))];
}

/** Small seeded generator (mulberry32), so random tests are repeatable. */
export function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
