/** What the hand review shows about many hands: sessions, filters, the biggest mistakes and the summary. Pure. */
import { addDays, toLocalDate } from '../../coach/dates';
import type { LocalDate } from '../../coach/types';
import { STREETS, type Street } from '../../engine/types';
import { sngPrize } from '../../play/session';
import { HERO_SEAT, PLAY_GAMES, type Decision, type HandRecord, type PlayData, type PlayGame } from '../../play/types';
import { RESULT_SCORE } from '../../poker/grading';
import { formatDate } from '../report/format';
import { inBb, replayOf } from './replay';

export const GAME_LABELS: Record<PlayGame, string> = { cash: 'Cash game', sng: 'Sit & Go' };

// ───────────── Sessions ─────────────

export interface SessionInfo {
  id: string;
  game: PlayGame;
  /** Time of its first saved hand. */
  ts: number;
  /** Saved hands. */
  count: number;
  /** All hands played in it: more than `count` when the oldest ones have been dropped. */
  played: number;
}

/** Newest first. */
export function sessionsOf(hands: readonly HandRecord[]): SessionInfo[] {
  const byId = new Map<string, SessionInfo>();
  for (const h of hands) {
    const s = byId.get(h.sessionId);
    if (!s) byId.set(h.sessionId, { id: h.sessionId, game: h.game, ts: h.ts, count: 1, played: h.number });
    else {
      s.count++;
      s.ts = Math.min(s.ts, h.ts);
      s.played = Math.max(s.played, h.number);
    }
  }
  return [...byId.values()].sort((a, b) => b.ts - a.ts);
}

