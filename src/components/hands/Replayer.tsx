/** One hand, step by step: the table, the controls, the coach's view of your decision and the action log. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LocalDate } from '../../coach/types';
import { Button, LinkButton } from '../../design/Button';
import { EmptyState } from '../../design/Layout';
import { describeHand } from '../../engine/evaluator';
import { HERO_SEAT, type HandRecord } from '../../play/types';
import { href } from '../../router';
import { AlertCircleIcon, ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, EyeIcon, EyeOffIcon } from '../icons';
import { isModalOpen, isOwnKey } from '../Sheet';
import { LiveTable } from '../table/LiveTable';
import { cx } from '../theme';
import { ActionLog } from './ActionLog';
import { DecisionCard, GradeMark } from './DecisionCard';
import { GAME_LABELS, netOf, whenText } from './handStats';
import { Scrubber, StepButtons, StreetTabs } from './ReplayControls';
import { REPLAY_STREET_LABELS, decisionAt, gradedSteps, outcomeText, replayOf, signedAmount, signedBb, inBb, stepFromParam, stepSentence, stepTable, stepToParam, type Replay } from './replay';

export interface ReplayerProps {
  hand: HandRecord;
  /** `step` in the link: how many actions have been played. */
  stepParam: string | null;
  /** Filters of the list this hand was opened from; kept in every link. */
  params: Record<string, string>;
  /** The hands played before and after this one, in that list. */
  previous?: HandRecord;
  next?: HandRecord;
  /** The next other hand with a mistake (starting again at the oldest one). */
  nextMistake?: HandRecord;
  today: LocalDate;
  fourColor: boolean;
}

export const handHref = (hand: Pick<HandRecord, 'id'>, params: Record<string, string> = {}, step?: number): string => href('/hands', { ...params, id: hand.id, ...(step === undefined ? {} : { step: String(step) }) });

/** The step after hero's first mistake, as a link parameter. */
export const mistakeParam = (hand: HandRecord): number => (hand.decisions.find((d) => d.grade.result === 'mistake')?.index ?? -1) + 1;

export function Replayer(props: ReplayerProps) {
  const replay = replayOf(props.hand);
  return (
    <div className="pt-3 pb-6 topnav:pt-6 short:pt-2">
      {replay ? (
        <Steps {...props} replay={replay} />
      ) : (
        <>
          <HandHeader {...props} />
          <div className="ds-card mt-4 p-4">
            <EmptyState
              icon={AlertCircleIcon}
              tone="warning"
              title="This hand can’t be replayed"
              text="Its saved data is damaged. Your other hands are fine."
              action={
                <LinkButton href={href('/hands', props.params)} variant="secondary">
                  All hands
                </LinkButton>
              }
            />
          </div>
        </>
      )}
    </div>
  );
}

function HandHeader({ hand, params, previous, next, today, className }: ReplayerProps & { className?: string }) {
  const position = replayOf(hand)?.positions[HERO_SEAT];
  const step = (to: HandRecord | undefined, label: string, icon: React.ReactNode) => (
    <LinkButton iconOnly size="sm" variant="secondary" href={to ? handHref(to, params) : ''} disabled={!to} aria-label={label} title={label} leadingIcon={icon} className={cx(!to && 'opacity-40')} />
  );
  return (
    <header className={cx('flex items-center gap-1.5 sm:gap-2.5', className)}>
      <LinkButton iconOnly size="sm" variant="ghost" href={href('/hands', params)} aria-label="All hands" className="-ml-3 shrink-0" leadingIcon={<ChevronLeftIcon strokeWidth={2.2} />} />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[1.25rem] leading-tight font-bold tracking-[-0.02em]">
          Hand {hand.number}
          {position && <span className="ml-2 font-semibold text-mint">{position}</span>}
        </h1>
        <p className="truncate text-caption text-muted">
          {GAME_LABELS[hand.game]}, {whenText(hand.ts, today)}
        </p>
      </div>
      <nav aria-label="Other hands" className="flex shrink-0 gap-2">
        {step(previous, 'Previous hand', <ChevronLeftIcon strokeWidth={2.2} />)}
        {step(next, 'Next hand', <ChevronRightIcon strokeWidth={2.2} />)}
      </nav>
    </header>
  );
}

/** Time on screen while playing: longer when there's a grade to read. */
const PLAY_MS = { action: 1000, decision: 2200, street: 1300 };

