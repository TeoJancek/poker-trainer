/** Postflop hands inside the review deck and the Daily Drill. Pure functions. */
import { dealScenario } from '../postflop/drill';
import { analyzePostflopLeaks, summarizePostflop } from '../postflop/leaks';
import { idToCard, isScenarioId, parseScenario, scenarioHand, scenarioTitle } from '../postflop/scenario';
import { POSTFLOP_DRILLS, type PostflopDrillConfig, type PostflopRecord } from '../postflop/types';
import { POSTFLOP_DRILL_LABELS } from '../postflop/drill';
import type { Card, HandClass, RandomFn } from '../poker/cards';
import { getSpot } from '../poker/spots';

/** The Daily Drill only mixes in postflop hands once you've answered this many. */
export const DAILY_POSTFLOP_MIN = 10;
export const DAILY_POSTFLOP_LEAKS = 2;

export interface PostflopHand {
  spotId: string;
  hand: HandClass;
  cards: [Card, Card];
}

/** A scenario as a deck hand (always the same cards: they are part of the question). */
export function postflopHand(id: string): PostflopHand | undefined {
  const s = parseScenario(id);
  return s && { spotId: id, hand: scenarioHand(id), cards: [idToCard(s.hole[0]), idToCard(s.hole[1])] };
}

/** "BTN vs CO open" or "BTN vs BB · turn". */
export function spotTitle(spotId: string): string {
  const spot = getSpot(spotId);
  if (spot) return spot.title;
  return isScenarioId(spotId) ? scenarioTitle(parseScenario(spotId)!) : spotId;
}

export interface PostflopFocus {
  origin: 'leak' | 'weak';
  drill: PostflopDrillConfig;
  target: string;
  leakId?: string;
}

/** What the Daily Drill should practise after the flop: your leaks, or else your weakest drill. */
export function postflopFocus(records: readonly PostflopRecord[], now: number): PostflopFocus[] {
  if (records.length < DAILY_POSTFLOP_MIN) return [];
  const leaks = analyzePostflopLeaks(records, now).slice(0, DAILY_POSTFLOP_LEAKS);
  if (leaks.length) return leaks.map((l) => ({ origin: 'leak', drill: l.drill, target: l.title, leakId: l.id }));
  const { byDrill } = summarizePostflop(records);
  const drill = POSTFLOP_DRILLS.filter((d) => byDrill[d].total > 0).sort((a, b) => byDrill[a].accuracy - byDrill[b].accuracy)[0];
  return drill ? [{ origin: 'weak', drill: { drills: [drill], matchups: [] }, target: `Postflop: ${POSTFLOP_DRILL_LABELS[drill]}` }] : [];
}

export const dealPostflop = (drill: PostflopDrillConfig, random: RandomFn): PostflopHand => postflopHand(dealScenario(drill, random))!;
