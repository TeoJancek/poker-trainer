/**
 * The endless trainer: deal → decide → feedback → next. The session (hand on screen, whether it was
 * answered, the running score) is saved per drill, so visiting Ranges or the Glossary — or reloading —
 * picks up exactly where you left off.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AnswerInfo } from './FeedbackPanel';
import { HandQuestion, isWide } from './HandQuestion';
import { closeness, deal as dealRandom, type DealingMode, type DealOptions } from '../poker/dealer';
import { drillLabel, spotsForDrill, type DrillConfig } from '../poker/drill';
import { grade, RESULT_SCORE } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { getSpot, type ActionKind, type Spot } from '../poker/spots';
import { getAppData, saveTrainerSession } from '../state/store';
import type { TrainerSnapshot } from '../state/types';

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Deal the next hand of a session (avoiding the exact same spot + hand twice in a row). */
function dealInto(prev: TrainerSnapshot, spots: Spot[], mode: DealingMode, options: DealOptions): TrainerSnapshot {
  let d = dealRandom(spots, mode, Math.random, options);
  for (let i = 0; i < 3 && d.spot.id === prev.spotId && d.hand === prev.hand; i++) d = dealRandom(spots, mode, Math.random, options);
  return { ...prev, spotId: d.spot.id, hand: d.hand, cards: d.cards, answer: undefined, dealCount: prev.dealCount + 1, updatedAt: Date.now() };
}

function freshSession(key: string, spots: Spot[], mode: DealingMode, options: DealOptions): TrainerSnapshot {
  const d = dealRandom(spots, mode, Math.random, options);
  return { key, spotId: d.spot.id, hand: d.hand, cards: d.cards, hands: 0, score: 0, dealCount: 0, updatedAt: Date.now() };
}

/** A saved session for this drill, if it still fits (its spot is part of the drill). */
function resumable(key: string, spots: Spot[]): TrainerSnapshot | undefined {
  const saved = getAppData().trainer[key];
  return saved && spots.some((s) => s.id === saved.spotId) ? saved : undefined;
}

export interface TrainerSessionProps {
  drill: DrillConfig;
  dealing: DealingMode;
  fourColor: boolean;
}

export function TrainerSession({ drill, dealing, fourColor }: TrainerSessionProps) {
  const key = useMemo(() => JSON.stringify(drill), [drill]);
  const spots = useMemo(() => spotsForDrill(drill), [drill]);
  const dealOptions = useMemo<DealOptions>(() => ({ pureOnly: drill.pureOnly }), [drill.pureOnly]);

  const [snap, setSnap] = useState<TrainerSnapshot>(() => resumable(key, spots) ?? freshSession(key, spots, dealing, dealOptions));

  // A brand-new session is saved once mounted (not during render).
  useEffect(() => {
    if (getAppData().trainer[snap.key] === undefined) saveTrainerSession(snap);
  }, [snap]);

  const spot = getSpot(snap.spotId)!;
  const answer: AnswerInfo | null = useMemo(() => {
    if (!snap.answer) return null;
    const freqs = getFrequencies(snap.spotId, snap.hand);
    return { ...snap.answer, freqs, result: grade(spot, freqs, snap.answer.action) };
  }, [snap, spot]);

  const onAnswer = useCallback(
    (action: ActionKind) => {
      if (snap.answer || !spot.actions.some((a) => a.kind === action)) return;
      const freqs = getFrequencies(spot.id, snap.hand);
      const result = grade(spot, freqs, action);
      const delta = ratingDelta(getAppData().rating, difficultyFor(closeness(spot, snap.hand)), result);
      const record: HistoryRecord = {
        id: newId(),
        ts: Date.now(),
        spotId: spot.id,
        spotType: spot.type,
        hero: spot.hero,
        villain: spot.villain,
        hand: snap.hand,
        action,
        result,
        ratingDelta: delta,
      };
      const next: TrainerSnapshot = {
        ...snap,
        answer: { action, ratingDelta: delta },
        hands: snap.hands + 1,
        score: snap.score + RESULT_SCORE[result],
        updatedAt: Date.now(),
      };
      saveTrainerSession(next, record); // answer + session saved together
      setSnap(next);
    },
    [snap, spot],
  );

  const onNext = useCallback(() => {
    const next = dealInto(snap, spots, dealing, dealOptions);
    saveTrainerSession(next);
    setSnap(next);
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [snap, spots, dealing, dealOptions]);

  const accuracy = snap.hands ? Math.round((snap.score / snap.hands) * 100) : null;

  return (
    <HandQuestion
      spot={spot}
      hand={snap.hand}
      cards={snap.cards}
      dealKey={snap.dealCount}
      answer={answer}
      onAnswer={onAnswer}
      onNext={onNext}
      nextLabel="Next hand"
      label={drillLabel(drill)}
      fourColor={fourColor}
      simple={drill.simple}
      headerRight={
        <>
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Session</div>
          <div className="text-lg font-bold tabular-nums">{accuracy === null ? '—' : `${accuracy}%`}</div>
          <div className="text-xs tabular-nums text-muted">
            {snap.hands} {snap.hands === 1 ? 'hand' : 'hands'}
          </div>
        </>
      }
    />
  );
}
