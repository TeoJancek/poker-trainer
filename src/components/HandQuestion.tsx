/**
 * One hand on the table: spot, cards, action buttons, feedback. A pure view — the caller owns the
 * state (TrainerSession for the endless trainer, the lesson quiz for hand questions).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionButtons, ACTION_KEYS } from './ActionBar';
import { FeedbackPanel, ResultBadge, type AnswerInfo } from './FeedbackPanel';
import { SpotInfoSheet } from './Glossary';
import { ArrowRightIcon, InfoIcon, TargetIcon } from './icons';
import { PlayingCard } from './PlayingCard';
import { PokerTable } from './PokerTable';
import { isModalOpen } from './Sheet';
import { Kbd } from './ui';
import type { Card, HandClass } from '../poker/cards';
import { frequencyText } from '../poker/grading';
import { describeAction, SPOT_TYPE_LABELS, type ActionKind, type Spot } from '../poker/spots';

/** True when the feedback is visible next to the table (wide or short-landscape layouts), so no auto-scroll is needed. */
export const isWide = () =>
  typeof window !== 'undefined' &&
  window.matchMedia(
    '(min-width: 1024px) and (min-height: 521px), (min-width: 768px) and (orientation: landscape), (orientation: landscape) and (max-height: 520px)',
  ).matches;

export interface HandQuestionProps {
  spot: Spot;
  hand: HandClass;
  cards: [Card, Card];
  /** Changes with every new hand (restarts the deal animation). */
  dealKey: string | number;
  answer: AnswerInfo | null;
  onAnswer: (action: ActionKind) => void;
  onNext: () => void;
  nextLabel: string;
  /** Drill or lesson name shown as a chip (hidden when it equals the spot type). */
  label: string;
  /** Top-right: session score, or "Question 2/5" in quizzes. */
  headerRight: ReactNode;
  fourColor: boolean;
  /** Beginner-friendly explanation. */
  simple?: boolean;
  /** Lesson quizzes: "Remember from the lesson: …" line in the feedback. */
  remember?: string;
  /** Checkup: no feedback is ever shown (the wide-screen placeholder says so). */
  blind?: boolean;
}

export function HandQuestion({
  spot,
  hand,
  cards,
  dealKey,
  answer,
  onAnswer,
  onNext,
  nextLabel,
  label,
  headerRight,
  fourColor,
  simple,
  remember,
  blind,
}: HandQuestionProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const answered = answer !== null;

  // Phones/portrait: bring the feedback into view after answering.
  const firstRender = useRef(true);
  useEffect(() => {
    // (not on mount: a resumed, already-answered hand should open at the top)
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (answered && !isWide()) {
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [answered]);

  // Keyboard shortcuts: F / C / R / A to act, Space / Enter / N for next. Paused while a sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isModalOpen()) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toUpperCase();
      if (answered) {
        if (e.key === ' ' || e.key === 'Enter' || key === 'N') {
          e.preventDefault();
          onNext();
        }
        return;
      }
      if (e.key === ' ') e.preventDefault();
      // C is both Check and Call (a spot never offers both), so look among this spot's actions.
      const action = spot.actions.find((a) => ACTION_KEYS[a.kind] === key);
      if (action) onAnswer(action.kind);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answered, onAnswer, onNext, spot]);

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
        <div className="shrink-0 text-right">{headerRight}</div>
      </div>

      <div className="[grid-area:table] -mx-2 mt-1 [--table-max-h:38vh] sm:mx-0 wide:[--table-max-h:46vh] short:sticky short:top-14 short:mx-0 short:mt-0 short:[--table-max-h:calc(100dvh-72px)]">
        <PokerTable spot={spot} />
      </div>

      <div className="[grid-area:cards] mt-2 short:mt-3">
        <div className="flex items-center justify-center gap-3 sm:gap-4" key={dealKey}>
          {cards.map((card, i) => (
            <PlayingCard key={`${dealKey}-${i}`} card={card} index={i} fourColor={fourColor} />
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
              onClick={onNext}
              autoFocus
              className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-mint text-[17px] font-bold text-mint-ink shadow-[0_10px_30px_-12px] shadow-mint/60 transition hover:bg-mint-strong active:scale-[0.99] sm:h-[68px] short:h-14"
            >
              {nextLabel} <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
              <Kbd>Space</Kbd>
            </button>
          </div>
        ) : (
          <ActionButtons spot={spot} onAction={onAnswer} />
        )}
      </div>

      {/* Feedback: right column (wide), below (portrait), under the decision (short landscape) */}
      <div ref={feedbackRef} className="[grid-area:feedback] mt-4 scroll-mt-4 wide:mt-0 short:scroll-mt-16">
        {answer ? (
          <FeedbackPanel key={dealKey} spot={spot} hand={hand} answer={answer} simple={simple} remember={remember} />
        ) : (
          <div className="hidden min-h-[420px] flex-col items-center justify-center rounded-3xl border border-dashed border-line p-8 text-center wide:flex">
            <TargetIcon width={40} height={40} className="text-faint" />
            <p className="mt-4 text-lg font-semibold">What’s your play?</p>
            <p className="mt-1 max-w-xs text-sm text-muted">
              {blind
                ? 'No answers during the checkup — play it like a real hand. Your leak report comes at the end.'
                : 'Choose an action to see the correct frequencies, why, and the full range for this spot.'}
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
      {infoOpen && <SpotInfoSheet type={spot.type} onClose={() => setInfoOpen(false)} />}
    </div>
  );
}
