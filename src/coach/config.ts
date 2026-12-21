/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  LEAK FINDER KNOBS — thresholds and weights. Tweak freely; tests in      │
 * │  leaks.test.ts describe what each one does.                              │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

/** Weight of one checkup answer (blind, no feedback → the most honest signal). */
export const CHECKUP_WEIGHT = 1;
/**
 * Weight of one training answer (trainer, lesson quizzes, daily drill). Only the FIRST answer to
 * each spot type in a session counts (before that session's feedback taught you the answer).
 * Review-deck answers never count (they are hands you were already shown).
 */
export const TRAINING_WEIGHT = 0.5;
/** Training answers older than this many days are ignored by the leak finder. */
export const TRAINING_WINDOW_DAYS = 30;
/** A new session starts after this many minutes without an answer. */
export const SESSION_GAP_MINUTES = 30;

/** A slice needs at least this many (weighted) hands before it can be called a leak or strength. */
export const MIN_GROUP_HANDS = 8;
/**
 * Leak rule: a slice is a leak when its accuracy is at least this many percentage points below your
 * overall accuracy (and it has ≥ MIN_GROUP_HANDS hands and at least one miss). 15 pp is about one
 * standard error for an 8–10 hand sample around 70–80% accuracy: small enough that a real leak
 * (e.g. 50% vs 80%) is always caught, while the 8-hand minimum, the severity score and the
 * de-duplication keep one unlucky hand from turning into a "Big leak".
 */
export const LEAK_GAP_PP = 15;
/** Strength rule: at least this accurate (and at least as good as overall). */
export const STRENGTH_MIN_ACCURACY = 85;
/** At most this many leaks / strengths in a report. */
export const MAX_LEAKS = 6;
export const MAX_STRENGTHS = 3;

// ───────────────────────────── Mistake cost ─────────────────────────────
/**
 * mistakeCost(spot, freqs, action), per answer, 0 … 1.5 (see leaks.ts):
 *   gap  = (freq[main action] − freq[chosen]) / 100
 *   Mistake (chosen 0%):           MISTAKE_COST_BASE + (1 − MISTAKE_COST_BASE) × gap   → 0.5 … 1
 *   Mixed   (chosen sometimes):    MIXED_COST_FACTOR × gap                              → 0 … 0.5
 *   × FOLDED_RAISE_MULTIPLIER when you folded and the main play was a raise / all-in.
 * So a mixed answer always costs less than a mistake, and folding a hand that should 3-bet
 * (1.5) costs clearly more than a borderline call/fold slip (≈ 0.1–0.25).
 */
export const MISTAKE_COST_BASE = 0.5;
export const MIXED_COST_FACTOR = 0.5;
export const FOLDED_RAISE_MULTIPLIER = 1.5;

// ───────────────────────────── Severity ─────────────────────────────
/**
 * severityScore = gap (pp below overall) × average cost per answer in the slice × size factor,
 *   size factor = min(SEVERITY_SIZE_CAP, √(hands / MIN_GROUP_HANDS))  (8 hands → 1, 18 → 1.5, 32+ → 2)
 * i.e. how far below your level it is × how expensive the misses are × how often it comes up.
 * Examples: 40 pp gap, half the hands folded where you should 3-bet (avg cost 0.75), 8 hands → 30 (big);
 *           20 pp gap, avg cost 0.35, 10 hands → 7.8 (medium); 16 pp gap, mostly mixed slips
 *           (avg cost 0.15) → 2.4 (small).
 */
export const SEVERITY_SIZE_CAP = 2;
/** severityScore ≥ this → Big leak. */
export const SEVERITY_BIG = 12;
/** severityScore ≥ this → Medium leak (below → Small). */
export const SEVERITY_MEDIUM = 5;

// ───────────────────────────── De-duplication ─────────────────────────────
/**
 * A broader leak (e.g. "BB Defense") is dropped when a narrower flagged slice inside it
 * ("Suited kings & queens · BB Defense") accounts for at least this share of its missed mass.
 * Two partly-overlapping leaks: the less severe one is dropped when ≥ this share of its missed
 * mass is shared with a more severe leak already reported.
 */
export const DEDUP_EXPLAINED_SHARE = 0.6;
/** A narrower leak is only kept next to its flagged parent if it is at least this many pp worse. */
export const DEDUP_NARROWER_EXTRA_PP = 10;

/**
 * Storage: besides single-dimension slices and leak slices, a report keeps at most this many other
 * slices (≥ MIN_GROUP_HANDS hands, largest first) for later comparisons. ~250 bytes each.
 */
export const MAX_STORED_EXTRA_SLICES = 24;

/** Example missed hands per leak. */
export const MAX_LEAK_EXAMPLES = 3;

// ───────────────────────────── Checkup dealing ─────────────────────────────
/**
 * A hand is "trivial" (never dealt in a checkup) when its main action is played at least this
 * often AND every hand within CHECKUP_TRIVIAL_RADIUS grid cells has the same main action.
 */
export const CHECKUP_PURE_FREQ = 99.5;
export const CHECKUP_TRIVIAL_RADIUS = 2;

// ───────────────────────────── Overall leak ─────────────────────────────
/**
 * The leak rule is relative (a slice vs your own overall level), so a player who is equally bad
 * everywhere would get no leak at all. Extra rule: when the checkup's overall accuracy is below
 * GLOBAL_LEAK_MAX_ACCURACY and one direction holds at least GLOBAL_LEAK_DIRECTION_SHARE of all
 * missed mass, an overall leak is added ("You fold too often across the board"), unless a leak in
 * that direction is already reported. Its severity uses the gap to STRENGTH_MIN_ACCURACY.
 */
export const GLOBAL_LEAK_MAX_ACCURACY = 70;
export const GLOBAL_LEAK_DIRECTION_SHARE = 0.6;

// ───────────────────────────── Fixed leaks ─────────────────────────────
/**
 * A leak from the previous report only counts as fixed (report line + "Leak fixed" badge) when the
 * new report is a full checkup (not Quick), has at least FIX_MIN_CHECKUP_HANDS checkup hands in that
 * slice, no longer flags it, and the slice improved by at least FIX_MIN_IMPROVEMENT_PP.
 */
export const FIX_MIN_CHECKUP_HANDS = 4;
export const FIX_MIN_IMPROVEMENT_PP = 10;
