/**
 * PLAY CONTRACT — hands against bots, cash and Sit & Go sessions, and the coach's grades. Pure and JSON-safe.
 *
 * Amounts are chips (integers). Cash: CHIPS_PER_BB (100) per big blind. Sit & Go: real tournament chips.
 * The human ("hero") always has seat 0, in sessions and in hands. Play money only.
 */
import type { BotStyle } from '../bots/types';
import type { CardId, Street } from '../engine/types';
import type { HandClass } from '../poker/cards';
import type { Result } from '../poker/grading';
import type { ActionKind } from '../poker/spots';
import type { PostflopChoice, PostflopGroup } from '../postflop/types';

export const PLAY_GAMES = ['cash', 'sng'] as const;
export type PlayGame = (typeof PLAY_GAMES)[number];

export const PLAY_SPEEDS = ['normal', 'fast'] as const;
export type PlaySpeed = (typeof PLAY_SPEEDS)[number];

export interface PlaySettings {
  speed: PlaySpeed;
  /** Show the coach's grade right after each decision. Off: only in the hand review. */
  coach: boolean;
}
export const DEFAULT_PLAY_SETTINGS: PlaySettings = { speed: 'normal', coach: true };

export const HERO_ID = 'hero';
export const HERO_SEAT = 0;

/** A seat at the table. `style` is missing for the human. */
export interface PlaySeat {
  id: string;
  name: string;
  style?: BotStyle;
  /** In a session: chips now (0 = out of the Sit & Go). In a hand: chips before the blinds. */
  stack: number;
}

// ───────────── The coach ─────────────

/** How a decision was judged: a preflop chart, a push/fold chart, the postflop coach, or equity against pot odds. */
export type GradeBasis = 'chart' | 'pushfold' | 'postflop' | 'equity';

export interface LiveGrade {
  result: Result;
  basis: GradeBasis;
  /** What the coach prefers, as a button would say it: "Raise to 7.5bb", "Fold", "Bet 50%". */
  best: string;
  /** 1–2 plain sentences about the action that was taken. */
  explanation: string;
  /** Roughly what the action cost compared with the best one, in big blinds (0 when it was fine). Orders the biggest mistakes. */
  cost: number;
  /** 0..1 */
  equity?: number;
  /** Facing a bet: the equity needed to call (0..1). */
  potOdds?: number;
  /** "Top pair, top kicker", "Flush draw"; preflop the hand class ("AKs"). */
  hand?: string;
  /**
   * The training question this decision matches, when there is a close one. The answer then counts in the
   * coach (history, leaks, review deck) like other training. Missing for spots the drills don't cover.
   */
  training?: PreflopTraining | PostflopTraining;
}
export interface PreflopTraining {
  kind: 'preflop';
  spotId: string;
  hand: HandClass;
  action: ActionKind;
}
export interface PostflopTraining {
  kind: 'postflop';
  scenarioId: string;
  choice: PostflopChoice;
  best: PostflopChoice;
  group: PostflopGroup;
  result: Result;
  equity: number;
}

/** One of hero's decisions in a hand. */
export interface Decision {
  /** Index in HandRecord.actions of the action that was graded. */
  index: number;
  street: Street;
  grade: LiveGrade;
}

// ───────────── Hands ─────────────

/**
 * One hand, compact and complete: the engine rebuilds every step from it (table.ts).
 * The same format is used for the hand in progress and for the saved ones.
 */
export interface HandRecord {
  id: string;
  /** The session it was played in. */
  sessionId: string;
  ts: number;
  game: PlayGame;
  /** Number of this hand in its session, from 1. */
  number: number;
  /** Only the players dealt in, clockwise; hero first. */
  seats: PlaySeat[];
  button: number;
  smallBlind: number;
  bigBlind: number;
  /** In dealing order: two per seat, then the five board cards (also those that weren't reached). */
  cards: CardId[];
  /** Space-separated: f fold, x check, c call, b250 bet to 250, r750 raise to 750. */
  actions: string;
  decisions: Decision[];
  /** Hero's chips won or lost. Set when the hand is over. */
  net?: number;
}

// ───────────── Sessions ─────────────

interface SessionBase {
  id: string;
  startedAt: number;
  updatedAt: number;
  /** Hero first, then clockwise. Always 6; a Sit & Go keeps busted players with stack 0. */
  seats: PlaySeat[];
  /** Index in `seats` of the button for the next hand (or the one in progress). */
  button: number;
  /** Finished hands. */
  hands: number;
  /** The hand in progress. */
  hand?: HandRecord;
}

export interface CashSession extends SessionBase {
  game: 'cash';
  /** Chips hero has bought in total (first buy-in, rebuys and top-ups). */
  bought: number;
}

export interface SngSession extends SessionBase {
  game: 'sng';
  /** Ids of busted players, first one out first. */
  out: string[];
  /** Hero's final place (1–6). Set when the tournament is over for hero. */
  place?: number;
}

export type PlaySession = CashSession | SngSession;

/** A finished cash session. */
export interface CashResult {
  id: string;
  ts: number;
  hands: number;
  /** Chips won or lost. */
  net: number;
}

export interface SngResult {
  id: string;
  ts: number;
  hands: number;
  place: number;
  /** Play-money prize (0 out of the money). */
  prize: number;
}

/** Everything play mode saves. */
export interface PlayData {
  cash?: CashSession;
  sng?: SngSession;
  /** The last MAX_HANDS finished hands, oldest first. */
  hands: HandRecord[];
  /** Oldest first. */
  cashLog: CashResult[];
  sngLog: SngResult[];
}

export const MAX_HANDS = 200;
export const MAX_SESSION_LOG = 500;
