/**
 * Picks the next spot + hand. Two modes:
 *  - realistic: every hand class weighted by its number of combos (like a real deal)
 *  - close:     borderline hands (mixed, or on the edge of the range) come up much more often
 */
import { ALL_HANDS, combos, dealCardsForHand, gridPosition, handAt, type Card, type HandClass, type RandomFn } from './cards';
import { getRange, type ActionFrequencies } from './ranges';
import { entryRangeSpotId, type ActionKind, type Spot, type SpotType } from './spots';

export const DEALING_MODES = ['close', 'realistic'] as const;
export type DealingMode = (typeof DEALING_MODES)[number];

export interface Deal {
  spot: Spot;
  hand: HandClass;
  cards: [Card, Card];
}

/** Beginner mode only deals hands whose main action is at least this frequent (%). */
export const PURE_THRESHOLD = 85;

function primaryAction(freqs: ActionFrequencies): ActionKind {
  let best: ActionKind = 'fold';
  for (const kind of ['check', 'raise', 'call', 'allin'] as const) if (freqs[kind] > freqs[best]) best = kind;
  return best;
}

/** True when one action is played at least PURE_THRESHOLD % of the time (a clear-cut hand). */
export function isPureHand(spot: Spot, hand: HandClass): boolean {
  const freqs = getRange(spot.id)[hand];
  return Math.max(...spot.actions.map((a) => freqs[a.kind])) >= PURE_THRESHOLD;
}

export interface DealOptions {
  /** Only deal clear-cut hands (Beginner mode). */
  pureOnly?: boolean;
  /** Only deal these hand classes (e.g. a leak's hand group). */
  hands?: readonly HandClass[];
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
 * In vs-3-bet / vs-4-bet spots hero already opened / 3-bet, so hands are weighted by how often
 * hero would have taken that action.
 */
export function handWeights(spot: Spot, mode: DealingMode, options: DealOptions = {}): Map<HandClass, number> {
  const weights = new Map<HandClass, number>();
  const entryId = entryRangeSpotId(spot);
  const entryRange = entryId ? getRange(entryId) : undefined;
  for (const hand of ALL_HANDS) {
    let w = combos(hand);
    if (entryRange) w *= entryRange[hand].raise / 100;
    if (options.pureOnly && !isPureHand(spot, hand)) w = 0;
    if (options.hands && !options.hands.includes(hand)) w = 0;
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

export function dealHand(spot: Spot, mode: DealingMode, random: RandomFn = Math.random, options: DealOptions = {}): Deal {
  const hand = weightedPick(handWeights(spot, mode, options), random);
  return { spot, hand, cards: dealCardsForHand(hand, random) };
}

/**
 * Pick a spot and deal a hand for it. The spot type is chosen uniformly first, then a spot of
 * that type, so types with many spots (e.g. 15 vs-3-bet spots) don't crowd out the others.
 */
export function deal(
  spots: readonly Spot[],
  mode: DealingMode,
  random: RandomFn = Math.random,
  options: DealOptions = {},
): Deal {
  if (spots.length === 0) throw new Error('No spots selected');
  // With a hand filter some spots may have nothing to deal (e.g. 72o vs a 3-bet): skip those.
  if (options.hands || options.pureOnly) {
    const dealable = spots.filter((s) => handWeights(s, mode, options).size > 0);
    if (dealable.length) spots = dealable;
    else if (options.hands) return deal(spots, mode, random, { ...options, hands: undefined });
  }
  const types = [...new Set(spots.map((s) => s.type))] as SpotType[];
  const type = types[Math.floor(random() * types.length)];
  const ofType = spots.filter((s) => s.type === type);
  const spot = ofType[Math.floor(random() * ofType.length)];
  return dealHand(spot, mode, random, options);
}
