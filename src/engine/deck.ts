/**
 * Fair dealing: Fisher–Yates driven by the platform's cryptographic random source.
 */
import type { CardId } from './types';

/** A uniform integer in [0, max). */
export type RandomInt = (max: number) => number;

const UINT32_RANGE = 2 ** 32;

/** Random words are fetched in blocks: one getRandomValues call per number is slow. */
const pool = new Uint32Array(256);
let poolIndex = pool.length;

function randomUint32(): number {
  if (poolIndex === pool.length) {
    crypto.getRandomValues(pool);
    poolIndex = 0;
  }
  return pool[poolIndex++];
}

/**
 * Uniform integer in [0, max). `x % max` alone would favour small numbers, so draws from the
 * incomplete last block are thrown away. `nextUint32` can be replaced in tests.
 */
export function cryptoRandomInt(max: number, nextUint32: () => number = randomUint32): number {
  if (!Number.isInteger(max) || max < 1 || max > UINT32_RANGE) throw new Error(`Invalid random range: ${max}`);
  const limit = UINT32_RANGE - (UINT32_RANGE % max);
  let x = nextUint32();
  while (x >= limit) x = nextUint32();
  return x % max;
}

/** Drop-in for Math.random: uniform in [0, 1) with the full 53 bits. */
export function cryptoRandom(): number {
  return ((randomUint32() >>> 5) * 2 ** 26 + (randomUint32() >>> 6)) / 2 ** 53;
}

export function fullDeck(): CardId[] {
  return Array.from({ length: 52 }, (_, card) => card);
}

/** A shuffled copy; the input is left alone. */
export function shuffle<T>(deck: readonly T[], randomInt: RandomInt = cryptoRandomInt): T[] {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function shuffledDeck(): CardId[] {
  return shuffle(fullDeck());
}
