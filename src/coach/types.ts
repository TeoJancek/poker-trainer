/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  v3 "coach" CONTRACT — shared types and tunable constants.               │
 * │  Checkups, the leak report, the review deck, the daily drill, badges.    │
 * │  Every module in src/coach builds against these types.                   │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * All of it is plain JSON (saved in localStorage, exported/imported). Pure — no React, no DOM.
 */
import type { Card, HandClass } from '../poker/cards';
import type { DrillConfig } from '../poker/drill';
import type { Result } from '../poker/grading';
import type { Position } from '../poker/positions';
import type { Depth } from '../poker/sizes';
import type { ActionKind, SpotType } from '../poker/spots';
import type { PostflopChoice } from '../postflop/types';

/** A calendar day in the device's local time zone, "YYYY-MM-DD" (e.g. Europe/Bratislava). */
export type LocalDate = string;

// ───────────────────────────── Hand groups ─────────────────────────────

/**
 * Every one of the 169 hand classes belongs to exactly one group (see handGroups.ts):
 *   pairSmall 22–66 · pairMedium 77–TT · pairBig JJ–AA · suitedAce A2s–AKs ·
 *   suitedKingQueen K2s–KQs, Q2s–QJs · suitedConnector suited J-high and lower with a gap ≤ 2
 *   (JTs, J9s, J8s, T9s … 32s) · offsuitBroadway two cards T+ offsuit (ATo+, KTo+, QTo+, JTo) ·
 *   offsuitAce A2o–A9o · junk everything else.
 */
export const HAND_GROUPS = [
  'pairSmall',
  'pairMedium',
  'pairBig',
  'suitedAce',
  'suitedKingQueen',
  'suitedConnector',
  'offsuitBroadway',
  'offsuitAce',
  'junk',
] as const;
export type HandGroup = (typeof HAND_GROUPS)[number];

// ───────────────────────────── Mistake direction ─────────────────────────────

/**
 * Which way a wrong (or mixed) answer missed, compared with the highest-frequency action:
 *  - tooTight:      folded when the main play continues (call / raise / jam)
 *  - tooLoose:      continued when the main play is fold. Includes opening a fold hand in RFI
 *                   (raising is the only way to continue there) and calling/overlimping a fold.
 *  - tooPassive:    continued, but less aggressively than the main play (call instead of 3-bet,
 *                   check instead of raise in the BB, call instead of jam)
 *  - tooAggressive: raised when the main play is call, check or fold (3-betting/squeezing/4-betting
 *                   a hand that should call or fold; jamming instead of calling)
 */
export const DIRECTIONS = ['tooTight', 'tooLoose', 'tooPassive', 'tooAggressive'] as const;
export type Direction = (typeof DIRECTIONS)[number];

// ───────────────────────────── Situations / slices ─────────────────────────────

/** Opener / main villain seat bucket: early (UTG, HJ), late (CO, BTN), blind (SB). */
export const VILLAIN_BUCKETS = ['early', 'late', 'blind'] as const;
export type VillainBucket = (typeof VILLAIN_BUCKETS)[number];

/**
 * A slice = a subset of answers, defined by any combination of these filters (all optional,
 * all must match). The leak finder evaluates a fixed list of slice "shapes" (in leaks.ts).
 */
export interface SliceFilter {
  spotType?: SpotType;
  hero?: Position;
  /** Hero is in position post-flop vs the main villain (RFI has no villain → never matches). */
  inPosition?: boolean;
  villainBucket?: VillainBucket;
  handGroup?: HandGroup;
}

/** Aggregated numbers for one slice. "Weighted" = checkup answers × CHECKUP_WEIGHT + training × TRAINING_WEIGHT. */
export interface SliceStat {
  /** Deterministic key built from the filter, e.g. "spotType=bbDefense|handGroup=suitedKingQueen". */
  key: string;
  filter: SliceFilter;
  /** Weighted number of hands. */
  hands: number;
  /** Unweighted counts. */
  checkupHands: number;
  trainingHands: number;
  /** Weighted credit (correct 1, mixed ½). accuracy = score / hands × 100. */
  score: number;
  accuracy: number;
  /** Weighted "missed" mass per direction (a mistake counts 1, a mixed answer ½). */
  directions: Record<Direction, number>;
  /** Weighted sum of per-answer mistake costs (see leaks.ts mistakeCost). */
  cost: number;
}