function Steps({ replay, ...props }: ReplayerProps & { replay: Replay }) {
  const { hand, stepParam, params, nextMistake, fourColor } = props;
  const [step, setStep] = useState(() => stepFromParam(replay, stepParam));
  const [playing, setPlaying] = useState(false);
  const [showCards, setShowCards] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const last = replay.steps.length - 1;
  const current = replay.steps[step];
  const decision = decisionAt(hand, current);
  const graded = useMemo(() => gradedSteps(replay), [replay]);
  const table = useMemo(() => stepTable(replay, step, showCards), [replay, step, showCards]);

  const goTo = useCallback((to: number) => {
    setPlaying(false);
    setStep(Math.min(last, Math.max(0, to)));
  }, [last]);
  /** From the log or the coach's part: the table may be out of view. */
  const show = useCallback(
    (to: number) => {
      goTo(to);
      const stage = stageRef.current;
      if (stage && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [goTo],
  );
  const togglePlay = useCallback(() => {
    if (!playing && step === last) setStep(0);
    setPlaying(!playing);
  }, [playing, step, last]);

  useEffect(() => {
    if (!playing) return;
    if (step === last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), decision ? PLAY_MS.decision : current.action ? PLAY_MS.action : PLAY_MS.street);
    return () => clearTimeout(timer);
  }, [playing, step, last, decision, current]);

  // Keep the step in the address, so Back from a drill returns to this decision. Waits for a pause: browsers limit how often it may change.
  const written = useRef(stepParam);
  useEffect(() => {
    const timer = setTimeout(() => {
      const param = stepToParam(replay, step);
      if (param === (written.current ?? '0')) return;
      written.current = param;
      window.history.replaceState(window.history.state, '', handHref(hand, params, Number(param)));
    }, 400);
    return () => clearTimeout(timer);
  }, [replay, step, hand, params]);
  // A link to another step of the same hand.
  useEffect(() => {
    if (stepParam === written.current) return;
    written.current = stepParam;
    goTo(stepFromParam(replay, stepParam));
  }, [stepParam, replay, goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isModalOpen() || isOwnKey(e)) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const slider = target instanceof HTMLInputElement;
      if (e.key === ' ') {
        // Space presses the button you tabbed to; after a tap it plays and pauses.
        if (e.repeat || target?.closest('button:focus-visible:not([aria-label="Play"], [aria-label="Pause"])')) return;
        togglePlay();
      } else if (slider) return; // the scrubber moves itself
      else if (e.key === 'ArrowRight') goTo(step + 1);
      else if (e.key === 'ArrowLeft') goTo(step - 1);
      else if (e.key === 'Home') goTo(0);
      else if (e.key === 'End') goTo(last);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, last, goTo, togglePlay]);

  const over = current.street === 'result';
  const mistakeHere = graded.find((g) => g.step > step && g.decision.grade.result === 'mistake');
  const mistakeClass = 'relative hit-44 -mr-1 inline-flex shrink-0 items-center gap-1 rounded-lg px-1 text-caption font-semibold text-mint can-hover:hover:text-mint-strong';

  const header = (className: string) => <HandHeader {...props} className={className} />;
  const stage = (className: string) => (
    <div className={cx('flex items-center gap-3', className)}>
      <p aria-live="polite" className="line-clamp-2 min-w-0 flex-1 text-[0.9375rem] leading-snug font-semibold text-ink tabular">
        {stepSentence(replay, step)}
      </p>
      <Button size="sm" variant="secondary" aria-label={`${showCards ? 'Hide' : 'Show'} opponents’ cards`} onClick={() => setShowCards(!showCards)} leadingIcon={showCards ? <EyeOffIcon /> : <EyeIcon />} className="shrink-0">
        {showCards ? 'Hide' : 'Show'} cards
      </Button>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3 wide:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] short:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] short:gap-x-4">
      <div ref={stageRef} className="scroll-mt-20 self-start wide:sticky wide:top-20 short:sticky short:top-14">
        {header('short:hidden')}
        <div
          className={cx(
            '-mx-2 mt-2 sm:mx-0 short:mt-0',
            // The table gets what the controls and the coach's headline leave of a phone screen.
            'h-[clamp(236px,calc(100dvh-500px-env(safe-area-inset-top)-env(safe-area-inset-bottom)),480px)]',
            'md:h-[clamp(320px,46dvh,560px)] wide:h-[clamp(280px,calc(100dvh-374px),640px)] short:h-[calc(100dvh-166px)]',
          )}
        >
          <LiveTable model={table} fourColor={fourColor} dealKey={hand.id} />
        </div>
        {stage('mt-2 min-h-10 short:hidden')}
        <div className="mt-2.5 space-y-1.5 short:mt-1 short:space-y-0.5">
          <StreetTabs replay={replay} step={step} onStep={goTo} className="short:hidden" />
          <Scrubber replay={replay} step={step} onStep={goTo} />
          <StepButtons step={step} last={last} playing={playing} onStep={goTo} onPlay={togglePlay} />
        </div>
        <p className="mt-2.5 text-center text-caption text-faint short:hidden [@media(hover:none)]:hidden">← and → step through the hand, Space plays it</p>
      </div>

      <div className="min-w-0">
        <div className="mb-3 hidden space-y-2.5 short:block">
          {header('')}
          {stage('')}
          <StreetTabs replay={replay} step={step} onStep={goTo} />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 wide:grid-cols-1 short:grid-cols-1">
          <div className="min-w-0">
            <div className="mb-2.5 flex min-h-8 items-center gap-2 topnav:min-h-10 short:min-h-8">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-2.5">
                <h2 className={cx('eyebrow mr-1 whitespace-nowrap text-muted', graded.length > 5 && 'max-sm:sr-only')}>{graded.length ? 'Decisions' : 'Coach'}</h2>
                {graded.map((g) => (
                  <button key={g.step} type="button" onClick={() => goTo(g.step)} aria-current={g.step === step ? 'step' : undefined} className={cx('relative rounded-full p-0.5 before:absolute before:-inset-x-1 before:-inset-y-2.5', g.step === step && 'ring-2 ring-ink')}>
                    <GradeMark result={g.decision.grade.result} size={22} />
                    <span className="sr-only">{REPLAY_STREET_LABELS[g.decision.street]}</span>
                  </button>
                ))}
              </div>
              {mistakeHere ? (
                <button type="button" onClick={() => goTo(mistakeHere.step)} className={mistakeClass}>
                  Next mistake <ArrowRightIcon width={15} height={15} strokeWidth={2.4} />
                </button>
              ) : (
                nextMistake && (
                  <a href={handHref(nextMistake, params, mistakeParam(nextMistake))} className={mistakeClass}>
                    Next mistake <ArrowRightIcon width={15} height={15} strokeWidth={2.4} />
                  </a>
                )
              )}
            </div>
            {decision && current.action ? (
              <DecisionCard key={step} hand={hand} action={current.action} decision={decision} className="animate-fade-in" />
            ) : over ? (
              <ResultCard replay={replay} />
            ) : (
              <NoDecision graded={graded.map((g) => g.step)} step={step} onStep={goTo} />
            )}
          </div>
          <ActionLog replay={replay} current={step} fourColor={fourColor} onStep={show} />
        </div>
      </div>
    </div>
  );
}

