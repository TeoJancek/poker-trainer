/**
 * A saved hand as the replayer shows it: one step per action, board card(s) and result. Pure.
 *
 * The engine deals the next street in the same move as the call that ends a street. Here they are separate steps,
 * so you first see the call with its chips in front of the player, and then the new card.
 */
import { BOT_STYLE_INFO } from '../../bots/types';
import { describeHand, handCategory } from '../../engine/evaluator';
import { HAND_RANK_NAMES, type CardId, type GameState } from '../../engine/types';
import { handState, seatPositions } from '../../play/table';
import { HERO_SEAT, type Decision, type HandRecord } from '../../play/types';
import type { Position } from '../../poker/positions';
import { idToCard } from '../../postflop/scenario';
import { winningCards } from '../play/scene';
import { formatAmount } from '../table/describe';
import type { LiveSeat, LiveTableModel } from '../table/types';

// ───────────── Amounts ─────────────

type Blinds = Pick<HandRecord, 'game' | 'bigBlind'>;

export const inBb = (hand: Blinds, chips: number): number => chips / hand.bigBlind;
/** What the table and the sentences show: big blinds in a cash game, chips in a Sit & Go. */
const display = (hand: Blinds, chips: number): number => (hand.game === 'cash' ? inBb(hand, chips) : chips);
/** "7.5bb", or "1,200" in a Sit & Go. */
export const amountText = (hand: Blinds, chips: number): string => `${formatAmount(display(hand, chips))}${hand.game === 'cash' ? 'bb' : ''}`;
export const bbText = (hand: Blinds, chips: number): string => `${formatAmount(inBb(hand, chips))}bb`;
/** "7.5bb", or "1,200 (6bb)" in a Sit & Go. */
export const fullAmount = (hand: Blinds, chips: number): string => (hand.game === 'cash' ? amountText(hand, chips) : `${amountText(hand, chips)} (${bbText(hand, chips)})`);
/** "+12.5bb", "−3bb", "0bb": with a real minus sign. */
export const signedBb = (bb: number): string => {
  const rounded = Math.round(bb * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatAmount(Math.abs(rounded))}bb`;
};
export const signedAmount = (hand: Blinds, chips: number): string => (hand.game === 'cash' ? signedBb(inBb(hand, chips)) : `${chips > 0 ? '+' : chips < 0 ? '−' : ''}${formatAmount(Math.abs(chips))}`);

// ───────────── Steps ─────────────

export const REPLAY_STREETS = ['preflop', 'flop', 'turn', 'river', 'result'] as const;
export type ReplayStreet = (typeof REPLAY_STREETS)[number];
export const REPLAY_STREET_LABELS: Record<ReplayStreet, string> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', result: 'Result' };

type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise';

interface StepSeat {
  stack: number;
  bet: number;
  folded: boolean;
  /** What the player did last on this street. */
  did?: StepAction;
  /** Chips won, on the result step. */
  won?: number;
}

export interface StepAction {
  /** Index in the record's actions, as in Decision.index. */
  index: number;
  seat: number;
  type: ActionType;
  /** Street total after the action, and the chips it added. */
  to: number;
  added: number;
  allIn: boolean;
  /** Chips to call before the action, and everything in the middle then. */
  toCall: number;
  potBefore: number;
}

export interface ReplayStep {
  street: ReplayStreet;
  board: CardId[];
  /** Chips in the middle, without the bets in front of the players. */
  pot: number;
  seats: StepSeat[];
  /** Bets that went to the pot just before this step. */
  collected: { seat: number; amount: number }[];
  /** Missing after the blinds, when cards are dealt, and on the result. */
  action?: StepAction;
}

export interface Replay {
  hand: HandRecord;
  positions: Position[];
  /** The first step is after the blinds, the last one the result. */
  steps: ReplayStep[];
  final: GameState;
  /** Everything that was won. */
  totalPot: number;
  /** Seats whose cards were turned over at the end. */
  shown: number[];
}

/** Replays a record. Throws when it isn't a possible, finished hand. */
export function buildReplay(hand: HandRecord): Replay {
  const final = handState(hand);
  if (!final.result) throw new Error('The hand isn’t over');
  let seats: StepSeat[] = hand.seats.map(({ stack }) => ({ stack, bet: 0, folded: false }));
  let pot = 0;
  let board: CardId[] = [];
  let street: ReplayStreet = 'preflop';
  let index = 0;
  const steps: ReplayStep[] = [];
  const change = (seat: number, next: Partial<StepSeat>) => {
    seats = seats.map((s, i) => (i === seat ? { ...s, ...next } : s));
  };
  const add = (action?: StepAction, collected: ReplayStep['collected'] = []) => steps.push({ street, board, pot, seats, collected, ...(action ? { action } : {}) });
  /** Moves the bets to the middle and returns them. */
  const collect = () => {
    const bets = seats.flatMap((s, seat) => (s.bet > 0 ? [{ seat, amount: s.bet }] : []));
    pot += bets.reduce((sum, b) => sum + b.amount, 0);
    seats = seats.map(({ stack, folded }) => ({ stack, bet: 0, folded }));
    return bets;
  };

  for (const e of final.events) {
    if (e.type === 'post') {
      change(e.seat, { stack: seats[e.seat].stack - e.amount, bet: seats[e.seat].bet + e.amount });
      continue;
    }
    if (!steps.length) add(); // all blinds are in
    if (e.type === 'action') {
      const bets = seats.map((s) => s.bet);
      const toCall = Math.min(Math.max(...bets, street === 'preflop' ? hand.bigBlind : 0) - bets[e.seat], seats[e.seat].stack);
      const potBefore = pot + bets.reduce((sum, b) => sum + b, 0);
      const action: StepAction = { index: index++, seat: e.seat, type: e.action, to: e.to, added: e.added, allIn: e.allIn, toCall, potBefore };
      change(e.seat, { stack: seats[e.seat].stack - e.added, bet: e.to, folded: e.action === 'fold', did: action });
      add(action);
    } else if (e.type === 'refund') {
      change(e.seat, { stack: seats[e.seat].stack + e.amount, bet: Math.max(0, seats[e.seat].bet - e.amount) });
    } else if (e.type === 'street') {
      const bets = collect();
      street = e.street;
      board = [...board, ...e.cards];
      add(undefined, bets);
    }
  }
  const bets = collect();
  street = 'result';
  const { winnings, pots } = final.result;
  seats = seats.map((s, i) => ({ ...s, stack: final.players[i].stack, ...(winnings[i] > 0 ? { won: winnings[i] } : {}) }));
  add(undefined, bets);

  return {
    hand,
    positions: seatPositions(hand.seats.length, hand.button),
    steps,
    final,
    totalPot: pots.reduce((sum, p) => sum + p.amount, 0),
    shown: final.events.flatMap((e) => (e.type === 'show' ? [e.seat] : [])),
  };
}

const cache = new WeakMap<HandRecord, Replay | null>();

/** The replay of a saved hand, or null when the record is damaged. Records never change, so it's built once. */
export function replayOf(hand: HandRecord): Replay | null {
  let replay = cache.get(hand);
  if (replay === undefined) {
    try {
      replay = buildReplay(hand);
    } catch {
      replay = null;
    }
    cache.set(hand, replay);
  }
  return replay;
}

/** The step right after action `index` (0-based). */
export const stepOfAction = (replay: Replay, index: number): number => {
  const step = replay.steps.findIndex((s) => s.action?.index === index);
  return Math.max(0, step);
};

/** `step` in a link counts actions: 0 = after the blinds, 3 = after the third action. */
export function stepFromParam(replay: Replay, param: string | null): number {
  const actions = Number(param);
  return param && Number.isInteger(actions) && actions > 0 ? stepOfAction(replay, actions - 1) : 0;
}

export function stepToParam(replay: Replay, step: number): string {
  for (let i = step; i > 0; i--) {
    const { action } = replay.steps[i];
    if (action) return String(action.index + 1);
  }
  return '0';
}

/** First step of a street, or -1 when the hand ended before it. */
export const streetStep = (replay: Replay, street: ReplayStreet): number => replay.steps.findIndex((s) => s.street === street);

export const decisionAt = (hand: HandRecord, step: ReplayStep): Decision | undefined =>
  step.action?.seat === HERO_SEAT ? hand.decisions.find((d) => d.index === step.action?.index) : undefined;

/** Hero's decisions that were graded, in order, with their step. */
export function gradedSteps(replay: Replay): { step: number; decision: Decision }[] {
  return replay.steps.flatMap((s, step) => {
    const decision = decisionAt(replay.hand, s);
    return decision ? [{ step, decision }] : [];
  });
}

// ───────────── The table ─────────────

const ACTION_LABELS: Record<ActionType, string> = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise' };

/** On the seat: "Raise 7.5bb", "Call 2.5bb", "All-in 34bb". */
function seatAction(hand: HandRecord, a: StepAction): string {
  if (a.type === 'fold' || a.type === 'check') return ACTION_LABELS[a.type];
  if (a.allIn) return `All-in ${amountText(hand, a.to)}`;
  return `${ACTION_LABELS[a.type]} ${amountText(hand, a.type === 'call' ? a.added : a.to)}`;
}

/** The table at a step. Opponents' cards are face down until they're shown, unless `showAll`. */
export function stepTable(replay: Replay, index: number, showAll = false): LiveTableModel {
  const { hand, positions, steps, final, shown } = replay;
  const step = steps[index];
  const over = step.street === 'result';
  const count = hand.seats.length;
  const amount = (chips: number) => display(hand, chips);
  // Heads-up the button gets the first card, as the small blind.
  const firstDealt = count === 2 ? hand.button : hand.button + 1;
  const winners = over ? final.result!.winnings.flatMap((won, seat) => (won > 0 ? [seat] : [])) : [];
  const used = new Set(final.result!.showdown ? winners.flatMap((seat) => winningCards(final.players[seat].hole, step.board)) : []);
  const values = new Map(over ? final.events.flatMap((e) => (e.type === 'show' ? [[e.seat, e.value] as const] : [])) : []);

  const seats = hand.seats.map((player, i): LiveTableModel['seats'][number] => {
    const s = step.seats[i];
    const { hole } = final.players[i];
    const winner = s.won !== undefined;
    const live: LiveSeat = { dealt: (i - firstDealt + count) % count };
    if (i === HERO_SEAT || showAll || (over && shown.includes(i))) live.cards = [idToCard(hole[0]), idToCard(hole[1])];
    else if (!s.folded) live.cards = 'down';
    else if (step.action?.seat === i) live.cards = 'out';
    const value = values.get(i);
    if (value !== undefined) live.hand = HAND_RANK_NAMES[handCategory(value)];
    if (winner) live.winner = true;
    if (winner && used.size) live.used = [used.has(hole[0]), used.has(hole[1])];
    return {
      id: player.id,
      label: positions[i],
      name: player.name,
      ...(player.style ? { tag: BOT_STYLE_INFO[player.style].tag } : {}),
      stack: amount(s.stack),
      bet: amount(s.bet),
      folded: s.folded,
      ...(s.did ? { action: seatAction(hand, s.did), ...(s.did.type === 'fold' ? {} : { actionTone: s.did.type === 'bet' || s.did.type === 'raise' ? ('aggressive' as const) : ('passive' as const) }) } : {}),
      active: step.action?.seat === i,
      live,
    };
  });

  const inFront = step.seats.reduce((sum, s) => sum + s.bet, 0);
  // Before the flop the pot counts the blinds and bets, as in the preflop trainer.
  const preflop = step.street === 'preflop';
  const before = steps[index - 1];
  return {
    seats,
    heroId: hand.seats[HERO_SEAT].id,
    dealerId: hand.seats[hand.button].id,
    unit: hand.game === 'cash' ? 'bb' : '',
    chipUnit: hand.game === 'cash' ? 1 : hand.bigBlind,
    pot: amount(preflop ? step.pot + inFront : step.pot),
    ...(!preflop && inFront > 0 ? { totalPot: amount(step.pot + inFront) } : {}),
    ...(over && final.result!.pots.length > 1 ? { pots: final.result!.pots.map((p) => amount(p.amount)) } : {}),
    board: step.board.map(idToCard),
    // Only the cards that are new at this step turn over.
    boardSeen: before && before.board.length < step.board.length ? before.board.length : step.board.length,
    toPot: step.collected.map((c) => ({ seatId: hand.seats[c.seat].id, amount: amount(c.amount) })),
    toWinners: winners.map((seat) => ({ seatId: hand.seats[seat].id, amount: amount(final.result!.winnings[seat]) })),
    ...(used.size ? { usedBoard: step.board.map((c) => used.has(c)) } : {}),
  };
}

// ───────────── Words ─────────────

/** "You raise to 7.5bb", "Ava calls 2.5bb and is all-in", "Dex folds". */
export function actionSentence(hand: HandRecord, a: StepAction): string {
  const you = a.seat === HERO_SEAT;
  const say = (first: string, third: string) => (you ? `You ${first}` : `${hand.seats[a.seat].name} ${third}`);
  const size = amountText(hand, a.to);
  const allIn = a.allIn ? (you ? ' and are all-in' : ' and is all-in') : '';
  switch (a.type) {
    case 'fold':
      return say('fold', 'folds');
    case 'check':
      return say('check', 'checks');
    case 'call':
      return `${say('call', 'calls')} ${amountText(hand, a.added)}${allIn}`;
    case 'bet':
      return `${say('bet', 'bets')} ${size}${allIn}`;
    case 'raise':
      return `${say('raise', 'raises')} to ${size}${allIn}`;
  }
}

/** What you did, as a button would say it: "Raise to 7.5bb", "Call 300 (3bb)". */
export function actionText(hand: HandRecord, a: StepAction): string {
  const allIn = a.allIn ? ', all-in' : '';
  if (a.type === 'call') return `Call ${fullAmount(hand, a.added)}${allIn}`;
  if (a.type === 'bet') return `Bet ${fullAmount(hand, a.to)}${allIn}`;
  if (a.type === 'raise') return `Raise to ${fullAmount(hand, a.to)}${allIn}`;
  return ACTION_LABELS[a.type];
}

/** Did you do what the coach likes best (or is that unknown)? The coach may leave out what a call or an all-in costs. */
export const isBest = (did: string, { allIn }: Pick<StepAction, 'allIn'>, best: string): boolean =>
  best === '' || did === best || did.startsWith(`${best} `) || did.startsWith(`${best}, `) || (allIn && best.startsWith('All-in'));

/** The price before the decision: "Pot 9.5bb, 3bb to call". */
export const priceText = (hand: HandRecord, a: StepAction): string => `Pot ${fullAmount(hand, a.potBefore)}${a.toCall > 0 ? `, ${amountText(hand, a.toCall)} to call` : ''}`;

/** The end of the hand, for the log. */
export function resultSentences(replay: Replay): { seat: number; text: string; won: boolean }[] {
  const { hand, final } = replay;
  const wins = new Map<number, number>();
  const lines: { seat: number; text: string; won: boolean }[] = [];
  for (const e of final.events) {
    if (e.type === 'win') {
      wins.set(e.seat, (wins.get(e.seat) ?? 0) + e.amount);
      continue;
    }
    if (e.type !== 'show' && e.type !== 'refund') continue;
    const you = e.seat === HERO_SEAT;
    const name = hand.seats[e.seat].name;
    if (e.type === 'show') lines.push({ seat: e.seat, text: `${you ? 'You show' : `${name} shows`} ${lowerFirst(describeHand(e.value))}`, won: false });
    else lines.push({ seat: e.seat, text: `${amountText(hand, e.amount)} goes back to ${you ? 'you' : name}`, won: false });
  }
  for (const [seat, chips] of wins) lines.push({ seat, text: `${seat === HERO_SEAT ? 'You win' : `${hand.seats[seat].name} wins`} ${amountText(hand, chips)}`, won: true });
  return lines;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** One line about the step on screen. */
export function stepSentence(replay: Replay, index: number): string {
  const step = replay.steps[index];
  if (step.action) return actionSentence(replay.hand, step.action);
  if (step.street === 'result') {
    return resultSentences(replay)
      .filter((l) => l.won)
      .map((l) => l.text)
      .join(', ');
  }
  return step.street === 'preflop' ? 'Cards dealt, blinds posted' : `${REPLAY_STREET_LABELS[step.street]} dealt`;
}

/** How the hand ended for you: "Folded preflop", "Won at showdown", "Won on the turn". */
export function outcomeText(replay: Replay): string {
  const { final } = replay;
  const result = final.result!;
  const fold = replay.steps.find((s) => s.action?.seat === HERO_SEAT && s.action.type === 'fold');
  if (fold) return fold.street === 'preflop' ? 'Folded preflop' : `Folded on the ${fold.street}`;
  if (!result.showdown) {
    const last = replay.steps[replay.steps.length - 2];
    return last.street === 'preflop' ? 'Won preflop' : `Won on the ${last.street}`;
  }
  if (!result.winnings[HERO_SEAT]) return 'Lost at showdown';
  const wins = final.events.filter((e) => e.type === 'win');
  const mine = new Set(wins.filter((e) => e.seat === HERO_SEAT).map((e) => e.pot));
  if (wins.some((e) => e.seat !== HERO_SEAT && mine.has(e.pot))) return 'Split the pot';
  // A short all-in can win the main pot while you lose more in the side pot.
  return result.net[HERO_SEAT] < 0 ? 'Won part of the pot' : 'Won at showdown';
}
