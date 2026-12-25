/**
 * One postflop decision: board, pot, stacks, your cards, the action so far, the buttons and the feedback.
 * A pure view, the postflop analogue of HandQuestion: the caller owns the state (the trainer, lesson
 * quizzes, review sessions and the Daily Drill). Pair it with usePostflopAnswer for the coach's analysis.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, IconBadge, ResultFeedback, Skeleton, SkeletonText, Spinner } from '../../design';
import { POSTFLOP_DRILL_TERMS, getTerm } from '../../learn/glossary';
import { classify } from '../../poker/cards';
import { idToCard, parseScenario, situationOf } from '../../postflop/scenario';
import { POSTFLOP_RESULT_LABELS, type PostflopChoice, type PostflopScenario, type ScenarioAnalysis } from '../../postflop/types';
import { actionSound, useQuestionSounds } from '../../sound/useSounds';
import { useIsFocusMode } from '../focus';
import { TermCard } from '../Glossary';
import { isWide } from '../HandQuestion';
import { ArrowRightIcon, InfoIcon, RefreshIcon, TargetIcon } from '../icons';
import { PlayingCard } from '../PlayingCard';
import { Sheet, isModalOpen, isOwnKey } from '../Sheet';
import { ActionBar } from '../table/ActionBar';
import { TableView } from '../table/TableView';
import { cx } from '../theme';
import { Kbd } from '../ui';
import { POSTFLOP_DRILL_INFO } from './drills';
import { PostflopFeedback, PostflopResult } from './PostflopFeedback';
import { STREET_NAMES, barActionsFor, historyParts, historyText, optionText, shortcutFor, tableModelFor } from './table';

/**
 * Up to six buttons leave less room than before the flop, so the table and your cards share what's left
 * of the screen: board, cards and buttons are visible together without scrolling, down to 320×640.
 */
const FIT = cx(
  '[--fit-h:calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))]',
  '[--hero-card-w:clamp(50px,calc((var(--fit-h)-640px)*0.11+50px),84px)]',
  '[--table-max-h:max(150px,calc(var(--fit-h)-394px-var(--history-lines)*18px-var(--hero-card-w)*1.4))]',
  '[@media(orientation:portrait)_and_(max-width:767px)_and_(max-height:719px)]:[--table-max-h:max(150px,calc(var(--fit-h)-368px-var(--history-lines)*18px-var(--hero-card-w)*1.4))]',
  'sm:[--hero-card-w:88px] sm:[--table-max-h:42vh]',
  'wide:[--hero-card-w:clamp(60px,10vh,92px)] wide:[--table-max-h:clamp(180px,calc(100dvh-460px-var(--hero-card-w)*1.4),50vh)]',
  'short:[--hero-card-w:46px] short:[--table-max-h:calc(100dvh-72px)]',
);

export interface PostflopQuestionProps {
  scenarioId: string;
  /** Changes with every new question (restarts the deal animation). */
  dealKey: string | number;
  /** What you did, once answered. */
  choice: PostflopChoice | null;
  /** The coach's analysis. May arrive after the answer: a short loading state fills the gap. */
  analysis: ScenarioAnalysis | undefined;
  onAnswer: (choice: PostflopChoice) => void;
  onNext: () => void;
  nextLabel: string;
  /** Drill or lesson name shown as a chip (hidden when it equals the drill's own name). */
  label: string;
  /** Top-right: session score, or "Question 2/5" in quizzes. */
  headerRight: ReactNode;
  fourColor: boolean;
  /** Lesson quizzes: "Remember from the lesson: …" line in the feedback. */
  remember?: string;
  /** The analysis failed: shows a retry button once answered. */
  failed?: boolean;
  onRetry?: () => void;
}

export function PostflopQuestion(props: PostflopQuestionProps) {
  const scenario = parseScenario(props.scenarioId);
  if (!scenario) return <p className="py-10 text-center text-body text-muted">This hand can’t be shown.</p>;
  return <Question {...props} scenario={scenario} />;
}

