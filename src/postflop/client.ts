/** Runs the coach analysis in a Web Worker, with results cached per scenario. */
import type { ScenarioAnalysis } from './types';

/** The coach's analysis of a scenario. Rejects only for an invalid id. */
export function analyzeScenario(scenarioId: string): Promise<ScenarioAnalysis> {
  return Promise.reject(new Error(`Not implemented: ${scenarioId}`));
}

/** The analysis if it's already cached (so a revisited question renders without a loading state). */
export function cachedAnalysis(_scenarioId: string): ScenarioAnalysis | undefined {
  return undefined;
}
