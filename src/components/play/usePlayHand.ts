/**
 * Runs the hands of a session. The saved session (store) is the truth; `live` is this screen's copy of the
 * hand on the table, which may be ahead of it (bots acting: they'd play the same again) or behind it for a
 * moment (the finished hand stays on the table until the next one is dealt).
 *
 * One effect per job, each safe to run twice (StrictMode) and to abandon at any time: a late answer is
 * dropped when the hand has moved on.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GameAction, GameState } from '../../engine/types';
import { askBot, askCoach } from '../../play/client';
import { canDeal, heroStack, CASH_BUY_IN } from '../../play/session';
import { handState, legalize, viewOf, withAction } from '../../play/table';
import { HERO_SEAT, type Decision, type HandRecord, type PlayGame, type PlaySession } from '../../play/types';
import { buyPlayChips, dealPlayHand, finishPlayHand, getAppData, savePlayHand, useAppData } from '../../state/store';
import type { Turn } from './model';
import { beatDelay, nextBeat, resultTime, sceneAt, thinkTime, type Scene } from './scene';

/** A second tap this soon after your turn began was meant for the button that was there before. */
const TAP_GUARD_MS = 220;
/** The ring around your seat fills in this time, then stays: there's no clock on you. */
const HERO_RING_MS = 20_000;

interface Live {
  hand: HandRecord;
  /** How many of the hand's events the table shows (see scene.ts). */
  shown: number;
  /** The hand is over and saved. */
  booked: boolean;
}

const eventsOf = (hand: HandRecord) => handState(hand).events;

/** A hand from the store: a new one is dealt, one that has started continues where it was. */
const open = (hand: HandRecord): Live => ({ hand, shown: hand.actions ? eventsOf(hand).length : 0, booked: false });

/** The hand after one more action, with only that action shown yet. */
function play(live: Live, action: GameAction): Live {
  return { ...live, hand: withAction(live.hand, action), shown: eventsOf(live.hand).length + 1 };
}

/** Indexes of hero's actions that have no grade yet. */
function ungraded(state: GameState, decisions: readonly Decision[]): number[] {
  return state.events
    .filter((e) => e.type === 'action')
    .flatMap((e, index) => (e.seat === HERO_SEAT && !decisions.some((d) => d.index === index) ? [index] : []));
}

function useTabHidden(): boolean {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return hidden;
}

export interface PlayTable {
  session: PlaySession | undefined;
  /** The hand on the table; null between hands without one to show. */
  hand: HandRecord | null;
  state: GameState | null;
  scene: Scene | null;
  /** How many events are shown, for sounds and announcements. */
  shown: number;
  turn: Turn | null;
  heroTurn: boolean;
  /** The result is on the table. */
  over: boolean;
  /** The next hand can be dealt. */
  ready: boolean;
  skipping: boolean;
  /** Ms until the next hand is dealt by itself; null while that's off. */
  autoMs: number | null;
  /** Hero's grades are still being worked out for these actions. */
  grading: boolean;
  /** Chips will be topped up to 100bb before the next hand. */
  toppingUp: boolean;
  act: (action: GameAction) => void;
  skip: () => void;
  next: () => void;
  topUp: () => void;
  /** Saves a finished hand that is still being shown. Call it before leaving the table. */
  settle: () => void;
}

