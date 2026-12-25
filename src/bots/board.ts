/** How good every two-card hand is on a board, fast enough to rank whole ranges on each street. */
import { evaluate, evaluate7 } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RangeArrays } from '../postflop/strength';

/** Per 13-bit rank mask: how many single ranks would complete a straight (0 when there is one already). */
const FILLS = (() => {
  const straight = (mask: number) => {
    if ((mask & 0b1_0000_0000_1111) === 0b1_0000_0000_1111) return true;
    for (let low = 0; low <= 8; low++) if (((mask >> low) & 31) === 31) return true;
    return false;
  };
  const out = new Uint8Array(8192);
  for (let mask = 0; mask < 8192; mask++) {
    if (straight(mask)) continue;
    for (let r = 0; r < 13; r++) if (!(mask & (1 << r)) && straight(mask | (1 << r))) out[mask]++;
  }
  return out;
})();

/** Index of a hand in a score table. */
export const pairKey = (a: CardId, b: CardId): number => (a < b ? a * 52 + b : b * 52 + a);

/**
 * Score 0..1 per hand: the share of all hands it beats on this board, or for a draw the score of the made
 * hand it plays like (a flush draw like a good top pair, a gutshot like a middling hand).
 */
export function scoreBoard(board: readonly CardId[]): Float32Array {
  const scores = new Float32Array(52 * 52);
  const used = new Uint8Array(52);
  const suits = [0, 0, 0, 0];
  let boardMask = 0;
  for (const c of board) {
    used[c] = 1;
    suits[c & 3]++;
    boardMask |= 1 << (c >> 2);
  }
  // Hand value first, then the hand itself, in one sortable number.
  const keys = new Float64Array(1326);
  let n = 0;
  const river = board.length === 5;
  for (let a = 0; a < 52; a++) {
    if (used[a]) continue;
    for (let b = a + 1; b < 52; b++) {
      if (used[b]) continue;
      const value = river ? evaluate7(a, b, board[0], board[1], board[2], board[3], board[4]) : evaluate([a, b, ...board]);
      keys[n++] = value * 2704 + a * 52 + b;
    }
  }
  const sorted = keys.subarray(0, n).sort();
  const later = board.length === 4 ? 0.88 : 1;
  for (let start = 0; start < n; ) {
    const value = Math.floor(sorted[start] / 2704);
    let end = start;
    while (end < n && Math.floor(sorted[end] / 2704) === value) end++;
    const made = (start + end) / 2 / n;
    for (let i = start; i < end; i++) {
      const pair = sorted[i] - value * 2704;
      let score = made;
      if (!river && value >> 20 < 4) {
        const a = Math.floor(pair / 52);
        const b = pair % 52;
        const suited = (a & 3) === (b & 3);
        const flush = suited ? (suits[a & 3] === 2 ? 0.86 : 0) : Math.max(suits[a & 3] === 3 ? oneCardFlush(a) : 0, suits[b & 3] === 3 ? oneCardFlush(b) : 0);
        const fills = FILLS[boardMask | (1 << (a >> 2)) | (1 << (b >> 2))] - FILLS[boardMask];
        const straight = fills >= 2 ? 0.78 : fills === 1 ? 0.5 : 0;
        const draw = flush && straight ? Math.max(flush, straight) + 0.06 : Math.max(flush, straight);
        // A pair with a draw is worth more than either.
        if (draw) score = Math.max(made, Math.min(0.97, draw * later + 0.08 * made));
      }
      scores[pair] = score;
    }
    start = end;
  }
  return scores;
}

const oneCardFlush = (c: CardId): number => (c >> 2 >= 10 ? 0.74 : c >> 2 >= 7 ? 0.55 : 0.4);

/** Chance per combo to be in the strongest `share` of the range; the edge is soft. */
export function topShare(range: RangeArrays, scores: Float32Array, share: number): Float64Array {
  const out = new Float64Array(range.n);
  let total = 0;
  const keys = new Float64Array(range.n);
  let n = 0;
  for (let i = 0; i < range.n; i++) {
    if (range.weight[i] <= 0) continue;
    total += range.weight[i];
    // Best first.
    keys[n++] = Math.round((1 - scores[pairKey(range.a[i], range.b[i])]) * 1e6) * 2048 + i;
  }
  const sorted = keys.subarray(0, n).sort();
  const from = share * 0.85;
  const width = share * 0.3;
  let sum = 0;
  for (const key of sorted) {
    const i = key % 2048;
    const place = (sum + range.weight[i] / 2) / total;
    out[i] = place <= from ? 1 : place >= from + width ? 0 : 1 - (place - from) / width;
    sum += range.weight[i];
  }
  return out;
}