/** "today, 18:20", "yesterday, 09:05", "24 Dec, 18:20" */
export function whenText(ts: number, today: LocalDate): string {
  const day = toLocalDate(ts);
  const name = day === today ? 'today' : day === addDays(today, -1) ? 'yesterday' : formatDate(day, today);
  return `${name}, ${new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

// ───────────── Filters (all in the link, so Back restores them) ─────────────

export const HAND_VIEWS = ['all', 'mistakes', 'big'] as const;
/** Which hands the list shows. */
export type HandView = (typeof HAND_VIEWS)[number];

export interface HandFilter {
  /** 'latest', 'all' or a session id. */
  session: string;
  game: PlayGame | 'all';
  view: HandView;
}

const oneOf = <T extends string>(list: readonly T[], v: string | null): v is T => (list as readonly (string | null)[]).includes(v);

export function filterFromParams(params: URLSearchParams): HandFilter {
  const game = params.get('game');
  const view = params.get('show');
  return { session: params.get('session') || 'latest', game: oneOf(PLAY_GAMES, game) ? game : 'all', view: oneOf(HAND_VIEWS, view) ? view : 'all' };
}

export function filterToParams({ session, game, view }: HandFilter): Record<string, string> {
  return { ...(session !== 'latest' ? { session } : {}), ...(game !== 'all' ? { game } : {}), ...(view !== 'all' ? { show: view } : {}) };
}

/** The hands of the chosen session(s) and game, oldest first. */
export function handsInScope(hands: readonly HandRecord[], { session, game }: HandFilter): HandRecord[] {
  const inGame = game === 'all' ? [...hands] : hands.filter((h) => h.game === game);
  if (session === 'all') return inGame;
  const id = session === 'latest' ? sessionsOf(inGame)[0]?.id : session;
  return inGame.filter((h) => h.sessionId === id);
}

export const hasMistake = (hand: HandRecord): boolean => hand.decisions.some((d) => d.grade.result === 'mistake');

const BIG_POT_BB = 20;

/** A pot of 20bb (or a third of all chips when a Sit & Go gets short) that you put chips in, blinds aside. */
export function isBigPot(hand: HandRecord): boolean {
  const replay = replayOf(hand);
  if (!replay) return false;
  const chips = hand.seats.reduce((sum, s) => sum + s.stack, 0);
  const joined = replay.steps.some((s) => s.action?.seat === HERO_SEAT && s.action.added > 0);
  return joined && replay.totalPot >= Math.min(BIG_POT_BB * hand.bigBlind, chips / 3);
}

export function handsInView(hands: readonly HandRecord[], view: HandView): HandRecord[] {
  return view === 'mistakes' ? hands.filter(hasMistake) : view === 'big' ? hands.filter(isBigPot) : [...hands];
}

// ───────────── Biggest mistakes ─────────────

export interface GradedDecision {
  hand: HandRecord;
  decision: Decision;
}

const MAX_BIGGEST = 5;
const FEW_MISTAKES = 3;
/** An OK decision has to cost at least this much (bb) to be listed. */
const COSTLY = 0.5;

/** The costliest mistakes, newest first when equal. With fewer than three, costly OK decisions fill up to three. */
export function biggestMistakes(hands: readonly HandRecord[]): GradedDecision[] {
  const byCost = (result: Decision['grade']['result']) =>
    [...hands]
      .reverse()
      .filter((hand) => replayOf(hand)) // a hand that can't be opened helps nobody
      .flatMap((hand) => hand.decisions.filter((d) => d.grade.result === result).map((decision) => ({ hand, decision })))
      .sort((a, b) => b.decision.grade.cost - a.decision.grade.cost);
  const mistakes = byCost('mistake').slice(0, MAX_BIGGEST);
  if (mistakes.length >= FEW_MISTAKES) return mistakes;
  const costly = byCost('mixed').filter((d) => d.decision.grade.cost >= COSTLY);
  return [...mistakes, ...costly.slice(0, FEW_MISTAKES - mistakes.length)];
}

// ───────────── Summary ─────────────

export interface GradeCounts {
  correct: number;
  mixed: number;
  mistake: number;
}
const noGrades = (): GradeCounts => ({ correct: 0, mixed: 0, mistake: 0 });
export const gradeTotal = (c: GradeCounts): number => c.correct + c.mixed + c.mistake;

/** 0..100, OK counts half; null without decisions. */
export function gradeAccuracy(c: GradeCounts): number | null {
  const total = gradeTotal(c);
  return total ? ((c.correct * RESULT_SCORE.correct + c.mixed * RESULT_SCORE.mixed + c.mistake * RESULT_SCORE.mistake) / total) * 100 : null;
}

export interface SngOutcome {
  id: string;
  /** Missing while it's still being played, or when it was abandoned. */
  place?: number;
  prize?: number;
  playing: boolean;
}

export interface HandsSummary {
  hands: number;
  /** Missing when there are no cash hands. */
  cash?: { hands: number; net: number; per100: number };
  sngs: SngOutcome[];
  grades: GradeCounts;
  byStreet: Record<Street, GradeCounts>;
}

/** Chips hero won in a hand; 0 for a damaged one. */
export const netOf = (hand: HandRecord): number => hand.net ?? replayOf(hand)?.final.result?.net[HERO_SEAT] ?? 0;

export function summarize(hands: readonly HandRecord[], play: Pick<PlayData, 'sng' | 'sngLog'>): HandsSummary {
  const grades = noGrades();
  const byStreet: Record<Street, GradeCounts> = { preflop: noGrades(), flop: noGrades(), turn: noGrades(), river: noGrades() };
  for (const { decisions } of hands) {
    for (const { street, grade } of decisions) {
      grades[grade.result]++;
      byStreet[street][grade.result]++;
    }
  }
  const cash = hands.filter((h) => h.game === 'cash');
  const net = cash.reduce((sum, h) => sum + inBb(h, netOf(h)), 0);
  const sngs = [...new Set(hands.filter((h) => h.game === 'sng').map((h) => h.sessionId))].map((id): SngOutcome => {
    const place = play.sngLog.find((r) => r.id === id)?.place ?? (play.sng?.id === id ? play.sng.place : undefined);
    return { id, ...(place ? { place, prize: sngPrize(place) } : {}), playing: !place && play.sng?.id === id };
  });
  return { hands: hands.length, ...(cash.length ? { cash: { hands: cash.length, net, per100: (net / cash.length) * 100 } } : {}), sngs, grades, byStreet };
}

/** Accuracy per street for the chart; null where nothing was graded. */
export const streetAccuracy = (summary: HandsSummary): { street: Street; accuracy: number | null; count: number }[] =>
  STREETS.map((street) => ({ street, accuracy: gradeAccuracy(summary.byStreet[street]), count: gradeTotal(summary.byStreet[street]) }));

/** Running cash result in bb after each hand, starting at 0. */
export function resultLine(hands: readonly HandRecord[]): { x: number; y: number }[] {
  let total = 0;
  return [{ x: 0, y: 0 }, ...hands.filter((h) => h.game === 'cash').map((h, i) => ({ x: i + 1, y: (total += inBb(h, netOf(h))) }))];
}

/** Hero's chips through a Sit & Go: before every saved hand, then after the last one. */
export function stackLine(hands: readonly HandRecord[]): { x: number; y: number }[] {
  const last = hands[hands.length - 1];
  if (!last) return [];
  return [...hands.map((h) => ({ x: h.number - 1, y: h.seats[HERO_SEAT].stack })), { x: last.number, y: last.seats[HERO_SEAT].stack + netOf(last) }];
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
export const placeText = (place: number): string => ORDINALS[place - 1] ?? `${place}th`;
