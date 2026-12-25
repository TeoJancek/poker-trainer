/**
 * POSTFLOP CONTRACT — drill scenarios, the equity API, coach grading, saved answers and leaks.
 * Pure and JSON-safe. Grading is heuristic coach advice, NOT solver output.
 */
import type { CardId } from '../engine/types';
import type { Result } from '../poker/grading';
import type { Position } from '../poker/positions';

// ───────────── Scenarios ─────────────

export const POSTFLOP_DRILLS = ['cbet', 'vsCbet', 'turn', 'river'] as const;
export type PostflopDrill = (typeof POSTFLOP_DRILLS)[number];

/** Heads-up single-raised pots at 100bb: "<opener>v<caller>". */
export const MATCHUPS = ['BTNvBB', 'COvBB', 'COvBTN'] as const;
export type Matchup = (typeof MATCHUPS)[number];

/** pfr = preflop raiser. */
export type PostflopRole = 'pfr' | 'caller';
export type PostflopStreet = 'flop' | 'turn' | 'river';

/** Bets are fractions of the pot. `raise` is to 3× the bet faced. `allin` can be a bet or a raise. */
export const POSTFLOP_CHOICES = ['fold', 'check', 'call', 'b33', 'b50', 'b75', 'b100', 'raise', 'allin'] as const;
export type PostflopChoice = (typeof POSTFLOP_CHOICES)[number];

/** Earlier actions, out-of-position player first, one list per street. The last street is the one hero acts on. */
export type PostflopLine = PostflopChoice[][];

/** Everything needed to rebuild a question. Its id (scenario.ts) encodes all of it. */
export interface PostflopScenario {
  drill: PostflopDrill;
  matchup: Matchup;
  role: PostflopRole;
  hole: [CardId, CardId];
  /** 3, 4 or 5 cards. */
  board: CardId[];
  line: PostflopLine;
}

export interface PostflopOption {
  choice: PostflopChoice;
  /** "Bet 33%", "Call", "Raise", "All-in". */
  label: string;
  /** Street total after the action (bb), and what it adds. 0 for fold/check. */
  to: number;
  adds: number;
}

/** The situation in chips (bb, rounded to 0.1). */
export interface PostflopSituation {
  street: PostflopStreet;
  hero: Position;
  villain: Position;
  heroInPosition: boolean;
  /** Everything in the middle, including bets on this street. */
  pot: number;
  /** Chips in the middle before this street's betting. */
  potBeforeStreet: number;
  heroStack: number;
  villainStack: number;
  heroBet: number;
  villainBet: number;
  toCall: number;
  options: PostflopOption[];
}

// ───────────── Hands and boards ─────────────

/** The coach's hand groups after the flop. */
export const POSTFLOP_GROUPS = ['monster', 'overpair', 'topPair', 'weakPair', 'strongDraw', 'weakDraw', 'air'] as const;
export type PostflopGroup = (typeof POSTFLOP_GROUPS)[number];

export const POSTFLOP_GROUP_LABELS: Record<PostflopGroup, string> = {
  monster: 'Two pair or better',
  overpair: 'Overpairs',
  topPair: 'Top pair',
  weakPair: 'Weaker pairs',
  strongDraw: 'Strong draws',
  weakDraw: 'Weak draws',
  air: 'Nothing',
};

export interface HandReading {
  group: PostflopGroup;
  /** e.g. "Top pair, top kicker", "Flush draw", "Ace high". */
  label: string;
  /** Straight/flush outs to a better hand (0 on the river). */
  outs: number;
  flushDraw: boolean;
  /** open = 8 outs (open-ended or double gutshot). */
  straightDraw: 'none' | 'gutshot' | 'open';
}

export interface BoardTexture {
  wetness: 'dry' | 'medium' | 'wet';
  suits: 'rainbow' | 'twoTone' | 'monotone';
  paired: boolean;
  connected: boolean;
  /** e.g. "Dry, rainbow, ace-high". */
  label: string;
}

// ───────────── Equity API ─────────────

