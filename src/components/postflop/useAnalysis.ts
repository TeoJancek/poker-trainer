/** React hooks over the coach's analysis (src/postflop/client.ts). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeScenario, cachedAnalysis } from '../../postflop/client';
import type { PostflopChoice, ScenarioAnalysis } from '../../postflop/types';

export interface AnalysisState {
  /** Undefined while the coach is still thinking (or when it failed). */
  analysis: ScenarioAnalysis | undefined;
  failed: boolean;
  retry: () => void;
}

/** The coach's analysis of a scenario. Starts as soon as the question is on screen, off the main thread. */
export function useAnalysis(scenarioId: string | undefined): AnalysisState {
  const [state, setState] = useState<{ id?: string; analysis?: ScenarioAnalysis; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  const ready = scenarioId === undefined ? undefined : state.id === scenarioId && state.analysis ? state.analysis : cachedAnalysis(scenarioId);
  const isReady = ready !== undefined;

  useEffect(() => {
    if (scenarioId === undefined || isReady) return;
    let live = true;
    analyzeScenario(scenarioId).then(
      (analysis) => live && setState({ id: scenarioId, analysis }),
      () => live && setState({ id: scenarioId, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [scenarioId, isReady, attempt]);

  const retry = useCallback(() => {
    setState({});
    setAttempt((n) => n + 1);
  }, []);

  return { analysis: ready, failed: !isReady && state.id === scenarioId && Boolean(state.failed), retry };
}

/**
 * Answering a postflop question whose analysis may still be running. The choice shows at once; `commit`
 * is called exactly once per deal, when the analysis is there to grade it (usually immediately).
 * `saved` is the stored choice of an already answered question.
 */
export function usePostflopAnswer({
  scenarioId,
  dealKey,
  saved,
  commit,
}: {
  scenarioId: string | undefined;
  dealKey: string | number;
  saved: PostflopChoice | undefined;
  commit: (analysis: ScenarioAnalysis, choice: PostflopChoice) => void;
}): AnalysisState & { choice: PostflopChoice | null; onAnswer: (choice: PostflopChoice) => void } {
  const state = useAnalysis(scenarioId);
  const { analysis } = state;
  const [pending, setPending] = useState<{ key: string | number; choice: PostflopChoice } | null>(null);
  const waiting = pending && pending.key === dealKey ? pending.choice : null;
  const committed = useRef<string | number | null>(null);

  const onAnswer = useCallback(
    (choice: PostflopChoice) => {
      if (saved !== undefined) return;
      setPending((p) => (p && p.key === dealKey ? p : { key: dealKey, choice }));
    },
    [saved, dealKey],
  );

  useEffect(() => {
    if (saved !== undefined || waiting === null || !analysis || committed.current === dealKey) return;
    committed.current = dealKey;
    commit(analysis, waiting);
  }, [saved, waiting, analysis, dealKey, commit]);

  return { ...state, choice: saved ?? waiting, onAnswer };
}
