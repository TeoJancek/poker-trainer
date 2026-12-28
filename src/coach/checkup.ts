/**
 * Checkup mode: a stratified blind test (60 or 30 hands, no feedback until the end).
 * OWNER: Agent A. Pure functions — the store wires them to app state.
 *
 * How a checkup is dealt (createCheckupRun):
 *  1. Spot types: the N hands are split as evenly as possible across the scope's spot types
 *     (core = RFI, vs Open, BB Defense, vs 3-bet; all = every type; a short stack: every type of that depth). The remainder goes to random types.
 *  2. Positions: within a type, its hands are split evenly across hero positions, then across that
 *     position's spots (e.g. vs Open on the BTN: vs UTG / HJ / CO). Remainders again go to random picks.
 *  3. Hand groups: slots are filled in random order; each slot takes the hand group that has the
 *     fewest hands so far in the whole run (among groups with an unused candidate in that spot),
 *     then a candidate hand of that group weighted by combos × closeness (× entry frequency).
 *  4. Candidates skip trivial hands (see isCheckupCandidate) and, vs a 3-bet / 4-bet, hands hero
 *     wouldn't have opened / 3-bet. No spot+hand repeats; the final order is shuffled and the same
 *     spot is not dealt twice in a row where avoidable.
 * Every random choice comes from `random`, so a seeded generator gives the same checkup.
 */
import { ALL_HANDS, dealCardsForHand, gridPosition, handAt, type HandClass, type RandomFn } from '../poker/cards';
import { handWeights, weightedPick } from '../poker/dealer';
import { POSITIONS } from '../poker/positions';
import { getRange, type ActionFrequencies } from '../poker/ranges';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { CORE_SPOT_TYPES, entryRangeSpotId, spotTypesAt, spotsAt, type ActionKind, type Spot, type SpotType } from '../poker/spots';
import { CHECKUP_PURE_FREQ, CHECKUP_TRIVIAL_RADIUS } from './config';
import { handGroup } from './handGroups';
import {
  CHECKUP_LENGTH,
  HAND_GROUPS,
  type CheckupAnswer,
  type CheckupItem,
  type CheckupKind,
  type CheckupRun,
  type CheckupScope,
  type HandGroup,
} from './types';

/** With a short stack there are only a few types, so a checkup always covers them all. */
export function checkupSpotTypes(scope: CheckupScope, stack: Depth = DEFAULT_DEPTH): SpotType[] {
  return scope === 'core' && stack === DEFAULT_DEPTH ? [...CORE_SPOT_TYPES] : spotTypesAt(stack);
}

/** The highest-frequency action among the spot's options (ties → the first in the spot's order). */
function mainAction(spot: Spot, freqs: ActionFrequencies): ActionKind {
  let best = spot.actions[0].kind;
  for (const a of spot.actions) if (freqs[a.kind] > freqs[best]) best = a.kind;
  return best;
}

const candidateCache = new Map<string, HandClass[]>();

/**
 * False for trivial hands (AA, 72o in most spots): no realistic chance of a mistake.
 * A hand is trivial when its main action is pure (≥ CHECKUP_PURE_FREQ %) AND every hand within
 * CHECKUP_TRIVIAL_RADIUS grid cells (Chebyshev distance, i.e. the 5×5 block around it) has the
 * same main action. Mixed hands and hands near a range edge are candidates.
 * In vs-3-bet / vs-4-bet spots a hand must also be in hero's entry range (opened / 3-bet > 0%).
 */
export function isCheckupCandidate(spot: Spot, hand: HandClass): boolean {
  const entryId = entryRangeSpotId(spot);
  if (entryId && !(getRange(entryId)[hand].raise > 0)) return false;
  const range = getRange(spot.id);
  const freqs = range[hand];
  const max = Math.max(...spot.actions.map((a) => freqs[a.kind]));
  if (max < CHECKUP_PURE_FREQ) return true;
  const main = mainAction(spot, freqs);
  const { row, col } = gridPosition(hand);
  const R = CHECKUP_TRIVIAL_RADIUS;
  for (let r = row - R; r <= row + R; r++) {
    for (let c = col - R; c <= col + R; c++) {
      if (r < 0 || r > 12 || c < 0 || c > 12 || (r === row && c === col)) continue;
      if (mainAction(spot, range[handAt(r, c)]) !== main) return true;
    }
  }
  return false;
}

/** All candidate hands of a spot (cached: ranges are static). */
export function checkupCandidates(spot: Spot): HandClass[] {
  let list = candidateCache.get(spot.id);
  if (!list) {
    list = ALL_HANDS.filter((h) => isCheckupCandidate(spot, h));
    candidateCache.set(spot.id, list);
  }
  return list;
}

function shuffle<T>(items: readonly T[], random: RandomFn): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Split n into `buckets.length` near-equal parts; the remainder goes to randomly chosen buckets. */
function splitEvenly<T>(n: number, buckets: readonly T[], random: RandomFn): Map<T, number> {
  const out = new Map<T, number>();
  if (buckets.length === 0) return out;
  const base = Math.floor(n / buckets.length);
  const extra = new Set(shuffle(buckets, random).slice(0, n % buckets.length));
  for (const b of buckets) out.set(b, base + (extra.has(b) ? 1 : 0));
  return out;
}

