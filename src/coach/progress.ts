/** Data for the Progress screen charts. OWNER: Agent B. Pure functions. STUB bodies. */
import type { HistoryRecord } from '../poker/history';
import type { SpotType } from '../poker/spots';
import type { Summary } from '../poker/stats';
import type { LocalDate } from './types';

export interface RatingPoint {
  date: LocalDate;
  /** Rating at the end of that day. */
  rating: number;
  hands: number;
}

/**
 * End-of-day rating for each day with answers, reconstructed backwards from the current rating
 * (history may have been trimmed, so the start isn't necessarily 1000).
 */
export function ratingSeries(_history: readonly HistoryRecord[], _currentRating: number): RatingPoint[] {
  return [];
}

export interface WeeklySpotType {
  spotType: SpotType;
  thisWeek?: Summary;
  lastWeek?: Summary;
}

/** Accuracy per spot type this week (Mon–today) vs last week. Only spot types with hands in either. */
export function weeklyBySpotType(_history: readonly HistoryRecord[], _today: LocalDate): WeeklySpotType[] {
  return [];
}

/** Hands answered per local day (for the calendar heatmap). */
export function handsPerDay(_history: readonly HistoryRecord[]): Record<LocalDate, number> {
  return {};
}
