/**
 * One hand on the table: spot, cards, action buttons, feedback. A pure view — the caller owns the
 * state (TrainerSession for the endless trainer, the lesson quiz for hand questions).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionButtons, ACTION_KEYS } from './ActionBar';
import { FeedbackPanel, ResultBadge, type AnswerInfo } from './FeedbackPanel';
import { actionSound, useQuestionSounds } from '../sound/useSounds';
import { useIsFocusMode } from './focus';
import { SpotInfoSheet } from './Glossary';
import { ArrowRightIcon, CheckIcon, EyeOffIcon, InfoIcon, TargetIcon } from './icons';
import { PlayingCard } from './PlayingCard';
import { PokerTable } from './PokerTable';
import { isModalOpen, isOwnKey } from './Sheet';
import { KeepWords } from './table/KeepWords';
import { cx } from './theme';
import { Kbd } from './ui';
import { RESULT_META, IconBadge } from '../design/Badge';
import { Button } from '../design/Button';
import { ResultFeedback } from '../design/Feedback';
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
  /** Checkup: no feedback is ever shown — no result colours, animations or panel (the wide-screen placeholder says so). */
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
  const nextRef = useRef<HTMLButtonElement>(null);
  const answered = answer !== null;
  useQuestionSounds({ dealKey, action: answer && actionSound(answer.action), result: blind ? undefined : answer?.result });
  const focus = useIsFocusMode();

  // Focus "Next" once answered — without letting the browser scroll it into view (autoFocus did,
  // and on short landscape screens that pushed the cards half off the top).
  // Phones/portrait: then bring the feedback into view.
  const firstRender = useRef(true);
  useEffect(() => {
    if (answered) nextRef.current?.focus({ preventScroll: true });
    // (no scroll on mount: a resumed, already-answered hand should open at the top)
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (answered && !blind && !isWide()) {
      requestAnimationFrame(() =>
        feedbackRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        }),
      );
    }
  }, [answered, blind]);

  // Keyboard shortcuts: F / C / R / A to act, Space / Enter / N for next. Paused while a sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isModalOpen() || isOwnKey(e)) return;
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

  const showResult = answer !== null && !blind;
  // (a drill named after its only spot would just repeat the title)
  const isOwnLabel = label !== SPOT_TYPE_LABELS[spot.type] && label !== spot.title;
  // Sticky decision bar: sits on the phone tab bar, or on the screen edge when navigation is hidden (checkup).
  const stickyBottom = focus
    ? 'bottom-0 pb-[max(12px,env(safe-area-inset-bottom))]'
    : 'bottom-[calc(63px+env(safe-area-inset-bottom))] pb-3';

  return (
    <div className="trainer-grid pt-4 compact:pt-3 topnav:pt-6 short:pt-3">
      <div key={`head-${dealKey}`} className="[grid-area:head] flex animate-fade-in items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-caption font-semibold">
            {isOwnLabel && (
              <span className="inline-flex h-7 items-center rounded-full bg-mint-soft px-2.5 text-mint short:hidden">{label}</span>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label={`What is ${SPOT_TYPE_LABELS[spot.type]}?`}
              className={cx(
                'relative hit-44 inline-flex h-7 items-center gap-1 rounded-full px-2.5 transition-colors duration-150',
                isOwnLabel ? 'bg-surface-2 text-muted can-hover:hover:text-ink' : 'bg-mint-soft text-mint can-hover:hover:bg-mint/20',
              )}
            >
              {SPOT_TYPE_LABELS[spot.type]}
              <InfoIcon width={14} height={14} strokeWidth={2.2} />
            </button>
          </div>
          <h1 className="mt-2 line-clamp-2 text-[1.375rem] leading-tight font-bold tracking-[-0.02em] sm:text-2xl compact:mt-1.5 compact:text-[1.1875rem] short:mt-1 short:text-lg">
            <KeepWords text={spot.title} />
          </h1>
          <p className="mt-0.5 text-caption text-muted"><KeepWords text={describeAction(spot)} /></p>
        </div>
        <div className="shrink-0 text-right">{headerRight}</div>
      </div>

      <div
        key={`table-${dealKey}`}
        className="[grid-area:table] -mx-2 mt-1 animate-fade-in [--table-max-h:38vh] compact:[--table-max-h:29vh] sm:mx-0 wide:[--table-max-h:max(210px,min(46vh,calc(100dvh-550px)))] short:sticky short:top-14 short:mx-0 short:mt-0 short:[--table-max-h:calc(100dvh-72px)]"
      >
        <PokerTable spot={spot} />
      </div>

      <div className="[grid-area:cards] mt-3 sm:mt-4 compact:mt-2.5 short:mt-3">
        <div className="flex items-center justify-center gap-3 sm:gap-4" key={dealKey}>
          {cards.map((card, i) => (
            <PlayingCard key={`${dealKey}-${i}`} card={card} index={i} fourColor={fourColor} />
          ))}
        </div>
        <div className="mt-3 text-center text-caption font-semibold text-muted compact:mt-1.5 short:mt-2">
          You are <span className="text-mint">{spot.hero}</span> with <span className="text-ink tabular">{hand}</span>
        </div>
      </div>

      {/* Decision bar — sticky above the tab bar on phones (portrait) */}
      <div
        className={cx(
          '[grid-area:decide] sticky z-30 -mx-4 mt-4 border-t border-line/60 bg-bg/90 px-4 pt-3 compact:mt-2 compact:pt-2 backdrop-blur-xl backdrop-saturate-150',
          stickyBottom,
          'topnav:bottom-0 topnav:pb-[max(12px,env(safe-area-inset-bottom))] wide:static wide:mx-0 wide:border-0 wide:bg-transparent wide:px-0 wide:pt-1 wide:pb-0 wide:backdrop-blur-none short:static short:mx-0 short:mt-3 short:border-0 short:bg-transparent short:px-0 short:pt-0 short:pb-0 short:backdrop-blur-none',
        )}
      >
        {answer ? (
          <ResultFeedback result={showResult ? answer.result : null} trigger={dealKey} className="animate-fade-in rounded-tile">
            <div className="space-y-2.5">
              {showResult ? (
                <div className="flex items-center justify-between gap-2 wide:hidden">
                  <ResultBadge result={answer.result} compact />
                  <span className="truncate text-sm font-semibold text-muted tabular">{frequencyText(spot, answer.freqs)}</span>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-1.5 text-caption font-semibold text-muted">
                  <CheckIcon width={15} height={15} strokeWidth={2.4} className="text-mint" /> Answer saved
                </div>
              )}
              <Button
                variant="primary"
                size="lg"
                fullWidth
                ref={nextRef}
                onClick={onNext}
                className="h-16 text-[17px] font-bold sm:h-[68px] short:h-14"
                trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
              >
                {nextLabel}
                <Kbd>Space</Kbd>
              </Button>
            </div>
          </ResultFeedback>
        ) : (
          <div data-sound="own">
            <ActionButtons spot={spot} onAction={onAnswer} />
          </div>
        )}
      </div>

      {/* Feedback: right column (wide), below (portrait), under the decision (short landscape) */}
      <div ref={feedbackRef} className="[grid-area:feedback] mt-4 scroll-mt-4 wide:mt-0 short:scroll-mt-16">
        {showResult ? (
          <FeedbackPanel key={dealKey} spot={spot} hand={hand} answer={answer} simple={simple} remember={remember} />
        ) : (
          <div className="hidden min-h-[420px] flex-col items-center justify-center rounded-card border border-dashed border-line-strong/70 bg-surface/40 p-8 text-center wide:flex">
            <IconBadge icon={blind ? EyeOffIcon : TargetIcon} tone={blind ? 'neutral' : 'mint'} size="lg" />
            <p className="mt-4 text-heading">{blind ? (answer ? 'Answer saved' : 'What’s your play?') : 'What’s your play?'}</p>
            <p className="mt-1 max-w-xs text-caption text-muted">
              {blind
                ? 'No answers during the checkup — play it like a real hand. Your leak report comes at the end.'
                : 'Choose an action to see the correct frequencies, why, and the full range for this spot.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-caption text-muted [@media(hover:none)]:hidden">
              {spot.actions.map((a) => (
                <span key={a.kind} className="rounded-lg border border-line bg-surface-2 px-2 py-1">
                  <b className="text-ink">{ACTION_KEYS[a.kind]}</b> {a.label}
                </span>
              ))}
              {!blind && (
                <span className="rounded-lg border border-line bg-surface-2 px-2 py-1">
                  <b className="text-ink">Space</b> Next
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      {showResult && (
        <span className="sr-only" aria-live="polite">
          {RESULT_META[answer.result].label}
        </span>
      )}
      {infoOpen && <SpotInfoSheet type={spot.type} onClose={() => setInfoOpen(false)} />}
    </div>
  );
}
