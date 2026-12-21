/**
 * Compact range notation → per-hand frequencies.
 *
 * Tokens are comma separated. Each token may end in ":NN" = frequency in percent (default 100).
 *   "AA"        a single hand            "AKs", "AKo"
 *   "77+"       77 and every higher pair  "22+" = all pairs
 *   "99-66"     99, 88, 77, 66
 *   "ATs+"      ATs, AJs, AQs, AKs (kicker climbs up to one below the top card)
 *   "A5s-A2s"   A5s, A4s, A3s, A2s
 *   "K9o+"      K9o, KTo, KJo, KQo
 * Later tokens override earlier ones for the same hand, so "A2s+, A6s:50" is valid.
 */
import { ALL_HANDS, RANKS, isRank, rankIndex, type HandClass, type Rank } from '../cards';

export type HandFrequencies = Map<HandClass, number>;

function pairRange(from: Rank, to: Rank): HandClass[] {
  const a = rankIndex(from);
  const b = rankIndex(to);
  const hands: HandClass[] = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) hands.push(`${RANKS[i]}${RANKS[i]}`);
  return hands;
}

function kickerRange(high: Rank, kFrom: Rank, kTo: Rank, suffix: 's' | 'o'): HandClass[] {
  const h = rankIndex(high);
  const a = rankIndex(kFrom);
  const b = rankIndex(kTo);
  const hands: HandClass[] = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
    if (i <= h) throw new Error(`Kicker must be lower than ${high}`);
    hands.push(`${high}${RANKS[i]}${suffix}`);
  }
  return hands;
}

/** Expand a single token (without frequency) into hand classes. */
export function expandToken(token: string): HandClass[] {
  const t = token.trim();
  const fail = (): never => {
    throw new Error(`Invalid range token: "${token}"`);
  };

  // Pairs: "77", "77+", "99-66"
  let m = /^([2-9TJQKA])\1(\+)?$/.exec(t);
  if (m) {
    const r = m[1];
    if (!isRank(r)) return fail();
    return m[2] ? pairRange('A', r) : [`${r}${r}`];
  }
  m = /^([2-9TJQKA])\1-([2-9TJQKA])\2$/.exec(t);
  if (m) {
    const [a, b] = [m[1], m[2]];
    if (!isRank(a) || !isRank(b)) return fail();
    return pairRange(a, b);
  }
  // Non-pairs: "AKs", "ATs+", "A5s-A2s"
  m = /^([2-9TJQKA])([2-9TJQKA])([so])(\+)?$/.exec(t);
  if (m) {
    const [hi, lo, sfx, plus] = [m[1], m[2], m[3] as 's' | 'o', m[4]];
    if (!isRank(hi) || !isRank(lo) || rankIndex(hi) >= rankIndex(lo)) return fail();
    if (!plus) return [`${hi}${lo}${sfx}`];
    return kickerRange(hi, RANKS[rankIndex(hi) + 1], lo, sfx);
  }
  m = /^([2-9TJQKA])([2-9TJQKA])([so])-([2-9TJQKA])([2-9TJQKA])([so])$/.exec(t);
  if (m) {
    const [hi, lo1, s1, hi2, lo2, s2] = [m[1], m[2], m[3], m[4], m[5], m[6]];
    if (hi !== hi2 || s1 !== s2 || !isRank(hi) || !isRank(lo1) || !isRank(lo2)) return fail();
    return kickerRange(hi, lo1, lo2, s1 as 's' | 'o');
  }
  return fail();
}

/** Parse a full range string into a map of hand → frequency (0–100). */
export function parseRange(range: string): HandFrequencies {
  const result: HandFrequencies = new Map();
  for (const raw of range.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const [token, freqText] = part.split(':');
    const freq = freqText === undefined ? 100 : Number(freqText);
    if (!Number.isFinite(freq) || freq < 0 || freq > 100) {
      throw new Error(`Invalid frequency in "${part}"`);
    }
    for (const hand of expandToken(token)) result.set(hand, freq);
  }
  return result;
}

/** Make sure every one of the 169 hands is present (missing = 0). */
export function fillAllHands(freqs: HandFrequencies): HandFrequencies {
  const full: HandFrequencies = new Map();
  for (const hand of ALL_HANDS) full.set(hand, freqs.get(hand) ?? 0);
  return full;
}
