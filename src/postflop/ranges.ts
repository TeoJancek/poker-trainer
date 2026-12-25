/** The preflop ranges both players bring to the flop, taken from the app's own preflop charts. */
import type { CardId } from '../engine/types';
import { ALL_HANDS, SUITS, parseHandClass, type HandClass } from '../poker/cards';
import { getFrequencies } from '../poker/ranges';
import { cardToId, matchupPositions } from './scenario';
import type { Matchup, PostflopRole, WeightedCombo } from './types';

/** Every way to hold a hand class: 6 for a pair, 4 suited, 12 offsuit. */
export function combosOf(hand: HandClass): [CardId, CardId][] {
  const { high, low, pair, suited } = parseHandClass(hand);
  const out: [CardId, CardId][] = [];
  SUITS.forEach((s1, i) =>
    SUITS.forEach((s2, j) => {
      if (pair ? i < j : suited ? i === j : i !== j) out.push([cardToId({ rank: high, suit: s1 }), cardToId({ rank: low, suit: s2 })]);
    }),
  );
  return out;
}

const cache = new Map<string, WeightedCombo[]>();

function fullRange(matchup: Matchup, role: PostflopRole): WeightedCombo[] {
  const key = `${matchup}:${role}`;
  let range = cache.get(key);
  if (!range) {
    const { pfr, caller } = matchupPositions(matchup);
    const spotId = role === 'pfr' ? `RFI:${pfr}` : caller === 'BB' ? `bbDefense:BB:${pfr}` : `vsOpen:${caller}:${pfr}`;
    range = ALL_HANDS.flatMap((hand) => {
      const weight = getFrequencies(spotId, hand)[role === 'pfr' ? 'raise' : 'call'] / 100;
      return weight > 0 ? combosOf(hand).map((cards) => ({ cards, weight })) : [];
    });
    cache.set(key, range);
  }
  return range;
}

/** Combos that contain none of the dead cards. */
export function removeDead(range: readonly WeightedCombo[], dead: readonly CardId[]): WeightedCombo[] {
  return range.filter(({ cards: [a, b] }) => !dead.includes(a) && !dead.includes(b));
}

/** The opener's raising range or the caller's flatting range, without the dead cards. */
export function preflopRange(matchup: Matchup, role: PostflopRole, dead: readonly CardId[] = []): WeightedCombo[] {
  return removeDead(fullRange(matchup, role), dead);
}