// ───────────────────────────── Leak report ─────────────────────────────

export const SEVERITIES = ['big', 'medium', 'small'] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface LeakExample {
  spotId: string;
  hand: HandClass;
  /** What you did. */
  action: ActionKind;
  result: Result;
}

export interface Leak {
  /**
   * = the slice key (stable across reports, so leaks can be compared/“fixed”).
   * An empty filter ({}, key "") is an overall leak: one direction across the board.
   */
  id: string;
  filter: SliceFilter;
  severity: Severity;
  /** Higher = worse; used for ordering. */
  severityScore: number;
  /** The dominant direction of the misses in this slice. */
  direction: Direction;
  /** True when no direction holds most of the misses (the sentence then says "You misplay …"). */
  mixed?: boolean;
  /** Short heading, e.g. "Suited kings · BB defense vs late opens". */
  title: string;
  /** Plain English, e.g. "You fold suited kings in the BB vs late-position opens too often — 3 of 9 correct." */
  sentence: string;
  /** Weighted hands and accuracy in this slice; overall accuracy minus this, in percentage points. */
  hands: number;
  accuracy: number;
  gap: number;
  /** "3 of 9 correct" uses these (rounded weighted values). */
  correctCount: number;
  /** Up to 3 hands you missed (checkup answers first). */
  examples: LeakExample[];
  /** "Fix it": a drill of exactly this group/spot. */
  drill: DrillConfig;
  /** Related lesson id (src/learn/lessons.ts). */
  lessonId?: string;
}

export interface Strength {
  id: string;
  filter: SliceFilter;
  title: string;
  /** e.g. "You play pocket pairs very well — 92% over 14 hands." */
  sentence: string;
  hands: number;
  accuracy: number;
}

export type CheckupKind = 'full' | 'quick';
/** core = RFI, vs Open, BB Defense, vs 3-bet. all = every spot type. With a short stack both are every type of that depth. */
export type CheckupScope = 'core' | 'all';

export interface LeakReport {
  id: string;
  createdAt: number;
  date: LocalDate;
  checkupId: string;
  kind: CheckupKind;
  scope: CheckupScope;
  /** Stack depth in bb; unset = 100bb. Everything in the report is about this depth only. */
  stack?: Depth;
  /** "low" for a quick (30-hand) checkup — the UI says it's less reliable. */
  reliability: 'normal' | 'low';
  /** The checkup itself (unweighted): hands and accuracy (0..100, mixed = ½). This is the report's score. */
  checkupHands: number;
  score: number;
  /** Combined (weighted) overall accuracy the leak rule compares slices against. */
  overallAccuracy: number;
  /** Training answers used as the second source (unweighted count). */
  trainingHands: number;
  /** One-sentence verdict for the hero card. */
  verdict: string;
  /** Ordered by severity (worst first). Empty + notEnoughData = "Not enough data yet". */
  leaks: Leak[];
  strengths: Strength[];
  notEnoughData: boolean;
  /** Per-spot-type, per-position, per-hand-group and IP/OOP stats — kept for comparing checkups. */
  slices: SliceStat[];
}

/** "BB defense: 54% → 78% since last checkup". */
export interface ReportComparison {
  key: string;
  label: string;
  before: number;
  after: number;
  delta: number;
}

// ───────────────────────────── Checkup run ─────────────────────────────

export interface CheckupItem {
  spotId: string;
  hand: HandClass;
  cards: [Card, Card];
}

export interface CheckupAnswer {
  action: ActionKind;
  result: Result;
  ratingDelta: number;
  ts: number;
}

/**
 * A checkup in progress. No feedback, so the hand on screen is simply items[answers.length].
 * All answered (answers.length === items.length) → the report can be generated.
 */