function ResultCard({ replay }: { replay: Replay }) {
  const { hand, final, shown } = replay;
  const net = netOf(hand);
  const show = final.events.find((e) => e.type === 'show' && e.seat === HERO_SEAT);
  return (
    <section aria-label="Result" className="ds-card animate-fade-in p-4 sm:p-5">
      <p className="text-caption text-muted">{outcomeText(replay)}</p>
      <p className={cx('num mt-1 text-[1.75rem] leading-tight font-bold', net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-ink')}>
        {signedAmount(hand, net)}
        {hand.game === 'sng' && <span className="ml-2 text-body font-semibold text-muted">{signedBb(inBb(hand, net))}</span>}
      </p>
      {show?.type === 'show' && shown.length > 1 && <p className="mt-1 text-body text-ink/90">You had: {describeHand(show.value).toLowerCase()}.</p>}
    </section>
  );
}

function NoDecision({ graded, step, onStep }: { graded: number[]; step: number; onStep: (step: number) => void }) {
  const next = graded.find((s) => s > step) ?? graded[graded.length - 1];
  return (
    <div className="flex min-h-[88px] items-center justify-between gap-3 rounded-card border border-dashed border-line-strong/70 bg-surface/40 px-4 py-3.5 text-caption text-muted">
      {next === undefined ? (
        <p>No decision of yours was graded in this hand.</p>
      ) : (
        <>
          <p>The coach’s view shows up at your decisions.</p>
          <Button size="sm" variant="secondary" onClick={() => onStep(next)} className="shrink-0">
            {next > step ? 'Next decision' : 'Last decision'}
          </Button>
        </>
      )}
    </div>
  );
}
