/**
 * One training session: deal → decide → feedback → next. Used by the Trainer screen (endless)
 * and by lesson quizzes (fixed number of hands, then onComplete).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButtons, ACTION_KEYS } from './ActionBar';
import { FeedbackPanel, ResultBadge, type AnswerInfo } from './FeedbackPanel';
import { ArrowRightIcon, InfoIcon, TargetIcon } from './icons';
import { PlayingCard } from './PlayingCard';
import { PokerTable } from './PokerTable';
import { SpotInfoSheet } from './SpotInfoSheet';
import { Kbd } from './ui';
import { closeness, deal as dealRandom, type Deal, type DealingMode, type DealOptions } from '../poker/dealer';
import { drillLabel, spotsForDrill, type DrillConfig } from '../poker/drill';
import { frequencyText, grade, RESULT_SCORE, type Result } from '../poker/grading';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { describeAction, SPOT_TYPE_LABELS, type ActionKind, type Spot } from '../poker/spots';
import type { HandClass } from '../poker/cards';
import { getAppData, recordAnswer } from '../state/store';

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** True when the feedback is visible next to the table (wide or short-landscape layouts), so no auto-scroll is needed. */
const isWide = () =>
  typeof window !== 'undefined' &&
  window.matchMedia(
    '(min-width: 1024px) and (min-height: 521px), (min-width: 768px) and (orientation: landscape), (orientation: landscape) and (max-height: 520px)',
  ).matches;

function nextDeal(spots: Spot[], mode: DealingMode, options: DealOptions, previous?: Deal): Deal {
  let d = dealRandom(spots, mode, Math.random, options);
  // avoid showing the exact same spot + hand twice in a row
  for (let i = 0; i < 3 && previous && d.spot.id === previous.spot.id && d.hand === previous.hand; i++) {
    d = dealRandom(spots, mode, Math.random, options);
  }
  return d;
}

/** One answered hand of a session (used for the lesson quiz result). */
export interface SessionAnswer {
  spotId: string;
  hand: HandClass;
  action: ActionKind;
  result: Result;
}

export interface TrainerSessionProps {
  drill: DrillConfig;
  dealing: DealingMode;
  fourColor: boolean;
  /** Fixed number of hands (lesson quiz). Endless when omitted. */
  limit?: number;
  /** Saved with each answer, so lesson quiz hands show up in stats as such. */
  lessonId?: string;
  /** Called when the last of `limit` hands is done and the user taps "See result". */
  onComplete?: (answers: SessionAnswer[]) => void;
}

