/**
 * Picks the next spot + hand. Two modes:
 *  - realistic: every hand class weighted by its number of combos (like a real deal)
 *  - close:     borderline hands (mixed, or on the edge of the range) come up much more often
 */
import { ALL_HANDS, combos, dealCardsForHand, gridPosition, handAt, type Card, type HandClass, type RandomFn } from './cards';
import { getRange, type ActionFrequencies } from './ranges';
import { spotId, type ActionKind, type Spot } from './spots';

export const DEALING_MODES = ['close', 'realistic'] as const;
export type DealingMode = (typeof DEALING_MODES)[number];

export interface Deal {
  spot: Spot;
  hand: HandClass;
  cards: [Card, Card];
}

function primaryAction(freqs: ActionFrequencies): ActionKind {
  let best: ActionKind = 'fold';
  for (const kind of ['raise', 'call', 'allin'] as const) if (freqs[kind] > freqs[best]) best = kind;
  return best;
}

/**
 * How "close" a decision is, 0..1.
 * 1    = mixed strategy
 * 0.6  = pure, but a neighbouring grid cell has a different main action (range edge)
 * 0.06 = obvious (deep inside or far outside the range)
 */
export function closeness(spot: Spot, hand: HandClass): number {
  const range = getRange(spot.id);
  const freqs = range[hand];
  const max = Math.max(...spot.actions.map((a) => freqs[a.kind]));
  if (max < 99.5) return 1;
  const main = primaryAction(freqs);
  const { row, col } = gridPosition(hand);
  const neighbours: [number, number][] = [
    [row - 1, col],
    [row + 1, col],
    [row, col - 1],
    [row, col + 1],
  ];
  for (const [r, c] of neighbours) {
    if (r < 0 || r > 12 || c < 0 || c > 12) continue;
    if (primaryAction(range[handAt(r, c)]) !== main) return 0.6;
  }
  return 0.06;
}

/**
 * Weight of each hand class for a spot.
 * In vs-3-bet spots hero has already opened, so hands are weighted by hero's opening frequency.
 */
export function handWeights(spot: Spot, mode: DealingMode): Map<HandClass, number> {
  const weights = new Map<HandClass, number>();
  const openRange = spot.type === 'vs3bet' ? getRange(spotId('RFI', spot.hero)) : undefined;
  for (const hand of ALL_HANDS) {
    let w = combos(hand);
    if (openRange) w *= openRange[hand].raise / 100;
    if (mode === 'close') w *= closeness(spot, hand);
    if (w > 0) weights.set(hand, w);
  }
  return weights;
}

export function weightedPick<T>(entries: Iterable<[T, number]>, random: RandomFn = Math.random): T {
  const list = [...entries];
  const total = list.reduce((sum, [, w]) => sum + w, 0);
  if (list.length === 0 || total <= 0) throw new Error('Nothing to pick from');
  let roll = random() * total;
  for (const [item, w] of list) {
    roll -= w;
    if (roll < 0) return item;
  }
  return list[list.length - 1][0];
}

export function dealHand(spot: Spot, mode: DealingMode, random: RandomFn = Math.random): Deal {
  const hand = weightedPick(handWeights(spot, mode), random);
  return { spot, hand, cards: dealCardsForHand(hand, random) };
}

/** Pick a random spot (uniformly) and deal a hand for it. */
export function deal(spots: readonly Spot[], mode: DealingMode, random: RandomFn = Math.random): Deal {
  if (spots.length === 0) throw new Error('No spots selected');
  const spot = spots[Math.floor(random() * spots.length)];
  return dealHand(spot, mode, random);
}
