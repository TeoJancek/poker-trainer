/** Validation for the play part of the save (version 7): hands, sessions and results. */
import { BOT_STYLES } from '../bots/types';
import { STREETS } from '../engine/types';
import { ALL_HANDS } from '../poker/cards';
import { RESULTS } from '../poker/grading';
import { ACTION_KINDS, getSpot } from '../poker/spots';
import { isScenarioId } from '../postflop/scenario';
import { POSTFLOP_CHOICES, POSTFLOP_GROUPS } from '../postflop/types';
import { decodeActions, handState } from '../play/table';
import {
  DEFAULT_PLAY_SETTINGS,
  HERO_ID,
  MAX_HANDS,
  MAX_SESSION_LOG,
  PLAY_SPEEDS,
  type CashResult,
  type CashSession,
  type Decision,
  type HandRecord,
  type LiveGrade,
  type PlayData,
  type PlayGame,
  type PlaySeat,
  type PlaySettings,
  type SngResult,
  type SngSession,
} from '../play/types';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const includes = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const share = (v: unknown) => (isNumber(v) ? Math.min(1, Math.max(0, v)) : undefined);
const items = <T>(raw: unknown, parse: (v: unknown) => T | null): T[] => (Array.isArray(raw) ? raw.map(parse).filter((x): x is Awaited<T> & T => x !== null) : []);

export const emptyPlay = (): PlayData => ({ hands: [], cashLog: [], sngLog: [] });

export function parsePlaySettings(raw: unknown): PlaySettings {
  const s = { ...DEFAULT_PLAY_SETTINGS };
  if (!isObject(raw)) return s;
  if (includes(PLAY_SPEEDS, raw.speed)) s.speed = raw.speed;
  if (typeof raw.coach === 'boolean') s.coach = raw.coach;
  return s;
}

function parseSeats(raw: unknown): PlaySeat[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 6) return null;
  const seats = items(raw, (v): PlaySeat | null => {
    if (!isObject(v) || typeof v.id !== 'string' || typeof v.name !== 'string' || !isCount(v.stack)) return null;
    if (v.id !== HERO_ID && !includes(BOT_STYLES, v.style)) return null;
    return { id: v.id, name: v.name, ...(includes(BOT_STYLES, v.style) ? { style: v.style } : {}), stack: v.stack };
  });
  if (seats.length !== raw.length || seats[0].id !== HERO_ID || new Set(seats.map((s) => s.id)).size !== seats.length) return null;
  return seats;
}

function parseTraining(raw: unknown): LiveGrade['training'] {
  if (!isObject(raw)) return undefined;
  if (raw.kind === 'preflop') {
    const { spotId, hand, action } = raw;
    if (typeof spotId !== 'string' || !getSpot(spotId) || !includes(ALL_HANDS, hand) || !includes(ACTION_KINDS, action)) return undefined;
    return { kind: 'preflop', spotId, hand, action };
  }
  const { scenarioId, choice, best, group, result } = raw;
  if (raw.kind !== 'postflop' || !isScenarioId(scenarioId) || !includes(POSTFLOP_CHOICES, choice) || !includes(POSTFLOP_CHOICES, best) || !includes(POSTFLOP_GROUPS, group) || !includes(RESULTS, result)) return undefined;
  return { kind: 'postflop', scenarioId, choice, best, group, result, equity: share(raw.equity) ?? 0 };
}

function parseDecision(raw: unknown): Decision | null {
  if (!isObject(raw) || !isCount(raw.index) || !includes(STREETS, raw.street) || !isObject(raw.grade)) return null;
  const g = raw.grade;
  if (!includes(RESULTS, g.result) || !includes(['chart', 'pushfold', 'postflop', 'equity'] as const, g.basis) || typeof g.best !== 'string' || typeof g.explanation !== 'string') return null;
  const grade: LiveGrade = { result: g.result, basis: g.basis, best: g.best, explanation: g.explanation, cost: isNumber(g.cost) ? Math.max(0, g.cost) : 0 };
  const equity = share(g.equity);
  const potOdds = share(g.potOdds);
  const training = parseTraining(g.training);
  if (equity !== undefined) grade.equity = equity;
  if (potOdds !== undefined) grade.potOdds = potOdds;
  if (typeof g.hand === 'string') grade.hand = g.hand;
  if (training) grade.training = training;
  return { index: raw.index, street: raw.street, grade };
}

