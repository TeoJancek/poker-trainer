/**
 * Checkup mode: a stratified blind test (60 or 30 hands, no feedback until the end).
 * OWNER: Agent A. Pure functions — the store wires them to app state.
 *
 * STUB: createCheckupRun deals naively; Agent A replaces it with the stratified deal.
 */
import { dealCardsForHand, type HandClass, type RandomFn } from '../poker/cards';
import { deal } from '../poker/dealer';
import { CORE_SPOT_TYPES, SPOTS, SPOT_TYPES, type Spot, type SpotType } from '../poker/spots';
import { CHECKUP_LENGTH, type CheckupAnswer, type CheckupItem, type CheckupKind, type CheckupRun, type CheckupScope } from './types';

export function checkupSpotTypes(scope: CheckupScope): SpotType[] {
  return scope === 'core' ? [...CORE_SPOT_TYPES] : [...SPOT_TYPES];
}

/** False for trivial hands (AA, 72o in most spots): no realistic chance of a mistake. */
export function isCheckupCandidate(_spot: Spot, _hand: HandClass): boolean {
  return true;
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
): CheckupRun {
  const types = checkupSpotTypes(scope);
  const spots = SPOTS.filter((s) => types.includes(s.type));
  const items: CheckupItem[] = Array.from({ length: CHECKUP_LENGTH[kind] }, () => {
    const d = deal(spots, 'close', random);
    return { spotId: d.spot.id, hand: d.hand, cards: dealCardsForHand(d.hand, random) };
  });
  return { id, kind, scope, items, answers: [], startedAt: now, updatedAt: now };
}

export const isCheckupComplete = (run: CheckupRun): boolean => run.answers.length >= run.items.length;

/** The hand on screen (undefined once every hand is answered). */
export const currentCheckupItem = (run: CheckupRun): CheckupItem | undefined => run.items[run.answers.length];

/** Record the answer to the hand on screen (ignored once complete). */
export function answerCheckupRun(run: CheckupRun, answer: CheckupAnswer, now: number = Date.now()): CheckupRun {
  if (isCheckupComplete(run)) return run;
  return { ...run, answers: [...run.answers, answer], updatedAt: now };
}