export interface CheckupRun {
  id: string;
  kind: CheckupKind;
  scope: CheckupScope;
  /** Stack depth in bb; unset = 100bb. */
  stack?: Depth;
  items: CheckupItem[];
  answers: CheckupAnswer[];
  startedAt: number;
  updatedAt: number;
}

// ───────────────────────────── Review deck (spaced repetition) ─────────────────────────────

export interface ReviewCard {
  /** reviewCardId(spotId, hand) = "spotId|hand". The spot id holds the stack depth, so every depth has its own card. */
  id: string;
  /** A preflop spot id, or a postflop scenario id. */
  spotId: string;
  hand: HandClass;
  /** Index into REVIEW_INTERVALS of the interval the card is currently waiting out. */
  step: number;
  due: LocalDate;
  addedAt: number;
  lastReviewedAt?: number;
  /** Times it was answered wrong again after being added. */
  lapses: number;
  reviews: number;
}

export interface ReviewDeck {
  cards: Record<string, ReviewCard>;
  /** Cards that passed their last (30-day) review and left the deck. */
  retired: number;
}

// ───────────────────────────── Hand sequences (review sessions + daily drill) ─────────────────────────────

export type DeckItemOrigin = 'review' | 'leak' | 'weak';

export interface DeckItem {
  /** A preflop spot id, or a postflop scenario id (see isScenarioId). */
  spotId: string;
  hand: HandClass;
  cards: [Card, Card];
  origin: DeckItemOrigin;
  /** For origin "review": the card being reviewed. */
  reviewCardId?: string;
  /** For origin "leak" / "weak": what it targets, e.g. the leak title or "BB Defense". */
  target?: string;
  /** For origin "leak": the leak id. */
  leakId?: string;
}

export interface DeckAnswer {
  action: ActionKind;
  /** Postflop items: the exact choice (`action` is then its nearest preflop kind). */
  choice?: PostflopChoice;
  result: Result;
  ratingDelta: number;
  ts: number;
}

/** Like a lesson quiz run: answers.length > position → the feedback for the hand on screen is showing. */
export interface DeckRun {
  id: string;
  kind: 'review' | 'daily';
  /** The local day it was built for. A daily run from an earlier day is discarded. */
  date: LocalDate;
  items: DeckItem[];
  answers: DeckAnswer[];
  position: number;
  finished: boolean;
  startedAt: number;
  updatedAt: number;
}

export interface DailyDayResult {
  score: number;
  total: number;
  completedAt: number;
  /** Summary line, e.g. "8/10 — BB defense improving". */
  summary: string;
}

export interface DailyState {
  /** Today's drill (or the last one built). */
  run?: DeckRun;
  /** Completed daily drills by local date (streak + calendar). */
  days: Record<LocalDate, DailyDayResult>;
}

// ───────────────────────────── Badges ─────────────────────────────

export const BADGE_IDS = [
  'firstCheckup',
  'hands100',
  'hands500',
  'hands1000',
  'streak7',
  'streak30',
  'perfectQuiz',
  'leakFixed',
] as const;
export type BadgeId = (typeof BADGE_IDS)[number];

/** Earned badges: id → unix ms when earned. Never un-earned (except by Reset progress). */
export type EarnedBadges = Partial<Record<BadgeId, number>>;

// ───────────────────────────── Tunable constants ─────────────────────────────

/** Checkup lengths. */
export const CHECKUP_LENGTH: Record<CheckupKind, number> = { full: 60, quick: 30 };

/** Spaced repetition: days until due after each successful step. Passing the last step retires the card. */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const;

/** Daily drill: 10 hands, up to 5 of them due review cards, the rest from top leaks / weakest spots. */
export const DAILY_LENGTH = 10;
export const DAILY_MAX_REVIEW = 5;

/** A Home nudge to take a checkup when the last one is older than this (or there is none). */
export const CHECKUP_NUDGE_DAYS = 21;

/** Reports kept on the device (oldest dropped first). */
export const MAX_REPORTS = 50;
