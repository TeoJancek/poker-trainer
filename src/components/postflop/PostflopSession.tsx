/**
 * The endless postflop trainer: deal → decide → feedback → next. The session is saved per drill
 * (same idea as TrainerSession), so a reload or a detour comes back to the same question and score.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RESULT_SCORE } from '../../poker/grading';
import { dealScenario, postflopDrillLabel } from '../../postflop/drill';
import type { PostflopChoice, PostflopDrillConfig, PostflopSnapshot, ScenarioAnalysis } from '../../postflop/types';
import { getAppData, postflopRecord, savePostflopSession } from '../../state/store';
import { isWide } from '../HandQuestion';
import { PostflopQuestion } from './PostflopQuestion';
import { usePostflopAnswer } from './useAnalysis';

export const postflopSessionKey = (drill: PostflopDrillConfig): string => JSON.stringify(drill);

function dealNext(drill: PostflopDrillConfig, previous?: string): string {
  let id = dealScenario(drill);
  for (let i = 0; i < 3 && id === previous; i++) id = dealScenario(drill);
  return id;
}

export function PostflopSession({ drill, fourColor }: { drill: PostflopDrillConfig; fourColor: boolean }) {
  const key = useMemo(() => postflopSessionKey(drill), [drill]);
  const [snap, setSnap] = useState<PostflopSnapshot>(
    () => getAppData().postflop.sessions[key] ?? { key, scenarioId: dealNext(drill), hands: 0, score: 0, dealCount: 0, updatedAt: Date.now() },
  );

  // A brand-new session is saved once mounted (not during render).
  useEffect(() => {
    if (getAppData().postflop.sessions[snap.key] === undefined) savePostflopSession(snap);
  }, [snap]);

  const commit = useCallback(
    (analysis: ScenarioAnalysis, choice: PostflopChoice) => {
      if (snap.choice !== undefined) return;
      const record = postflopRecord(analysis, choice);
      if (!record) return;
      const next: PostflopSnapshot = {
        ...snap,
        choice,
        hands: snap.hands + 1,
        score: snap.score + RESULT_SCORE[record.result],
        updatedAt: Date.now(),
      };
      savePostflopSession(next, record); // answer + session saved together
      setSnap(next);
    },
    [snap],
  );

  const { analysis, choice, failed, retry, onAnswer } = usePostflopAnswer({
    scenarioId: snap.scenarioId,
    dealKey: snap.dealCount,
    saved: snap.choice,
    commit,
  });

  const onNext = useCallback(() => {
    const next: PostflopSnapshot = {
      ...snap,
      scenarioId: dealNext(drill, snap.scenarioId),
      choice: undefined,
      dealCount: snap.dealCount + 1,
      updatedAt: Date.now(),
    };
    savePostflopSession(next);
    setSnap(next);
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [snap, drill]);

  const accuracy = snap.hands ? Math.round((snap.score / snap.hands) * 100) : null;

  return (
    <PostflopQuestion
      scenarioId={snap.scenarioId}
      dealKey={snap.dealCount}
      choice={choice}
      analysis={analysis}
      failed={failed}
      onRetry={retry}
      onAnswer={onAnswer}
      onNext={onNext}
      nextLabel="Next hand"
      label={postflopDrillLabel(drill)}
      fourColor={fourColor}
      headerRight={
        <>
          <div className="eyebrow text-[11px] text-faint">Session</div>
          <div key={snap.hands} className="num animate-pop text-xl font-bold">
            {accuracy === null ? '—' : `${accuracy}%`}
          </div>
          <div className="text-caption tabular text-muted">
            {snap.hands} {snap.hands === 1 ? 'hand' : 'hands'}
          </div>
        </>
      }
    />
  );
}
