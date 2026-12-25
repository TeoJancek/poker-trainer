/** One session at the table: the header, the table, and below or beside it what hero can do now. */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRightIcon, BoltIcon, Button, CheckIcon, PauseIcon, PlayTriangleIcon, PlusIcon, Spinner, cx, isModalOpen } from '../../design';
import type { GameState } from '../../engine/types';
import { blindLevel, blindsOf, CASH_BUY_IN, HANDS_PER_LEVEL, heroStack, SNG_PAYOUTS, sngPrize } from '../../play/session';
import { decodeActions, viewOf } from '../../play/table';
import { HERO_SEAT, type HandRecord, type PlaySession } from '../../play/types';
import { getAppData, useSettings } from '../../state/store';
import { cardName } from '../table/describe';
import { LiveTable } from '../table/LiveTable';
import { idToCard } from '../../postflop/scenario';
import { Kbd } from '../ui';
import { BetControls } from './BetControls';
import { CoachCard, CoachHint, GradeChip, GradeSheet, type Graded } from './CoachCard';
import { HandLog } from './HandLog';
import { emptyModel, liveModel, resultText } from './model';
import { PlayHeader } from './PlayHeader';
import type { Scene } from './scene';
import { SngEnd } from './SessionEnd';
import { GiveUpSheet, LeaveHandSheet, TableMenu } from './TableSheets';
import { actionSentence, handName, money, ordinal, signed, type Money } from './text';
import { PUSH_FOLD_BB } from './sizing';
import { usePlayHand, type PlayTable } from './usePlayHand';
import { usePlaySounds } from './usePlaySounds';

/** The final hand stays in view for a moment before the result covers it. */
const END_DELAY_MS = 2200;

/** What just happened, in one sentence. */
function lastEvent(state: GameState, shown: number, names: readonly string[], m: Money): string {
  for (let i = shown - 1; i >= 0; i--) {
    const event = state.events[i];
    if (event.type === 'action') return actionSentence(names[event.seat], event, m);
    if (event.type === 'street') return `${event.street[0].toUpperCase()}${event.street.slice(1)}: ${event.cards.map((c) => cardName(idToCard(c))).join(', ')}`;
  }
  return 'New hand';
}

function announcement({ hand, state, scene, shown, over, heroTurn }: PlayTable): string {
  if (!hand || !state || !scene) return '';
  if (over) {
    const { title, detail } = resultText(hand, scene);
    return `${title}${detail ? ` with ${detail.toLowerCase()}` : ''}. You ${signed(state.result?.net[HERO_SEAT] ?? 0, hand)}.`;
  }
  const last = lastEvent(state, shown, hand.seats.map((s) => s.name), hand);
  if (!heroTurn) return last;
  const { legal } = viewOf(hand, state);
  return `${last}. Your turn with ${state.players[HERO_SEAT].hole.map((c) => cardName(idToCard(c))).join(' and ')}. ${legal.call ? `${money(legal.call.amount, hand)} to call.` : 'You can check.'}`;
}

/** The newest graded decision of the hand. */
function lastGraded(hand: HandRecord | null): Graded | null {
  const decision = hand?.decisions[hand.decisions.length - 1];
  return hand && decision ? { decision, action: decodeActions(hand.actions)[decision.index] } : null;
}