/** Checks the shape only: replaying 200 hands on every start would be slow. The review skips a hand it can't replay. */
export function parseHand(raw: unknown): HandRecord | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.sessionId !== 'string' || !isNumber(raw.ts) || (raw.game !== 'cash' && raw.game !== 'sng')) return null;
  const seats = parseSeats(raw.seats);
  if (!seats || seats.some((s) => s.stack <= 0) || !isCount(raw.button) || raw.button >= seats.length || !isCount(raw.smallBlind) || !isCount(raw.bigBlind) || raw.bigBlind < 1) return null;
  const cards = Array.isArray(raw.cards) ? raw.cards.filter((c): c is number => isCount(c) && c < 52) : [];
  if (cards.length !== seats.length * 2 + 5 || new Set(cards).size !== cards.length || typeof raw.actions !== 'string') return null;
  let actions: number;
  try {
    actions = decodeActions(raw.actions).length;
  } catch {
    return null;
  }
  return {
    id: raw.id,
    sessionId: raw.sessionId,
    ts: raw.ts,
    game: raw.game,
    number: isCount(raw.number) ? raw.number : 1,
    seats,
    button: raw.button,
    smallBlind: raw.smallBlind,
    bigBlind: raw.bigBlind,
    cards,
    actions: raw.actions,
    decisions: items(raw.decisions, parseDecision).filter((d) => d.index < actions),
    ...(Number.isSafeInteger(raw.net) ? { net: raw.net as number } : {}),
  };
}

/** A hand in progress has to be playable; when it isn't, the session goes on with the next one. */
function parseLiveHand(raw: unknown, game: PlayGame): HandRecord | undefined {
  const hand = parseHand(raw);
  if (!hand || hand.game !== game) return undefined;
  try {
    handState(hand);
    return hand;
  } catch {
    return undefined;
  }
}

export function parseSession(raw: unknown, game: 'cash'): CashSession | undefined;
export function parseSession(raw: unknown, game: 'sng'): SngSession | undefined;
export function parseSession(raw: unknown, game: PlayGame): CashSession | SngSession | undefined {
  if (!isObject(raw) || raw.game !== game || typeof raw.id !== 'string') return undefined;
  const seats = parseSeats(raw.seats);
  if (!seats || seats.length !== 6) return undefined;
  const hand = parseLiveHand(raw.hand, game);
  const base = {
    id: raw.id,
    startedAt: isNumber(raw.startedAt) ? raw.startedAt : 0,
    updatedAt: isNumber(raw.updatedAt) ? raw.updatedAt : 0,
    seats,
    button: isCount(raw.button) && raw.button < seats.length ? raw.button : 0,
    hands: isCount(raw.hands) ? raw.hands : 0,
    ...(hand ? { hand } : {}),
  };
  if (game === 'cash') return isCount(raw.bought) ? { ...base, game, bought: raw.bought } : undefined;
  const ids = seats.map((s) => s.id);
  const out = Array.isArray(raw.out) ? raw.out.filter((id): id is string => includes(ids, id)) : [];
  if (seats[base.button].stack === 0) base.button = seats.findIndex((s) => s.stack > 0);
  if (base.button < 0) return undefined;
  return { ...base, game, out, ...(isCount(raw.place) && raw.place >= 1 && raw.place <= 6 ? { place: raw.place } : {}) };
}

const parseCashResult = (raw: unknown): CashResult | null =>
  isObject(raw) && typeof raw.id === 'string' && isNumber(raw.ts) && isCount(raw.hands) && isNumber(raw.net) ? { id: raw.id, ts: raw.ts, hands: raw.hands, net: raw.net } : null;

const parseSngResult = (raw: unknown): SngResult | null =>
  isObject(raw) && typeof raw.id === 'string' && isNumber(raw.ts) && isCount(raw.hands) && isCount(raw.place) && raw.place >= 1 && raw.place <= 6 && isCount(raw.prize)
    ? { id: raw.id, ts: raw.ts, hands: raw.hands, place: raw.place, prize: raw.prize }
    : null;

export function parsePlay(raw: unknown): PlayData {
  if (!isObject(raw)) return emptyPlay();
  const cash = parseSession(raw.cash, 'cash');
  const sng = parseSession(raw.sng, 'sng');
  return {
    ...(cash ? { cash } : {}),
    ...(sng ? { sng } : {}),
    hands: items(raw.hands, parseHand).slice(-MAX_HANDS),
    cashLog: items(raw.cashLog, parseCashResult).slice(-MAX_SESSION_LOG),
    sngLog: items(raw.sngLog, parseSngResult).slice(-MAX_SESSION_LOG),
  };
}
