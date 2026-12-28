/** Data for the Progress screen charts. OWNER: Agent B. Pure functions. */
import type { HistoryRecord } from '../poker/history';
import { ALL_SPOT_TYPES, type SpotType } from '../poker/spots';
import { summarize, type Summary } from '../poker/stats';
import { addDays, startOfWeek, toLocalDate } from './dates';
import type { LocalDate } from './types';

export interface RatingPoint {
  date: LocalDate;
  /** Rating at the end of that day. */
  rating: number;
  hands: number;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

const byTime = (history: readonly HistoryRecord[]) => [...history].sort((a, b) => a.ts - b.ts);

/**
 * End-of-day rating for each day with answers, reconstructed backwards from the current rating
 * (history may have been trimmed, so the start isn't necessarily 1000). Oldest day first.
 */
export function ratingSeries(history: readonly HistoryRecord[], currentRating: number): RatingPoint[] {
  const days: { date: LocalDate; delta: number; hands: number }[] = [];
  for (const rec of byTime(history)) {
    const date = toLocalDate(rec.ts);
    const last = days[days.length - 1];
    if (last && last.date === date) {
      last.delta += rec.ratingDelta;
      last.hands++;
    } else days.push({ date, delta: rec.ratingDelta, hands: 1 });
  }
  const points: RatingPoint[] = new Array(days.length);
  let rating = currentRating;
  for (let i = days.length - 1; i >= 0; i--) {
    points[i] = { date: days[i].date, rating: round1(rating), hands: days[i].hands };
    rating -= days[i].delta;
  }
  return points;
}

export interface WeeklySpotType {
  spotType: SpotType;
  thisWeek?: Summary;
  lastWeek?: Summary;
}

/** This week = Monday..today; last week = the Monday..Sunday before (local dates). */
export function weekRanges(today: LocalDate): { thisWeek: [LocalDate, LocalDate]; lastWeek: [LocalDate, LocalDate] } {
  const monday = startOfWeek(today);
  return { thisWeek: [monday, today], lastWeek: [addDays(monday, -7), addDays(monday, -1)] };
}

/** Accuracy per spot type this week (Mon–today) vs last week. Only spot types with hands in either. */
export function weeklyBySpotType(history: readonly HistoryRecord[], today: LocalDate): WeeklySpotType[] {
  const { thisWeek, lastWeek } = weekRanges(today);
  const buckets = new Map<SpotType, { thisWeek: HistoryRecord[]; lastWeek: HistoryRecord[] }>();
  for (const rec of history) {
    const d = toLocalDate(rec.ts);
    const which = d >= thisWeek[0] && d <= thisWeek[1] ? 'thisWeek' : d >= lastWeek[0] && d <= lastWeek[1] ? 'lastWeek' : undefined;
    if (!which) continue;
    let b = buckets.get(rec.spotType);
    if (!b) buckets.set(rec.spotType, (b = { thisWeek: [], lastWeek: [] }));
    b[which].push(rec);
  }
  return ALL_SPOT_TYPES.flatMap((spotType) => {
    const b = buckets.get(spotType);
    if (!b) return [];
    return [
      {
        spotType,
        ...(b.thisWeek.length ? { thisWeek: summarize(b.thisWeek) } : {}),
        ...(b.lastWeek.length ? { lastWeek: summarize(b.lastWeek) } : {}),
      },
    ];
  });
}

/** Hands answered per local day (for the calendar heatmap). */
export function handsPerDay(history: readonly Pick<HistoryRecord, 'ts'>[]): Record<LocalDate, number> {
  const out: Record<LocalDate, number> = {};
  for (const rec of history) {
    const d = toLocalDate(rec.ts);
    out[d] = (out[d] ?? 0) + 1;
  }
  return out;
}

/** Overall accuracy this week vs last week (all spot types), for a headline stat. */
export function weeklyTotals(history: readonly HistoryRecord[], today: LocalDate): { thisWeek: Summary; lastWeek: Summary } {
  const { thisWeek, lastWeek } = weekRanges(today);
  const inRange = (r: HistoryRecord, [a, b]: [LocalDate, LocalDate]) => {
    const d = toLocalDate(r.ts);
    return d >= a && d <= b;
  };
  return { thisWeek: summarize(history.filter((r) => inRange(r, thisWeek))), lastWeek: summarize(history.filter((r) => inRange(r, lastWeek))) };
}