export function usePlayHand(game: PlayGame, { paused }: { paused: boolean }): PlayTable {
  const data = useAppData();
  const { speed, coach } = data.settings.play;
  const session = data.play[game];
  const stored = session?.hand;

  const [live, setLive] = useState<Live | null>(() => (stored ? open(stored) : null));
  // The newest copy, for answers and taps that arrive between two renders.
  const current = useRef(live);
  const commit = useCallback((next: Live | null) => {
    current.current = next;
    setLive(next);
  }, []);

  const [skipping, setSkipping] = useState(false);
  const [toppingUp, setToppingUp] = useState(false);
  /** Decisions the coach couldn't judge: `${hand id}:${index}`. */
  const [unjudged, setUnjudged] = useState<ReadonlySet<string>>(new Set());
  const hidden = useTabHidden();

  const hand = live?.hand ?? null;
  const handId = hand?.id;
  const actions = hand?.actions;
  // Replaying is cheap, but grades arriving shouldn't make every effect run again.
  const state = useMemo(() => (hand ? handState(hand) : null), [handId, actions]);
  const shown = live?.shown ?? 0;
  const settled = state !== null && shown >= state.events.length;
  const scene = useMemo(() => (state ? sceneAt(state, shown) : null), [state, shown]);
  const toAct = settled ? state.toAct : null;
  const heroTurn = toAct === HERO_SEAT;
  const botTurn = toAct !== null && !heroTurn;
  const over = settled && state.result !== undefined;
  const missing = useMemo(() => (state && hand ? ungraded(state, hand.decisions).filter((i) => !unjudged.has(`${hand.id}:${i}`)) : []), [state, hand, unjudged]);
  const missingKey = missing.join();
  const booked = live?.booked ?? false;

  // ── The store's hand: a new deal, or something another tab did ──
  useLayoutEffect(() => {
    const local = current.current;
    if (stored) {
      if (local?.hand.id !== stored.id || (!local.booked && stored.actions.length > local.hand.actions.length)) {
        commit(open(stored));
        setSkipping(false);
      }
    } else if (local && (!local.booked || local.hand.sessionId !== session?.id)) commit(null);
  }, [stored, session?.id, commit]);

  // Nothing on the table: deal.
  const dealable = session !== undefined && canDeal(session);
  useEffect(() => {
    if (dealable && !current.current) dealPlayHand(game);
  }, [dealable, live, game]);

  // ── The table catches up with the hand, one beat at a time ──
  useEffect(() => {
    if (!state || settled || skipping) return;
    const timer = setTimeout(() => {
      const local = current.current;
      if (local) commit({ ...local, shown: nextBeat(state.events, shown) });
    }, beatDelay(state.events, shown, speed));
    return () => clearTimeout(timer);
  }, [state, settled, shown, skipping, speed, commit]);

  // ── Bots ──
  useEffect(() => {
    const asked = current.current?.hand;
    if (!botTurn || skipping || !asked) return;
    let dropped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pause = new Promise<void>((resolve) => (timer = setTimeout(resolve, thinkTime(asked, speed))));
    void Promise.all([askBot(asked), pause]).then(([action]) => {
      const local = current.current;
      if (!dropped && local?.hand.id === asked.id && local.hand.actions === asked.actions) commit(play(local, action));
    });
    return () => {
      dropped = true;
      clearTimeout(timer);
    };
  }, [botTurn, skipping, handId, actions, speed, commit]);

  // Skipping: everything up to hero's next decision, or the end of the hand, in one go.
  useEffect(() => {
    const from = current.current?.hand;
    if (!skipping) return;
    if (!from) return setSkipping(false);
    let dropped = false;
    void (async () => {
      let ahead = from;
      for (;;) {
        const { toAct: seat } = handState(ahead);
        if (seat === null || seat === HERO_SEAT) break;
        const action = await askBot(ahead);
        if (dropped) return;
        ahead = withAction(ahead, action);
      }
      const local = current.current;
      if (local?.hand.id === ahead.id) commit({ ...local, hand: { ...local.hand, actions: ahead.actions }, shown: eventsOf(ahead).length });
      setSkipping(false);
    })();
    return () => {
      dropped = true;
    };
  }, [skipping, handId, commit]);

  // ── Hero ──
  /** The decision hero is being asked for, and since when. */
  const asked = useRef({ key: '', since: 0 });
  useLayoutEffect(() => {
    asked.current = heroTurn ? { key: `${handId}:${actions}`, since: performance.now() } : { key: '', since: 0 };
  }, [heroTurn, handId, actions]);

  // Hero's decision is worth saving; the bots' moves before it come with it.
  useEffect(() => {
    if (heroTurn && current.current && stored?.id === handId && stored?.actions !== actions) savePlayHand(current.current.hand);
  }, [heroTurn, handId, actions, stored]);

  const act = useCallback(
    (action: GameAction) => {
      const local = current.current;
      if (!local) return;
      const now = handState(local.hand);
      const { key, since } = asked.current;
      if (now.toAct !== HERO_SEAT || local.shown < now.events.length || key !== `${local.hand.id}:${local.hand.actions}` || performance.now() - since < TAP_GUARD_MS) return;
      const next = play(local, legalize(action, viewOf(local.hand, now).legal));
      commit(next);
      savePlayHand(next.hand);
    },
    [commit],
  );

  // ── The coach ──
  const inFlight = useRef(new Set<string>());
  const mounted = useRef(0);
  useEffect(() => {
    const jobs = inFlight.current;
    return () => {
      mounted.current++;
      jobs.clear();
    };
  }, []);
  useEffect(() => {
    const asking = current.current?.hand;
    if (!asking || !state) return;
    const visit = mounted.current;
    for (const index of missing) {
      const key = `${asking.id}:${index}`;
      if (inFlight.current.has(key)) continue;
      inFlight.current.add(key);
      const event = state.events.filter((e) => e.type === 'action')[index];
      void askCoach(asking, index).then((grade) => {
        if (mounted.current !== visit) return;
        inFlight.current.delete(key);
        const local = current.current;
        if (local?.hand.id !== asking.id || local.booked) return;
        if (!grade) return setUnjudged((old) => new Set(old).add(key));
        if (local.hand.decisions.some((d) => d.index === index)) return;
        const decisions = [...local.hand.decisions, { index, street: event.street, grade }].sort((a, b) => a.index - b.index);
        const graded = { ...local.hand, decisions };
        commit({ ...local, hand: graded });
        savePlayHand(graded);
      });
    }
    // `missing` is a new list on every render; its key says when it changed.
  }, [handId, missingKey, state, commit]);

  // ── The end of the hand ──
  const book = useCallback(() => {
    const local = current.current;
    if (!local || local.booked || !handState(local.hand).result) return;
    commit({ ...local, booked: true });
    if (finishPlayHand(local.hand)) return;
    // Another tab got there first: go on with what is saved.
    const saved = getAppData().play[game]?.hand;
    commit(saved ? open(saved) : null);
  }, [commit, game]);

  useEffect(() => {
    if (over && !booked && missingKey === '') book();
  }, [over, booked, missingKey, book]);

  const next = useCallback(() => {
    if (!current.current?.booked) return;
    if (toppingUp) buyPlayChips();
    setToppingUp(false);
    dealPlayHand(game);
  }, [toppingUp, game]);

  const topUp = useCallback(() => {
    const now = getAppData().play.cash;
    if (now && !now.hand && heroStack(now) < CASH_BUY_IN) buyPlayChips();
    else setToppingUp((on) => !on);
  }, []);

  const ready = over && booked && dealable;
  const mistake = coach && hand !== null && hand.decisions.some((d) => d.grade.result === 'mistake');
  const autoMs = ready && !paused && !hidden ? resultTime(speed, { showdown: state?.result?.showdown === true, mistake }) : null;
  useEffect(() => {
    if (autoMs === null) return;
    const timer = setTimeout(next, autoMs);
    return () => clearTimeout(timer);
  }, [autoMs, handId, next]);

  const turn = useMemo<Turn | null>(() => {
    if (toAct === null || !hand || skipping) return null;
    return { seat: toAct, ms: toAct === HERO_SEAT ? HERO_RING_MS : thinkTime(hand, speed), key: `${handId}:${actions}` };
  }, [toAct, handId, actions, speed, skipping]);

  return {
    session,
    hand,
    state,
    scene,
    shown,
    turn,
    heroTurn,
    over,
    ready,
    skipping,
    autoMs,
    grading: missing.length > 0,
    toppingUp,
    act,
    skip: useCallback(() => setSkipping(true), []),
    next,
    topUp,
    settle: book,
  };
}