/** Step 1 + 2: the list of spots to deal (one entry per hand). */
function spotSlots(spots: readonly Spot[], types: readonly SpotType[], n: number, random: RandomFn): Spot[] {
  const slots: Spot[] = [];
  const perType = splitEvenly(n, types, random);
  for (const type of types) {
    const ofType = spots.filter((s) => s.type === type && checkupCandidates(s).length > 0);
    const heroes = POSITIONS.filter((p) => ofType.some((s) => s.hero === p));
    const perHero = splitEvenly(perType.get(type) ?? 0, heroes, random);
    for (const hero of heroes) {
      const ofHero = ofType.filter((s) => s.hero === hero);
      const perSpot = splitEvenly(perHero.get(hero) ?? 0, ofHero, random);
      for (const spot of ofHero) for (let i = 0; i < (perSpot.get(spot) ?? 0); i++) slots.push(spot);
    }
  }
  return slots;
}

/**
 * Re-order so the same spot never comes twice in a row where avoidable: walk the shuffled list and
 * take the first remaining item whose spot differs from the previous one — unless one spot holds
 * more than half of what's left, then that spot goes next (otherwise it would clump at the end).
 */
function spreadSpots(items: readonly CheckupItem[]): CheckupItem[] {
  const left = [...items];
  const out: CheckupItem[] = [];
  while (left.length) {
    const prev = out[out.length - 1]?.spotId;
    const counts = new Map<string, number>();
    for (const x of left) counts.set(x.spotId, (counts.get(x.spotId) ?? 0) + 1);
    const crowded = [...counts].find(([id, n]) => id !== prev && 2 * n > left.length);
    let idx = crowded ? left.findIndex((x) => x.spotId === crowded[0]) : left.findIndex((x) => x.spotId !== prev);
    if (idx < 0) idx = 0;
    out.push(left.splice(idx, 1)[0]);
  }
  return out;
}

/**
 * Deal a fresh checkup: an even spread across spot types and positions (spots), and within them
 * across hand groups, skipping trivial hands. Deterministic for a given `random`.
 */
export function createCheckupRun(
  kind: CheckupKind,
  scope: CheckupScope,
  random: RandomFn = Math.random,
  now: number = Date.now(),
  id: string = `checkup-${now}`,
  stack: Depth = DEFAULT_DEPTH,
): CheckupRun {
  const types = checkupSpotTypes(scope, stack);
  const spots = spotsAt(stack);
  const slots = shuffle(spotSlots(spots, types, CHECKUP_LENGTH[kind], random), random);
  const groupCount = new Map<HandGroup, number>(HAND_GROUPS.map((g) => [g, 0]));
  const used = new Set<string>();
  const picked: { spot: Spot; hand: HandClass }[] = [];

  const remaining = (spot: Spot) => checkupCandidates(spot).filter((h) => !used.has(`${spot.id}|${h}`));

  for (const slot of slots) {
    let spot = slot;
    let free = remaining(spot);
    if (free.length === 0) {
      // Spot exhausted (only possible with very small ranges): use another spot of the same type.
      const alt = spots.filter((s) => s.type === slot.type && remaining(s).length > 0);
      if (alt.length === 0) continue;
      spot = alt[Math.floor(random() * alt.length)];
      free = remaining(spot);
    }
    // Step 3: the least-dealt hand group that this spot can still offer.
    const groups = HAND_GROUPS.filter((g) => free.some((h) => handGroup(h) === g));
    const fewest = Math.min(...groups.map((g) => groupCount.get(g) ?? 0));
    const tied = groups.filter((g) => groupCount.get(g) === fewest);
    const group = tied[Math.floor(random() * tied.length)];
    const inGroup = free.filter((h) => handGroup(h) === group);
    const weights = handWeights(spot, 'close', { hands: inGroup });
    const hand = weights.size > 0 ? weightedPick(weights, random) : inGroup[Math.floor(random() * inGroup.length)];
    used.add(`${spot.id}|${hand}`);
    groupCount.set(group, (groupCount.get(group) ?? 0) + 1);
    picked.push({ spot, hand });
  }

  const items: CheckupItem[] = shuffle(picked, random).map(({ spot, hand }) => ({
    spotId: spot.id,
    hand,
    cards: dealCardsForHand(hand, random),
  }));
  return { id, kind, scope, ...(stack === DEFAULT_DEPTH ? {} : { stack }), items: spreadSpots(items), answers: [], startedAt: now, updatedAt: now };
}

export const isCheckupComplete = (run: CheckupRun): boolean => run.answers.length >= run.items.length;

/** The hand on screen (undefined once every hand is answered). */
export const currentCheckupItem = (run: CheckupRun): CheckupItem | undefined => run.items[run.answers.length];

/** Record the answer to the hand on screen (ignored once complete). */
export function answerCheckupRun(run: CheckupRun, answer: CheckupAnswer, now: number = Date.now()): CheckupRun {
  if (isCheckupComplete(run)) return run;
  return { ...run, answers: [...run.answers, answer], updatedAt: now };
}
