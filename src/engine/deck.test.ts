import { describe, expect, it } from 'vitest';
import { cryptoRandom, cryptoRandomInt, fullDeck, shuffle, shuffledDeck } from './deck';

describe('deck', () => {
  it('shuffles all 52 cards without touching the input', () => {
    const deck = fullDeck();
    const shuffled = shuffledDeck();
    expect(shuffled).not.toEqual(deck);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(deck);
    shuffle(deck);
    expect(deck).toEqual(fullDeck());
  });

  it('is Fisher–Yates over the injected generator', () => {
    const asked: number[] = [];
    const result = shuffle(['a', 'b', 'c', 'd'], (max) => {
      asked.push(max);
      return 0;
    });
    expect(asked).toEqual([4, 3, 2]);
    expect(result).toEqual(['b', 'c', 'd', 'a']);
  });

  it('gives every order of a small deck the same chance', () => {
    const counts = new Map<string, number>();
    const rounds = 48_000;
    for (let i = 0; i < rounds; i++) {
      const order = shuffle([0, 1, 2, 3]).join('');
      counts.set(order, (counts.get(order) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    const expected = rounds / 24;
    const chiSquare = [...counts.values()].reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
    // 23 degrees of freedom: a fair shuffle exceeds 75 about once in 5 million runs.
    expect(chiSquare).toBeLessThan(75);
  });

  it('puts every card in every position about equally often', () => {
    const first = Array<number>(52).fill(0);
    const last = Array<number>(52).fill(0);
    for (let i = 0; i < 26_000; i++) {
      const deck = shuffledDeck();
      first[deck[0]]++;
      last[deck[51]]++;
    }
    // 500 expected, standard deviation about 22.
    for (const count of [...first, ...last]) expect(Math.abs(count - 500)).toBeLessThan(155);
  });

  it('rejects draws that would cause modulo bias', () => {
    // 2^32 = 3 * 1431655765 + 1, so only the very last value is rejected.
    const draws = [2 ** 32 - 1, 5];
    expect(cryptoRandomInt(3, () => draws.shift()!)).toBe(2);
    expect(draws).toEqual([]);
    expect(cryptoRandomInt(3, () => 2 ** 32 - 2)).toBe(2);
    expect(() => cryptoRandomInt(0)).toThrow('Invalid random range');
  });

  it('draws floats in [0, 1) around a half', () => {
    let sum = 0;
    for (let i = 0; i < 20_000; i++) {
      const x = cryptoRandom();
      expect(x >= 0 && x < 1).toBe(true);
      sum += x;
    }
    // Standard deviation of the mean is about 0.002.
    expect(Math.abs(sum / 20_000 - 0.5)).toBeLessThan(0.015);
  });
});