export function PlayRoom({ session, onLeave, onAgain }: { session: PlaySession; onLeave: () => void; onAgain: () => void }) {
  const { fourColorDeck, play: settings } = useSettings();
  const [menu, setMenu] = useState(false);
  const [givingUp, setGivingUp] = useState(false);
  const [reading, setReading] = useState<Graded | null>(null);
  const [waiting, setWaiting] = useState(false);
  const table = usePlayHand(session.game, { paused: menu || givingUp || reading !== null || waiting });
  usePlaySounds(table, settings.coach);

  const { hand, state, scene, turn, heroTurn, over, ready } = table;
  const m: Money = hand ?? { game: session.game, bigBlind: blindsOf(session).bigBlind };
  const model = useMemo(() => {
    if (!hand || !state || !scene) return emptyModel(session, { game: session.game, bigBlind: blindsOf(session).bigBlind });
    const live = liveModel(hand, state, scene, turn);
    // A top-up between hands shows at once.
    if (!ready) return live;
    const stack = heroStack(session) / (session.game === 'cash' ? hand.bigBlind : 1);
    return { ...live, seats: live.seats.map((s, i) => (i === HERO_SEAT ? { ...s, stack } : s)) };
  }, [hand, state, scene, turn, ready, session]);

  const graded = settings.coach ? lastGraded(hand) : null;
  const place = session.game === 'sng' && !session.hand && (!hand || over) ? session.place : undefined;
  const [ended, setEnded] = useState(place !== undefined);
  useEffect(() => {
    if (place === undefined || ended) return;
    const timer = setTimeout(() => setEnded(true), END_DELAY_MS);
    return () => clearTimeout(timer);
  }, [place, ended]);

  const broke = session.game === 'cash' && !session.hand && heroStack(session) === 0 && (!hand || over);
  const { next, skip, topUp, settle } = table;
  const rebuy = useCallback(() => {
    topUp();
    next();
  }, [topUp, next]);
  const deal = useCallback(() => {
    setWaiting(false);
    next();
  }, [next]);

  const leave = () => {
    settle();
    const { sng, cash } = getAppData().play;
    if (session.game === 'sng' ? sng && !sng.place : cash?.hand && cash.hand.decisions.length > 0) setGivingUp(true);
    else onLeave();
  };

  // Space for the next hand. While hero decides, BetControls listens.
  useEffect(() => {
    if (!ready && !broke) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isModalOpen()) return;
      if (e.target instanceof Element && e.target.closest('button, a')) return; // its own key
      if (e.key !== ' ' && e.key !== 'Enter' && e.key.toUpperCase() !== 'N') return;
      e.preventDefault();
      if (broke) rebuy();
      else deal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, broke, deal, rebuy]);

  // The controls change while you use them: keep the keyboard focus in this part of the screen.
  const panel = useRef<HTMLDivElement>(null);
  const focusInside = useRef(false);
  const mode = place !== undefined ? 'end' : broke ? 'broke' : over ? 'over' : heroTurn ? 'act' : 'wait';
  useEffect(() => {
    if (focusInside.current && document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
  }, [mode, hand?.actions]);

  const open = () => graded && setReading(graded);
  const heroHand = hand && state && scene ? handName(state.players[HERO_SEAT].hole, scene.board) : null;
  const startStack = hand?.seats[HERO_SEAT].stack ?? heroStack(session);
  const pushFold = session.game === 'sng' && place === undefined && startStack <= PUSH_FOLD_BB * m.bigBlind;
  const canTopUp = session.game === 'cash' && !broke && heroStack(session) < CASH_BUY_IN;

  let controls: ReactNode;
  if (mode === 'act' && hand && state) {
    controls = <BetControls key={`${hand.id}:${hand.actions}`} state={state} legal={viewOf(hand, state).legal} m={m} onAct={table.act} />;
  } else if (mode === 'broke') {
    controls = (
      <div className="flex h-full animate-fade-in flex-col justify-end gap-2.5 text-center" data-testid="broke">
        {graded && <CoachCard graded={graded} m={m} onOpen={open} className="shrink-0 text-left short:hidden wide:hidden" />}
        <div>
          <p className="text-heading text-ink">Out of chips</p>
          <p className="mt-0.5 text-caption text-muted">Chips are free here: take another 100bb.</p>
        </div>
        <Button variant="primary" size="lg" fullWidth onClick={rebuy} leadingIcon={<PlusIcon />}>
          Rebuy 100bb
        </Button>
      </div>
    );
  } else if (mode === 'over' && hand && state && scene) {
    controls = (
      <Over hand={hand} state={state} scene={scene} table={table} waiting={waiting} onWait={() => setWaiting(!waiting)} onNext={deal}>
        {graded && <CoachCard graded={graded} m={m} onOpen={open} className="short:hidden wide:hidden" />}
      </Over>
    );
  } else {
    const bot = turn && turn.seat !== HERO_SEAT ? hand?.seats[turn.seat].name : null;
    controls = (
      <div className="flex h-full flex-col justify-end gap-2.5">
        {graded && <CoachCard graded={graded} m={m} onOpen={open} className="short:hidden wide:hidden" />}
        <p className="flex min-h-6 items-center justify-center gap-2 text-sm font-medium text-muted" aria-hidden="true">
          {table.skipping ? 'Skipping ahead…' : bot ? `${bot} is thinking…` : hand && state && mode === 'wait' ? lastEvent(state, table.shown, hand.seats.map((s) => s.name), m).split(':')[0] : ''}
        </p>
        <Button size="lg" fullWidth onClick={skip} disabled={!hand || table.skipping || mode === 'end'} leadingIcon={table.skipping ? <Spinner /> : <BoltIcon />}>
          {state?.toAct === null ? 'Skip to the result' : 'Skip to my next decision'}
        </Button>
      </div>
    );
  }

  return (
    <div className="play-room" data-game={session.game}>
      <div className="[grid-area:head]">
        <PlayHeader session={session} onMenu={() => setMenu(true)} />
      </div>

      <div className="relative min-h-0 min-w-0 [grid-area:table]" style={settings.speed === 'fast' ? { ['--deal-speed' as string]: '18ms' } : undefined}>
        <LiveTable model={model} fourColor={fourColorDeck} dealKey={hand?.id ?? session.id} />
        <div className="pointer-events-none absolute inset-x-1 top-0 flex items-start justify-between *:pointer-events-auto">
          {pushFold ? (
            <span className="rounded-xl border border-warning-line bg-bg-deep/85 px-2.5 py-1.5 text-[11.5px] leading-tight font-bold text-warning">
              Push/fold
              <span className="block font-semibold text-warning/80">15bb or less</span>
            </span>
          ) : canTopUp ? (
            <button
              type="button"
              onClick={topUp}
              aria-pressed={table.toppingUp}
              className="hit-44 relative inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-bg-deep/85 pr-3 pl-2 text-[12px] font-semibold text-ink"
            >
              {table.toppingUp ? <CheckIcon width={15} height={15} strokeWidth={2.6} className="text-mint" /> : <PlusIcon width={15} height={15} strokeWidth={2.4} className="text-mint" />}
              {table.toppingUp ? 'Next hand' : 'Top up'}
            </button>
          ) : (
            <span />
          )}
          {session.game === 'sng' && (
            <dl className="grid grid-cols-[auto_auto] gap-x-1.5 px-1.5 py-1 text-right text-[11.5px] leading-tight font-semibold tabular text-muted" aria-label="Prizes">
              {SNG_PAYOUTS.map((_, i) => (
                <Fragment key={i}>
                  <dt className="text-faint">{ordinal(i + 1)}</dt>
                  <dd>{sngPrize(i + 1)}</dd>
                </Fragment>
              ))}
            </dl>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-1 bottom-1 flex items-end justify-between gap-2 *:pointer-events-auto">
          <div className="min-w-0 max-w-[29%]">{mode === 'act' && graded && <div className="short:hidden wide:hidden"><GradeChip key={`${hand?.id}-${graded.decision.index}`} graded={graded} onOpen={open} /></div>}</div>
          {heroHand && (
            <div className="max-w-[29%] rounded-xl bg-bg-deep/75 px-2 py-1 text-right text-[11.5px] leading-tight font-semibold text-balance text-ink/90 sm:text-caption" aria-hidden="true">
              {heroHand}
            </div>
          )}
        </div>
        {hand && !scene?.board.length && <LevelNotice key={hand.id} hand={hand} />}
      </div>

      <div
        ref={panel}
        tabIndex={-1}
        onFocus={() => (focusInside.current = true)}
        onBlur={(e) => {
          if (e.relatedTarget) focusInside.current = e.currentTarget.contains(e.relatedTarget);
        }}
        className="play-panel outline-none [grid-area:panel]"
      >
        <div className="hidden min-h-0 flex-1 space-y-3 overflow-y-auto short:block wide:block">
          {graded ? <CoachCard key={`${hand?.id}-${graded.decision.index}`} graded={graded} m={m} onOpen={open} roomy /> : <CoachHint on={settings.coach} />}
          {hand && state && <div className="short:hidden"><HandLog hand={hand} state={state} shown={table.shown} /></div>}
        </div>
        <div className="play-controls">{controls}</div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement(table)}
      </p>

      {ended && place !== undefined && session.game === 'sng' && !reading && !menu && <SngEnd session={session} place={place} onAgain={onAgain} />}
      {menu && <TableMenu session={session} toppingUp={table.toppingUp} onTopUp={topUp} onLeave={() => (setMenu(false), leave())} onClose={() => setMenu(false)} />}
      {givingUp && session.game === 'cash' && <LeaveHandSheet onConfirm={onLeave} onClose={() => setGivingUp(false)} />}
      {givingUp && session.game === 'sng' && <GiveUpSheet hands={session.hands} confirm="Give up" onConfirm={onLeave} onClose={() => setGivingUp(false)} />}
      {reading && <GradeSheet graded={reading} m={m} onClose={() => setReading(null)} />}
    </div>
  );
}

/** The hand is over: what it did to your stack, and the next one. */
function Over({ hand, state, scene, table, waiting, onWait, onNext, children }: { hand: HandRecord; state: GameState; scene: Scene; table: PlayTable; waiting: boolean; onWait: () => void; onNext: () => void; children: ReactNode }) {
  const net = state.result?.net[HERO_SEAT] ?? 0;
  const { title } = resultText(hand, scene);
  const Icon = waiting ? PlayTriangleIcon : PauseIcon;
  return (
    <div className="flex h-full animate-fade-in flex-col justify-end gap-2.5">
      <div className="flex items-baseline justify-center gap-2.5 text-center">
        <span className={cx('num text-2xl font-bold tracking-tight compact:text-xl short:text-xl', net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-muted')}>{signed(net, hand)}</span>
        <span className="min-w-0 truncate text-sm font-medium text-muted">{net === 0 ? title : net > 0 ? 'this hand' : title}</span>
      </div>
      {children}
      <div className="flex gap-2.5">
        <Button size="lg" iconOnly onClick={onWait} aria-label={waiting ? 'Deal by itself again' : 'Wait before the next hand'} aria-pressed={waiting} className="shrink-0">
          <Icon width={20} height={20} />
        </Button>
        <Button variant="primary" size="lg" onClick={onNext} disabled={!table.ready} loading={!table.ready && table.grading} className="relative min-w-0 flex-1 overflow-hidden" trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
          {table.autoMs !== null && <span key={hand.id} aria-hidden="true" className="play-countdown" style={{ animationDuration: `${table.autoMs}ms` }} />}
          <span className="relative">Next hand</span>
          <Kbd>Space</Kbd>
        </Button>
      </div>
    </div>
  );
}

/** "Blinds up" when this hand starts a new level. */
function LevelNotice({ hand }: { hand: HandRecord }) {
  const [show, setShow] = useState(hand.game === 'sng' && hand.number > 1 && (hand.number - 1) % HANDS_PER_LEVEL === 0 && blindLevel(hand.number - 1).level !== blindLevel(hand.number - 2).level);
  useEffect(() => {
    const timer = setTimeout(() => setShow(false), 2200);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-[38%] z-20 grid animate-pop place-items-center">
      <div className="rounded-2xl border border-warning-line bg-bg-deep/90 px-5 py-3 text-center shadow-raised">
        <div className="eyebrow text-warning">Level {blindLevel(hand.number - 1).level}</div>
        <div className="mt-0.5 text-heading tabular text-ink">
          Blinds {hand.smallBlind}/{hand.bigBlind}
        </div>
      </div>
    </div>
  );
}
