import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButtons, ACTION_KEYS } from '../components/ActionBar';
import { FeedbackPanel, ResultBadge, type AnswerInfo } from '../components/FeedbackPanel';
import { ArrowRightIcon, TargetIcon } from '../components/icons';
import { PlayingCard } from '../components/PlayingCard';
import { PokerTable } from '../components/PokerTable';
import { Kbd } from '../components/ui';
import { closeness, deal as dealRandom, type Deal, type DealingMode } from '../poker/dealer';
import { drillFromParams, drillLabel, spotsForDrill, type DrillConfig } from '../poker/drill';
import { frequencyText, grade, RESULT_SCORE } from '../poker/grading';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { describeAction, SPOT_TYPE_LABELS, type ActionKind, type Spot } from '../poker/spots';
import { getAppData, recordAnswer, useSettings } from '../state/store';
import { useRoute } from '../router';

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

export function TrainerScreen() {
  const { params } = useRoute();
  const settings = useSettings();
  const fallback = useMemo<DrillConfig>(
    () => ({ spotTypes: settings.spotTypes, positions: settings.positions }),
    [settings.spotTypes, settings.positions],
  );
  const drill = useMemo(() => drillFromParams(params, fallback), [params, fallback]);
  // Remount the session whenever the drill changes.
  return <TrainerSession key={JSON.stringify(drill)} drill={drill} dealing={settings.dealing} fourColor={settings.fourColorDeck} />;
}

function nextDeal(spots: Spot[], mode: DealingMode, previous?: Deal): Deal {
  let d = dealRandom(spots, mode);
  // avoid showing the exact same spot + hand twice in a row
  for (let i = 0; i < 3 && previous && d.spot.id === previous.spot.id && d.hand === previous.hand; i++) {
    d = dealRandom(spots, mode);
  }
  return d;
}

function TrainerSession({ drill, dealing, fourColor }: { drill: DrillConfig; dealing: DealingMode; fourColor: boolean }) {
  const spots = useMemo(() => spotsForDrill(drill), [drill]);
  const [current, setCurrent] = useState<Deal>(() => nextDeal(spots, dealing));
  const [dealCount, setDealCount] = useState(0);
  const [answer, setAnswer] = useState<AnswerInfo | null>(null);
  const [session, setSession] = useState({ hands: 0, score: 0 });
  const feedbackRef = useRef<HTMLDivElement>(null);
  const { spot, hand, cards } = current;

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
      });
      setAnswer({ action, result, freqs, ratingDelta: delta });
      setSession((s) => ({ hands: s.hands + 1, score: s.score + RESULT_SCORE[result] }));
    },
    [answer, spot, hand],
  );

  const next = useCallback(() => {
    setCurrent((prev) => nextDeal(spots, dealing, prev));
    setAnswer(null);
    setDealCount((n) => n + 1);
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [spots, dealing]);

  // Phones/portrait: bring the feedback into view after answering.
  useEffect(() => {
    if (answer && !isWide()) {
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [answer]);

  // Keyboard shortcuts: F / C / R / A to act, Space / Enter / N for next hand.
  useEffect(() => {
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
      const action = (Object.keys(ACTION_KEYS) as ActionKind[]).find((k) => ACTION_KEYS[k] === key);
      if (action) answerWith(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, answerWith, next]);

  const accuracy = session.hands ? Math.round((session.score / session.hands) * 100) : null;

  return (
    <div className="trainer-grid pt-4 topnav:pt-6 short:pt-3">
      <div className="[grid-area:head] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold short:hidden">
            <span className="rounded-full bg-mint/12 px-2.5 py-1 text-mint">{drillLabel(drill)}</span>
            {drillLabel(drill) !== SPOT_TYPE_LABELS[spot.type] && (
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">{SPOT_TYPE_LABELS[spot.type]}</span>
            )}
          </div>
          <h1 className="mt-2 truncate text-xl font-bold tracking-tight sm:text-2xl short:mt-0 short:text-lg">{spot.title}</h1>
          <p className="text-sm text-muted">{describeAction(spot)}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Session</div>
          <div className="text-lg font-bold tabular-nums">{accuracy === null ? '—' : `${accuracy}%`}</div>
          <div className="text-xs tabular-nums text-muted">{session.hands} hands</div>
        </div>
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
              Next hand <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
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
          <FeedbackPanel key={dealCount} spot={spot} hand={hand} answer={answer} />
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
    </div>
  );
}
