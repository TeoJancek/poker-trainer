import { describe, expect, it } from 'vitest';
import { fullDeck, shuffle } from './deck';
import { describeHand, evaluate, evaluate7, handCategory } from './evaluator';
import { ids, seededRandom } from './testUtils';
import type { CardId } from './types';

const value = (text: string) => evaluate(ids(text));
const name = (text: string) => describeHand(value(text));

/** Straightforward 5-card scoring by counting, sharing no code or tables with the evaluator. */
function reference5(cards: readonly CardId[]): number {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(Math.floor(card / 4), (counts.get(Math.floor(card / 4)) ?? 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let ranks = groups.flatMap(([rank, count]) => Array<number>(count).fill(rank));
  const shape = groups.map(([, count]) => count).join('');
  const flush = cards.every((card) => card % 4 === cards[0] % 4);
  let straight = shape === '11111' && ranks[0] - ranks[4] === 4;
  if (ranks.join() === '12,3,2,1,0') {
    straight = true;
    ranks = [3, 2, 1, 0, 12];
  }
  let category = { '11111': 0, '2111': 1, '221': 2, '311': 3, '32': 6, '41': 7 }[shape]!;
  if (straight) category = flush ? 8 : 4;
  else if (flush) category = 5;
  return ranks.reduce((acc, rank) => acc * 16 + rank, category);
}

function referenceBest(cards: readonly CardId[]): number {
  if (cards.length === 5) return reference5(cards);
  return Math.max(...cards.map((_, skip) => referenceBest(cards.filter((__, i) => i !== skip))));
}

describe('evaluate', () => {
  it('names every hand rank', () => {
    expect(name('As Kd 9h 7c 5s 3d 2h')).toBe('High card, ace');
    expect(name('7s 7d Ah Kc 5s 3d 2h')).toBe('Pair of sevens');
    expect(name('As Ad 7h 7c 5s 3d 2h')).toBe('Two pair, aces and sevens');
    expect(name('6s 6d 6h Kc 9s 3d 2h')).toBe('Three of a kind, sixes');
    expect(name('Ts 9d 8h 7c 6s 2d 2h')).toBe('Straight, ten high');
    expect(name('Ks 9s 8s 4s 2s Ad Ah')).toBe('Flush, king high');
    expect(name('As Ad Ah Kc Ks 3d 2h')).toBe('Full house, aces full of kings');
    expect(name('4s 4d 4h 4c Ks Kd 2h')).toBe('Four of a kind, fours');
    expect(name('9s 8s 7s 6s 5s Ad Ah')).toBe('Straight flush, nine high');
    expect(name('As Ks Qs Js Ts 9s 8s')).toBe('Royal flush');
  });

  it('follows the documented value layout', () => {
    expect(value('As Ad 7h 7c Ks')).toBe((2 << 20) | 0xcc55b);
    expect(value('5s 4d 3h 2c As')).toBe((4 << 20) | 0x3210c);
  });

  it('orders the categories', () => {
    const ordered = [
      'As Kd Qh Jc 9s',
      '2s 2d 3h 4c 5s',
      '3s 3d 2h 2c 4s',
      '2s 2d 2h 3c 4s',
      '5s 4d 3h 2c As',
      '7s 5s 4s 3s 2s',
      '2s 2d 2h 3c 3s',
      '2s 2d 2h 2c 3s',
      '5s 4s 3s 2s As',
    ].map(value);
    ordered.forEach((v, category) => expect(handCategory(v)).toBe(category));
    expect([...ordered].sort((a, b) => a - b)).toEqual(ordered);
  });

  it('treats the ace as low in a wheel', () => {
    expect(name('As 2d 3h 4c 5s Kd Kh')).toBe('Straight, five high');
    expect(value('6s 5d 4h 3c 2s')).toBeGreaterThan(value('As 2d 3h 4c 5s'));
    expect(name('As 2d 3h 4c 5s 6d Kh')).toBe('Straight, six high');
    expect(name('As 2s 3s 4s 5s Kd Kh')).toBe('Straight flush, five high');
    expect(value('6d 5d 4d 3d 2d')).toBeGreaterThan(value('As 2s 3s 4s 5s'));
    expect(handCategory(value('Qs Ks As 2d 3h'))).toBe(0);
  });

  it('keeps a straight and a flush apart from a straight flush', () => {
    expect(name('9s 8s 7s 6s 5d As 2h')).toBe('Flush, ace high');
    expect(name('Ks 9s 8s 7s 6s 5s 2h')).toBe('Straight flush, nine high');
  });

  it('plays the best five cards', () => {
    expect(name('As Ad Ah Ks Kd Kh 2c')).toBe('Full house, aces full of kings');
    expect(name('Qs Qd Qh Ks Kd 2h 2c')).toBe('Full house, queens full of kings');
    // Three pairs: the kicker is the best remaining card, paired or not.
    expect(value('As Ad Ks Kd Qs Qd 2h')).toBe(value('Ah Ac Kh Kc Qh'));
    expect(value('As Ad Ks Kd 3s 3d Qh')).toBe(value('Ah Ac Kh Kc Qs'));
    expect(value('4s 4d 4h 4c Ks Kd Kh')).toBe(value('4s 4d 4h 4c Kc'));
    expect(value('As Js 9s 6s 5s 3s 2s')).toBe(value('Ad Jd 9d 6d 5d'));
    expect(value('As Js 9s 6s 5s 3s 2h')).toBe(value('Ad Jd 9d 6d 5d'));
  });

  it('uses kickers and ties when only suits differ', () => {
    expect(value('As Ad Kh 9c 5s')).toBeGreaterThan(value('Ah Ac Qh Jc Ts'));
    expect(value('As Ad Kh 9c 5s')).toBeGreaterThan(value('Ah Ac Ks 9d 4s'));
    expect(value('7s 7d 7h Kc 5s')).toBeGreaterThan(value('7s 7d 7h Kc 4s'));
    expect(value('Ks 9s 8s 4s 3s')).toBeGreaterThan(value('Kd 9d 8d 4d 2d'));
    expect(value('As Kd 9h 7c 5s 3d 2h')).toBe(value('Ah Kc 9s 7d 5h 4c 2s'));
    // The board plays.
    expect(value('As Ks Qd Jh Tc 2d 3d')).toBe(value('As Ks Qd Jh Tc 9d 9h'));
  });

  it('rejects the wrong number of cards', () => {
    expect(() => value('As Kd Qh Jc')).toThrow('5 to 7');
    expect(() => evaluate(fullDeck().slice(0, 8))).toThrow('5 to 7');
  });

  it('matches a brute-force reference on random 5, 6 and 7-card hands', () => {
    const random = seededRandom(1);
    const deck = fullDeck();
    for (let i = 0; i < 12_000; i++) {
      const cards = shuffle(deck, (max) => Math.floor(random() * max)).slice(0, 7);
      const [a, b, c, d, e, f, g] = cards;
      const expected = referenceBest(cards);
      if (evaluate7(a, b, c, d, e, f, g) !== expected || evaluate(cards) !== expected) {
        throw new Error(`Wrong value for ${cards.join()}: expected ${expected}`);
      }
      expect(evaluate(cards.slice(0, 5))).toBe(reference5(cards.slice(0, 5)));
      expect(evaluate(cards.slice(0, 6))).toBe(referenceBest(cards.slice(0, 6)));
    }
  });

  it('counts all 2,598,960 five-card hands correctly', () => {
    const counts = Array<number>(9).fill(0);
    const hand = [0, 0, 0, 0, 0];
    for (hand[0] = 0; hand[0] < 48; hand[0]++)
      for (hand[1] = hand[0] + 1; hand[1] < 49; hand[1]++)
        for (hand[2] = hand[1] + 1; hand[2] < 50; hand[2]++)
          for (hand[3] = hand[2] + 1; hand[3] < 51; hand[3]++)
            for (hand[4] = hand[3] + 1; hand[4] < 52; hand[4]++) counts[handCategory(evaluate(hand))]++;
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  });
});