export function TrainerSession({ drill, dealing, fourColor, limit, lessonId, onComplete }: TrainerSessionProps) {
  const spots = useMemo(() => spotsForDrill(drill), [drill]);
  const dealOptions = useMemo<DealOptions>(() => ({ pureOnly: drill.pureOnly }), [drill.pureOnly]);
  const [current, setCurrent] = useState<Deal>(() => nextDeal(spots, dealing, dealOptions));
  const [dealCount, setDealCount] = useState(0);
  const [answer, setAnswer] = useState<AnswerInfo | null>(null);
  const [answers, setAnswers] = useState<SessionAnswer[]>([]);
  const [infoOpen, setInfoOpen] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const { spot, hand, cards } = current;
  const isLast = limit !== undefined && answers.length >= limit;

  const answerWith = useCallback(
    (action: ActionKind) => {
      if (answer || !spot.actions.some((a) => a.kind === action)) return;
      const freqs = getFrequencies(spot.id, hand);
      const result = grade(spot, freqs, action);
      const delta = ratingDelta(getAppData().rating, difficultyFor(closeness(spot, hand)), result);
      recordAnswer({
        id: newId(),
        ts: Date.now(),
        spotId: spot.id,
        spotType: spot.type,
        hero: spot.hero,
        villain: spot.villain,
        hand,
        action,
        result,
        ratingDelta: delta,
        ...(lessonId ? { source: 'lesson' as const, lessonId } : {}),
      });
      setAnswer({ action, result, freqs, ratingDelta: delta });
      setAnswers((list) => [...list, { spotId: spot.id, hand, action, result }]);
    },
    [answer, spot, hand, lessonId],
  );

  const next = useCallback(() => {
    if (isLast) {
      onComplete?.(answers);
      return;
    }
    setCurrent((prev) => nextDeal(spots, dealing, dealOptions, prev));
    setAnswer(null);
    setDealCount((n) => n + 1);
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [spots, dealing, dealOptions, isLast, onComplete, answers]);

  // Phones/portrait: bring the feedback into view after answering.
  useEffect(() => {
    if (answer && !isWide()) {
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [answer]);

  // Keyboard shortcuts: F / C / R / A to act, Space / Enter / N for next hand.
  useEffect(() => {
    if (infoOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toUpperCase();
      if (answer) {
        if (e.key === ' ' || e.key === 'Enter' || key === 'N') {
          e.preventDefault();
          next();
        }
        return;
      }
      if (e.key === ' ') e.preventDefault();
      // C is both Check and Call (a spot never offers both), so look among this spot's actions.
      const action = spot.actions.find((a) => ACTION_KEYS[a.kind] === key);
      if (action) answerWith(action.kind);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, answerWith, next, infoOpen, spot]);

  const score = answers.reduce((sum, a) => sum + RESULT_SCORE[a.result], 0);
  const accuracy = answers.length ? Math.round((score / answers.length) * 100) : null;
  const label = drillLabel(drill);
  const closeInfo = useCallback(() => setInfoOpen(false), []);

  return (
    <div className="trainer-grid pt-4 topnav:pt-6 short:pt-3">
      <div className="[grid-area:head] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {label !== SPOT_TYPE_LABELS[spot.type] && (
              <span className="rounded-full bg-mint/12 px-2.5 py-1 text-mint short:hidden">{label}</span>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label={`What is ${SPOT_TYPE_LABELS[spot.type]}?`}
              className={
                label !== SPOT_TYPE_LABELS[spot.type]
                  ? 'inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-muted transition hover:text-ink'
                  : 'inline-flex items-center gap-1 rounded-full bg-mint/12 px-2.5 py-1 text-mint transition hover:bg-mint/20'
              }
            >
              {SPOT_TYPE_LABELS[spot.type]}
              <InfoIcon width={14} height={14} strokeWidth={2.2} />
            </button>
          </div>
          <h1 className="mt-2 truncate text-xl font-bold tracking-tight sm:text-2xl short:mt-0 short:text-lg">{spot.title}</h1>
          <p className="text-sm text-muted">{describeAction(spot)}</p>
        </div>
        {limit !== undefined ? (
          <div className="shrink-0 text-right">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Hand</div>
            <div className="text-lg font-bold tabular-nums">
              {Math.min(answers.length + (answer ? 0 : 1), limit)}/{limit}
            </div>
            <QuizDots answers={answers} limit={limit} />
          </div>
        ) : (
          <div className="shrink-0 text-right">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Session</div>
            <div className="text-lg font-bold tabular-nums">{accuracy === null ? '—' : `${accuracy}%`}</div>
            <div className="text-xs tabular-nums text-muted">{answers.length} hands</div>
          </div>
        )}
      </div>

      <div className="[grid-area:table] -mx-2 mt-1 [--table-max-h:38vh] sm:mx-0 wide:[--table-max-h:46vh] short:sticky short:top-14 short:mx-0 short:mt-0 short:[--table-max-h:calc(100dvh-72px)]">
        <PokerTable spot={spot} />
      </div>

      <div className="[grid-area:cards] mt-2 short:mt-3">
        <div className="flex items-center justify-center gap-3 sm:gap-4" key={dealCount}>
          {cards.map((card, i) => (
            <PlayingCard key={`${dealCount}-${i}`} card={card} index={i} fourColor={fourColor} />
          ))}
        </div>
        <div className="mt-3 text-center text-sm font-semibold text-muted short:mt-2">
          You are <span className="text-mint">{spot.hero}</span> with <span className="text-ink">{hand}</span>
        </div>
      </div>

      {/* Decision bar — sticky above the tab bar on phones (portrait) */}
      <div className="[grid-area:decide] sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 -mx-4 mt-4 border-t border-line/60 bg-bg/90 px-4 pt-3 pb-3 backdrop-blur-xl topnav:bottom-0 topnav:pb-[max(12px,env(safe-area-inset-bottom))] wide:static wide:mx-0 wide:border-0 wide:bg-transparent wide:px-0 wide:pt-1 wide:backdrop-blur-none short:static short:mx-0 short:mt-3 short:border-0 short:bg-transparent short:px-0 short:pt-0 short:backdrop-blur-none">
        {answer ? (
          <div className="animate-fade space-y-2.5">
            <div className="flex items-center justify-between gap-2 wide:hidden">
              <ResultBadge result={answer.result} compact />
              <span className="truncate text-sm font-semibold text-muted">{frequencyText(spot, answer.freqs)}</span>
            </div>
            <button
              type="button"
              onClick={next}
              autoFocus
              className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-mint text-[17px] font-bold text-mint-ink shadow-[0_10px_30px_-12px] shadow-mint/60 transition hover:bg-mint-strong active:scale-[0.99] sm:h-[68px] short:h-14"
            >
              {isLast ? 'See result' : 'Next hand'} <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
              <Kbd>Space</Kbd>
            </button>
          </div>
        ) : (
          <ActionButtons spot={spot} onAction={answerWith} />
        )}
      </div>

      {/* Feedback: right column (wide), below (portrait), under the decision (short landscape) */}
      <div ref={feedbackRef} className="[grid-area:feedback] mt-4 scroll-mt-4 wide:mt-0 short:scroll-mt-16">
        {answer ? (
          <FeedbackPanel key={dealCount} spot={spot} hand={hand} answer={answer} simple={drill.simple} />
        ) : (
          <div className="hidden min-h-[420px] flex-col items-center justify-center rounded-3xl border border-dashed border-line p-8 text-center wide:flex">
            <TargetIcon width={40} height={40} className="text-faint" />
            <p className="mt-4 text-lg font-semibold">What’s your play?</p>
            <p className="mt-1 max-w-xs text-sm text-muted">
              Choose an action to see the correct frequencies, why, and the full range for this spot.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs text-muted [@media(hover:none)]:hidden">
              {spot.actions.map((a) => (
                <span key={a.kind} className="rounded-lg border border-line px-2 py-1">
                  <b className="text-ink">{ACTION_KEYS[a.kind]}</b> {a.label}
                </span>
              ))}
              <span className="rounded-lg border border-line px-2 py-1">
                <b className="text-ink">Space</b> Next
              </span>
            </div>
          </div>
        )}
      </div>
      {answer && <span className="sr-only" aria-live="polite">{answer.result}</span>}
      {infoOpen && <SpotInfoSheet type={spot.type} onClose={closeInfo} />}
    </div>
  );
}

const DOT_COLOR: Record<Result, string> = { correct: 'bg-good', mixed: 'bg-warn', mistake: 'bg-bad' };

function QuizDots({ answers, limit }: { answers: SessionAnswer[]; limit: number }) {
  return (
    <div className="mt-1 flex justify-end gap-1" aria-hidden>
      {Array.from({ length: limit }, (_, i) => (
        <span key={i} className={`size-2 rounded-full ${answers[i] ? DOT_COLOR[answers[i].result] : 'bg-surface-3'}`} />
      ))}
    </div>
  );
}
