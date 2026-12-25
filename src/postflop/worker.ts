/** Web Worker around `analyze`, so a question never blocks the screen. Talks only to client.ts. */
import { analyze } from './analyze';
import type { ScenarioAnalysis } from './types';

export interface WorkerRequest {
  scenarioId: string;
}
export type WorkerResponse = { scenarioId: string; analysis: ScenarioAnalysis } | { scenarioId: string; error: string };

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { scenarioId } = event.data;
  let response: WorkerResponse;
  try {
    response = { scenarioId, analysis: analyze(scenarioId) };
  } catch (error) {
    response = { scenarioId, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
