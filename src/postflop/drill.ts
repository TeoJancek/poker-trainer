/** Postflop drills: what to deal, link parameters and labels. */
import type { RandomFn } from '../poker/cards';
import type { PostflopDrillConfig } from './types';

/** Deal a realistic question for a drill (hands from both preflop ranges, sensible earlier action). Returns a scenario id. */
export function dealScenario(_drill: PostflopDrillConfig, _random: RandomFn = Math.random): string {
  throw new Error('Not implemented');
}

/** #/postflop?… ⇄ drill config. Unknown values are ignored; no parameters = everything. */
export function postflopDrillFromParams(_params: URLSearchParams): PostflopDrillConfig {
  return { drills: [], matchups: [] };
}

export function postflopDrillToParams(_drill: PostflopDrillConfig): Record<string, string> {
  return {};
}

export function postflopDrillLabel(_drill: PostflopDrillConfig): string {
  return 'Mixed';
}