/** One combo of a range and how often it's there (0..1]. */
export interface WeightedCombo {
  cards: [CardId, CardId];
  weight: number;
}

export interface EquityRequest {
  hole: [CardId, CardId];
  board: CardId[];
  range: WeightedCombo[];
  /** Monte Carlo samples. When fewer runouts exist, every one is counted instead. */
  samples?: number;
  /** Same seed → same answer. */
  seed: number;
}

export interface EquityResult {
  /** 0..1, ties count half. */
  equity: number;
  /** Samples used, and whether every runout was counted. */
  samples: number;
  exact: boolean;
}

// ───────────── Coach analysis ─────────────

export interface OptionAnalysis {
  choice: PostflopChoice;
  result: Result;
  /** Rough EV in bb relative to folding now. */
  ev: number;
  /** Bets and raises: how often villain folds, and hero's equity when called (0..1). */
  foldFrequency?: number;
  equityWhenCalled?: number;
  /** 1–2 plain sentences on why this option is good, OK or a mistake (shown as the feedback). */
  explanation: string;
}

/** Deterministic for a scenario id, so a resumed or reviewed question always grades the same. */
export interface ScenarioAnalysis {
  scenarioId: string;
  /** Hero's equity against villain's estimated range (0..1). */
  equity: number;
  /** Facing a bet: equity needed to call (0..1). */
  potOdds?: number;
  hand: HandReading;
  texture: BoardTexture;
  /** Hero's whole range against villain's (0..1); > 0.5 = the board favours hero. */
  rangeEquity: number;
  /** Same order as PostflopSituation.options. */
  options: OptionAnalysis[];
  best: PostflopChoice;
}

export const POSTFLOP_RESULT_LABELS: Record<Result, string> = { correct: 'Good', mixed: 'OK', mistake: 'Mistake' };

// ───────────── Saved answers ─────────────

export interface PostflopRecord {
  id: string;
  /** Unix ms */
  ts: number;
  scenarioId: string;
  group: PostflopGroup;
  choice: PostflopChoice;
  best: PostflopChoice;
  result: Result;
  /** Rounded to 0.01. */
  equity: number;
  /** Same meaning as HistoryRecord.source; unset = the postflop trainer. */
  source?: 'lesson' | 'review' | 'daily' | 'play';
  lessonId?: string;
}

/** Which questions to deal. Empty lists = all. */
export interface PostflopDrillConfig {
  drills: PostflopDrill[];
  matchups: Matchup[];
  roles?: PostflopRole[];
  groups?: PostflopGroup[];
  /** Only questions where hero faces a bet (true) or doesn't (false). */
  facingBet?: boolean;
  label?: string;
}

/** The postflop trainer session on screen, saved so it survives a reload. */
export interface PostflopSnapshot {
  /** JSON of the drill config. */
  key: string;
  scenarioId: string;
  /** Set once answered. */
  choice?: PostflopChoice;
  hands: number;
  score: number;
  dealCount: number;
  updatedAt: number;
}

export interface PostflopData {
  /** Oldest first. */
  records: PostflopRecord[];
  sessions: Record<string, PostflopSnapshot>;
}

// ───────────── Leaks ─────────────

export const POSTFLOP_DIRECTIONS = ['overFold', 'overCall', 'tooPassive', 'tooAggressive', 'wrongSize'] as const;
export type PostflopDirection = (typeof POSTFLOP_DIRECTIONS)[number];

export interface PostflopLeak {
  /** Stable: built from the slice. */
  id: string;
  severity: 'big' | 'medium' | 'small';
  severityScore: number;
  direction: PostflopDirection;
  /** "River bets: folding too much" */
  title: string;
  /** "You over-fold to river bets — 3 of 9 good." */
  sentence: string;
  hands: number;
  /** 0..100, OK counts half. */
  accuracy: number;
  drill: PostflopDrillConfig;
  examples: { scenarioId: string; choice: PostflopChoice; result: Result }[];
  lessonId: string;
}

export const POSTFLOP_LESSON_IDS = { equity: 'postflop-equity', cbet: 'postflop-cbet', barrel: 'postflop-barrel' } as const;