function Question({
  scenario,
  dealKey,
  choice,
  analysis,
  onAnswer,
  onNext,
  nextLabel,
  label,
  headerRight,
  fourColor,
  remember,
  failed,
  onRetry,
}: PostflopQuestionProps & { scenario: PostflopScenario }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const focus = useIsFocusMode();

  const situation = useMemo(() => situationOf(scenario), [scenario]);
  const table = useMemo(() => tableModelFor(scenario), [scenario]);
  const history = useMemo(() => historyParts(scenario), [scenario]);
  // Phones fit about 45 characters on a line (used by FIT).
  const historyLines = Math.ceil(historyText(scenario).length / 45);
  const actions = useMemo(() => barActionsFor(situation.options), [situation]);
  const cards = useMemo(() => [idToCard(scenario.hole[0]), idToCard(scenario.hole[1])] as const, [scenario]);
  const info = POSTFLOP_DRILL_INFO[scenario.drill];

  const answered = choice !== null;
  const graded = answered ? analysis?.options.find((o) => o.choice === choice) : undefined;
  const result = graded?.result;
  const showResult = result !== undefined;
  useQuestionSounds({ dealKey, action: choice && actionSound(choice), result, newBoardCards: scenario.board.length === 3 ? 3 : 1 });
  const chosenOption = situation.options.find((o) => o.choice === choice);

  const act = useCallback(
    (id: string) => {
      const option = situation.options.find((o) => o.choice === id);
      if (option && !answered) onAnswer(option.choice);
    },
    [situation, answered, onAnswer],
  );

  // Once graded: focus "Next" without scrolling it into view, and on phones bring the feedback up,
  // leaving the result and "Next" in view above it.
  // (No scroll on mount: a resumed, already answered question opens at the top.)
  const firstRender = useRef(true);
  const seenUnanswered = useRef(!answered);
  useEffect(() => {
    if (!answered) seenUnanswered.current = true;
  }, [answered, dealKey]);
  useEffect(() => {
    if (showResult) nextRef.current?.focus({ preventScroll: true });
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (showResult && seenUnanswered.current && !isWide()) {
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [showResult]);

  // Keyboard: F fold, C check/call, 1–4 bet sizes, R raise, A all-in; Space / Enter / N for next.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isModalOpen() || isOwnKey(e)) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'SUMMARY'].includes(target.tagName)) return;
      const key = e.key.toUpperCase();
      if (answered) {
        if (e.key === ' ' || e.key === 'Enter' || key === 'N') {
          e.preventDefault();
          if (showResult) onNext();
        }
        return;
      }
      if (e.key === ' ') e.preventDefault();
      const option = situation.options.find((o) => shortcutFor(o.choice) === key);
      if (option) onAnswer(option.choice);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answered, showResult, onAnswer, onNext, situation]);

  const isOwnLabel = label !== info.short;
  // Sticky decision bar: sits on the phone tab bar, or on the screen edge when navigation is hidden.
  const stickyBottom = focus
    ? 'bottom-0 pb-[max(12px,env(safe-area-inset-bottom))]'
    : 'bottom-[calc(63px+env(safe-area-inset-bottom))] pb-3';

  return (
    <div className={cx('trainer-grid pt-4 topnav:pt-6 short:pt-2!', FIT)} style={{ '--history-lines': historyLines } as CSSProperties}>
      <div key={`head-${dealKey}`} className="[grid-area:head] grid animate-fade-in grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5">
        <div className="min-w-0 short:flex short:flex-row-reverse short:items-center short:justify-end short:gap-2.5">
          <div className="flex items-center gap-2 text-caption font-semibold [@media(orientation:portrait)_and_(max-width:767px)_and_(max-height:719px)]:hidden">
            {isOwnLabel && (
              <span className="inline-flex h-7 min-w-0 items-center rounded-full bg-mint-soft px-2.5 text-mint short:hidden">
                <span className="truncate">{label}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label={`${info.label}: key terms`}
              className={cx(
                'relative hit-44 inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 transition-colors duration-150',
                isOwnLabel ? 'bg-surface-2 text-muted can-hover:hover:text-ink' : 'bg-mint-soft text-mint can-hover:hover:bg-mint/20',
              )}
            >
              {info.short}
              <InfoIcon width={14} height={14} strokeWidth={2.2} />
            </button>
          </div>
          <h1 className="mt-2 text-[1.375rem] leading-tight font-bold tracking-[-0.02em] sm:text-2xl [@media(orientation:portrait)_and_(max-width:767px)_and_(max-height:719px)]:mt-0 short:mt-0 short:text-lg">
            {situation.hero} vs {situation.villain} · {STREET_NAMES[situation.street]}
          </h1>
        </div>
        <div className="text-right short:row-span-2">{headerRight}</div>
        <p className="col-span-2 text-caption leading-snug text-muted short:col-span-1">
          {history.map((part, i) => (
            // The table shows this street too, so small phones leave it out.
            <span key={i} className={cx(i > 1 && i === history.length - 1 && '[@media(orientation:portrait)_and_(max-width:767px)_and_(max-height:719px)]:hidden')}>
              {part.street && <span className="font-semibold text-ink">{STREET_NAMES[part.street]}: </span>}
              {part.text}{' '}
            </span>
          ))}
        </p>
      </div>

      <div
        key={`table-${dealKey}`}
        className="[grid-area:table] -mx-2 mt-1.5 animate-fade-in sm:mx-0 short:sticky short:top-14 short:mx-0 short:mt-0"
      >
        <TableView model={table} fourColor={fourColor} dealKey={dealKey} />
      </div>

      <div className="[grid-area:cards] mt-2">
        <div className="flex items-center justify-center gap-3 sm:gap-4" key={dealKey}>
          {cards.map((card, i) => (
            <PlayingCard key={`${dealKey}-${i}`} card={card} index={i} fourColor={fourColor} className="w-(--hero-card-w)!" />
          ))}
        </div>
        <div className="mt-3 text-center text-caption font-semibold text-muted [@media(orientation:portrait)_and_(max-width:767px)_and_(max-height:719px)]:hidden short:hidden">
          You are <span className="text-mint">{situation.hero}</span> with <span className="text-ink tabular">{classify(cards[0], cards[1])}</span>,{' '}
          {situation.heroInPosition ? 'in position' : 'out of position'}
        </div>
      </div>

      {/* Decision bar: sticky above the tab bar on phones (portrait) */}
      <div
        className={cx(
          '[grid-area:decide] sticky z-30 -mx-4 mt-4 border-t border-line/60 bg-bg/90 px-4 pt-3 backdrop-blur-xl backdrop-saturate-150',
          stickyBottom,
          'topnav:bottom-0 topnav:pb-[max(12px,env(safe-area-inset-bottom))] wide:static wide:mx-0 wide:border-0 wide:bg-transparent wide:px-0 wide:pt-1 wide:pb-0 wide:backdrop-blur-none short:static short:mx-0 short:mt-2 short:border-0 short:bg-transparent short:px-0 short:pt-0 short:pb-0 short:backdrop-blur-none',
        )}
      >
        {answered ? (
          <ResultFeedback result={result ?? null} trigger={dealKey} className="animate-fade-in rounded-tile">
            <div className="space-y-2.5">
              <div className={cx('flex min-h-7 items-center justify-between gap-2', showResult && 'wide:hidden')}>
                {result ? (
                  <PostflopResult result={result} size="md" />
                ) : (
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-muted">
                    {failed ? 'The coach couldn’t grade this hand.' : (
                      <>
                        <Spinner className="text-mint" /> Checking your play…
                      </>
                    )}
                  </span>
                )}
                {chosenOption && <span className="truncate text-sm font-semibold text-muted tabular">{optionText(chosenOption)}</span>}
              </div>
              {failed && !showResult && onRetry ? (
                <Button variant="primary" size="lg" fullWidth onClick={onRetry} className="h-16 text-[17px] font-bold short:h-14" leadingIcon={<RefreshIcon />}>
                  Try again
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  ref={nextRef}
                  onClick={onNext}
                  disabled={!showResult}
                  className="h-16 text-[17px] font-bold sm:h-[68px] short:h-14"
                  trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
                >
                  {nextLabel}
                  <Kbd>Space</Kbd>
                </Button>
              )}
            </div>
          </ResultFeedback>
        ) : (
          <div data-sound="own">
            <ActionBar actions={actions} onAction={act} />
          </div>
        )}
      </div>

      {/* Feedback: right column (wide), below (portrait), under the decision (short landscape) */}
      <div ref={feedbackRef} className="[grid-area:feedback] mt-4 scroll-mt-[146px] topnav:scroll-mt-[204px] wide:mt-0 short:scroll-mt-16">
        {showResult && analysis ? (
          <PostflopFeedback key={dealKey} scenario={scenario} analysis={analysis} choice={choice!} remember={remember} />
        ) : answered && !failed ? (
          <div className="ds-card space-y-4 p-4 sm:p-5" aria-hidden="true">
            <Skeleton rounded="full" className="h-9 w-28" />
            <SkeletonText lines={3} />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          </div>
        ) : (
          <div className="hidden min-h-[420px] flex-col items-center justify-center rounded-card border border-dashed border-line-strong/70 bg-surface/40 p-8 text-center wide:flex">
            <IconBadge icon={TargetIcon} tone="mint" size="lg" />
            <p className="mt-4 text-heading">What’s your play?</p>
            <p className="mt-1 max-w-xs text-caption text-muted">
              Choose an action to see your equity, the price you get and how the coach grades every option.
            </p>
            <div className="mt-5 flex max-w-sm flex-wrap justify-center gap-2 text-caption text-muted [@media(hover:none)]:hidden">
              {situation.options.map((o) => (
                <span key={o.choice} className="rounded-lg border border-line bg-surface-2 px-2 py-1">
                  <b className="text-ink">{shortcutFor(o.choice)}</b> {o.label}
                </span>
              ))}
              <span className="rounded-lg border border-line bg-surface-2 px-2 py-1">
                <b className="text-ink">Space</b> Next
              </span>
            </div>
          </div>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {result ? POSTFLOP_RESULT_LABELS[result] : answered ? (failed ? 'The coach couldn’t grade this hand' : 'Checking your play') : ''}
      </span>
      {infoOpen && (
        <Sheet title={info.label} eyebrow="Postflop drill" subtitle={info.description} onClose={() => setInfoOpen(false)}>
          <dl className="space-y-3">
            {POSTFLOP_DRILL_TERMS[scenario.drill].map((id) => {
              const term = getTerm(id);
              return term && <TermCard key={id} term={term} compact />;
            })}
          </dl>
        </Sheet>
      )}
    </div>
  );
}
