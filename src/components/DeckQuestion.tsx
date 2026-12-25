/** The hand on screen in a review session or the Daily Drill: a preflop spot or a postflop question. */
import { useCallback, useMemo, type ReactNode } from 'react';
import type { DeckItem, DeckRun } from '../coach/types';
import { getFrequencies } from '../poker/ranges';
import { getSpot, type ActionKind } from '../poker/spots';
import { isScenarioId } from '../postflop/scenario';
import type { PostflopChoice, ScenarioAnalysis } from '../postflop/types';
import { answerDeck, answerPostflopDeck } from '../state/store';
import type { AnswerInfo } from './FeedbackPanel';
import { HandQuestion } from './HandQuestion';
import { PostflopQuestion } from './postflop/PostflopQuestion';
import { usePostflopAnswer } from './postflop/useAnalysis';

interface Props {
  run: DeckRun;
  item: DeckItem;
  onNext: () => void;
  nextLabel: string;
  label: string;
  headerRight: ReactNode;
  fourColor: boolean;
}

export const canShowItem = (item: DeckItem | undefined): item is DeckItem => item !== undefined && (getSpot(item.spotId) !== undefined || isScenarioId(item.spotId));

export function DeckQuestion(props: Props) {
  return isScenarioId(props.item.spotId) ? <PostflopItem {...props} /> : <PreflopItem {...props} />;
}

function PreflopItem({ run, item, ...view }: Props) {
  const current = run.answers[run.position];
  const answer = useMemo<AnswerInfo | null>(
    () => (current ? { action: current.action, result: current.result, ratingDelta: current.ratingDelta, freqs: getFrequencies(item.spotId, item.hand) } : null),
    [item, current],
  );
  const onAnswer = useCallback((action: ActionKind) => answerDeck(run.kind, action), [run.kind]);
  return <HandQuestion spot={getSpot(item.spotId)!} hand={item.hand} cards={item.cards} dealKey={`${run.id}-${run.position}`} answer={answer} onAnswer={onAnswer} {...view} />;
}

function PostflopItem({ run, item, ...view }: Props) {
  const dealKey = `${run.id}-${run.position}`;
  const commit = useCallback((analysis: ScenarioAnalysis, choice: PostflopChoice) => answerPostflopDeck(run.kind, analysis, choice), [run.kind]);
  const { analysis, choice, failed, retry, onAnswer } = usePostflopAnswer({ scenarioId: item.spotId, dealKey, saved: run.answers[run.position]?.choice, commit });
  return <PostflopQuestion scenarioId={item.spotId} dealKey={dealKey} choice={choice} analysis={analysis} failed={failed} onRetry={retry} onAnswer={onAnswer} {...view} />;
}
