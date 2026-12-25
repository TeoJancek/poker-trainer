/**
 * Hand evaluator: best 5 of 5–7 cards as one comparable number (layout: see HandValue).
 * Bitmask based, because the equity calculator calls evaluate7 hundreds of thousands of times per question.
 *
 * The five ranks are those of the five cards played, most important first: 7♠7♥A♠A♥K♠ is A,A,7,7,K.
 * A wheel is 5,4,3,2,A, so it ranks below a six-high straight.
 */
import type { CardId, HandRankCategory, HandValue } from './types';

const PAIR = 1 << 20;
const TWO_PAIR = 2 << 20;
const TRIPS = 3 << 20;
const STRAIGHT = 4 << 20;
const FLUSH = 5 << 20;
const FULL_HOUSE = 6 << 20;
const QUADS = 7 << 20;
/** Adding this turns a straight into the matching straight flush. */
const STRAIGHT_TO_STRAIGHT_FLUSH = 4 << 20;

const WHEEL_MASK = 0b1_0000_0000_1111;

/** Each card is one bit, in two 32-bit words of two 13-bit suit masks: spades | hearts << 16, diamonds | clubs << 16. */
const LOW_WORD = new Int32Array(52);
const HIGH_WORD = new Int32Array(52);
for (let card = 0; card < 52; card++) {
  const bit = 1 << ((card >> 2) + ((card & 1) === 1 ? 16 : 0));
  if ((card & 3) < 2) LOW_WORD[card] = bit;
  else HIGH_WORD[card] = bit;
}

/** Indexed by a 13-bit rank mask. */
const BIT_COUNT = new Uint8Array(8192);
/** Top five ranks as 4-bit digits, highest first. Fewer ranks leave zeros at the end. */
const TOP_FIVE = new Int32Array(8192);
/** Full hand value of the best straight, or 0. */
const STRAIGHT_VALUE = new Int32Array(8192);
for (let mask = 0; mask < 8192; mask++) {
  let count = 0;
  for (let rank = 12; rank >= 0; rank--) {
    if (!(mask & (1 << rank))) continue;
    if (count < 5) TOP_FIVE[mask] |= rank << (16 - 4 * count);
    count++;
  }
  BIT_COUNT[mask] = count;
  for (let high = 12; high >= 4; high--) {
    if (((mask >> (high - 4)) & 31) !== 31) continue;
    STRAIGHT_VALUE[mask] = STRAIGHT | (high << 16) | ((high - 1) << 12) | ((high - 2) << 8) | ((high - 3) << 4) | (high - 4);
    break;
  }
  if (!STRAIGHT_VALUE[mask] && (mask & WHEEL_MASK) === WHEEL_MASK) STRAIGHT_VALUE[mask] = STRAIGHT | 0x3210c;
}

function highestRank(mask: number): number {
  return 31 - Math.clz32(mask);
}

function evaluateMasks(low: number, high: number): HandValue {
  const s = low & 0x1fff;
  const h = low >>> 16;
  const d = high & 0x1fff;
  const c = high >>> 16;

  // With at most 7 cards, a flush leaves no room for quads or a full house, so it can be settled first.
  const flush = BIT_COUNT[s] >= 5 ? s : BIT_COUNT[h] >= 5 ? h : BIT_COUNT[d] >= 5 ? d : BIT_COUNT[c] >= 5 ? c : 0;
  if (flush) {
    const straight = STRAIGHT_VALUE[flush];
    return straight ? straight + STRAIGHT_TO_STRAIGHT_FLUSH : FLUSH | TOP_FIVE[flush];
  }

  const ranks = s | h | d | c;
  const straight = STRAIGHT_VALUE[ranks];
  // Ranks held at least twice.
  const paired = (s & h) | (d & c) | ((s | h) & (d | c));
  if (!paired) return straight || TOP_FIVE[ranks];

  const tripled = (s & h & (d | c)) | (d & c & (s | h));
  if (tripled) {
    const quads = s & h & d & c;
    if (quads) {
      const q = highestRank(quads);
      return QUADS | (q * 0x11110) | highestRank(ranks & ~(1 << q));
    }
    const t = highestRank(tripled);
    // A second set of trips counts as the pair.
    const others = paired & ~(1 << t);
    if (others) return FULL_HOUSE | (t * 0x11100) | (highestRank(others) * 0x11);
    if (straight) return straight;
    return TRIPS | (t * 0x11100) | (TOP_FIVE[ranks & ~(1 << t)] >> 12);
  }

  if (straight) return straight;
  const p1 = highestRank(paired);
  const others = paired & ~(1 << p1);
  if (!others) return PAIR | (p1 * 0x11000) | (TOP_FIVE[ranks & ~(1 << p1)] >> 8);
  const p2 = highestRank(others);
  // The kicker can come from a third pair.
  return TWO_PAIR | (p1 * 0x11000) | (p2 * 0x110) | highestRank(ranks & ~(1 << p1) & ~(1 << p2));
}

/** Allocation-free evaluation of 7 distinct cards. */
export function evaluate7(a: CardId, b: CardId, c: CardId, d: CardId, e: CardId, f: CardId, g: CardId): HandValue {
  return evaluateMasks(
    LOW_WORD[a] | LOW_WORD[b] | LOW_WORD[c] | LOW_WORD[d] | LOW_WORD[e] | LOW_WORD[f] | LOW_WORD[g],
    HIGH_WORD[a] | HIGH_WORD[b] | HIGH_WORD[c] | HIGH_WORD[d] | HIGH_WORD[e] | HIGH_WORD[f] | HIGH_WORD[g],
  );
}

/** Best 5 of 5–7 distinct cards. */
export function evaluate(cards: readonly CardId[]): HandValue {
  if (cards.length < 5 || cards.length > 7) throw new Error(`Need 5 to 7 cards, got ${cards.length}`);
  let low = 0;
  let high = 0;
  for (const card of cards) {
    low |= LOW_WORD[card];
    high |= HIGH_WORD[card];
  }
  return evaluateMasks(low, high);
}

export function handCategory(value: HandValue): HandRankCategory {
  return (value >> 20) as HandRankCategory;
}

const RANK_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];

/** The made hand in words, without kickers: "Two pair, aces and sevens". */
export function describeHand(value: HandValue): string {
  const rankAt = (position: number) => (value >> (16 - 4 * position)) & 15;
  const one = (position: number) => RANK_WORDS[rankAt(position)];
  const many = (position: number) => (one(position) === 'six' ? 'sixes' : `${one(position)}s`);
  switch (handCategory(value)) {
    case 0:
      return `High card, ${one(0)}`;
    case 1:
      return `Pair of ${many(0)}`;
    case 2:
      return `Two pair, ${many(0)} and ${many(2)}`;
    case 3:
      return `Three of a kind, ${many(0)}`;
    case 4:
      return `Straight, ${one(0)} high`;
    case 5:
      return `Flush, ${one(0)} high`;
    case 6:
      return `Full house, ${many(0)} full of ${many(3)}`;
    case 7:
      return `Four of a kind, ${many(0)}`;
    case 8:
      return rankAt(0) === 12 ? 'Royal flush' : `Straight flush, ${one(0)} high`;
  }
}
