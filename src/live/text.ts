/** How the coach writes amounts, actions and positions. */
import type { TableView } from '../bots/types';
import type { GameAction } from '../engine/types';
import { seatPositions } from '../play/table';
import type { Result } from '../poker/grading';
import type { Position } from '../poker/positions';

const round1 = (x: number) => Math.round(x * 10) / 10;
export const pct = (x: number): string => `${Math.round(x * 100)}%`;
export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const an = (word: string): string => `${/^[aeiou]|^all-in/i.test(word) ? 'an' : 'a'} ${word}`;

export const bbText = (bb: number): string => `${round1(bb).toLocaleString('en-US')}bb`;
/** Cash in big blinds, a Sit & Go in chips. */
export const money = (view: TableView, chips: number): string => (view.game === 'cash' ? bbText(chips / view.bigBlind) : Math.round(chips).toLocaleString('en-US'));

const WHERE: Record<Position, string> = { UTG: 'under the gun', HJ: 'in the hijack', CO: 'in the cutoff', BTN: 'on the button', SB: 'in the small blind', BB: 'in the big blind' };
const FROM: Record<Position, string> = { UTG: 'under the gun', HJ: 'the hijack', CO: 'the cutoff', BTN: 'the button', SB: 'the small blind', BB: 'the big blind' };
const positionOf = (view: TableView, seat: number) => seatPositions(view.players.length, view.button)[seat];
/** "on the button" */
export const where = (view: TableView, seat = view.seat): string => WHERE[positionOf(view, seat)];
/** "the button", after "from" */
export const from = (view: TableView, seat: number): string => FROM[positionOf(view, seat)];

/** The highest street total hero can reach. */
export const allInTo = (view: TableView): number => view.players[view.seat].streetBet + view.players[view.seat].stack;

/** An action as a button says it. */
export function actionText(view: TableView, action: GameAction): string {
  switch (action.type) {
    case 'fold':
      return 'Fold';
    case 'check':
      return 'Check';
    case 'call':
      return 'Call';
    default:
      if (action.to >= allInTo(view)) return 'All-in';
      return action.type === 'bet' ? `Bet ${money(view, action.to)}` : `Raise to ${money(view, action.to)}`;
  }
}

/** A bet or raise to about `to`, on a round number and inside the legal range. */
export function sized(view: TableView, to: number): GameAction | null {
  const type = view.legal.raise ? 'raise' : view.legal.bet ? 'bet' : null;
  if (!type) return null;
  const { min, max } = view.legal[type]!;
  const step = view.game === 'cash' ? view.bigBlind / 2 : 10;
  const rounded = Math.min(max, Math.max(min, Math.round(to / step) * step));
  // Nearly everything in: then all of it.
  return { type, to: rounded >= 0.8 * max ? max : Math.round(rounded) };
}

/** The most an OK action can cost: when the numbers say more, they are about as unsure as the grade. */
const MAX_OK_COST = 3;

/** Big blinds for LiveGrade.cost: nothing for a good action, and always something for the others. */
export const costOf = (result: Result, bb: number): number => (result === 'correct' ? 0 : result === 'mixed' ? Math.min(MAX_OK_COST, Math.max(0.1, round1(bb))) : Math.max(0.2, round1(bb)));

/** The lower of two grades. */
export const atMost = (result: Result, limit: Result): Result => {
  const rank: Result[] = ['mistake', 'mixed', 'correct'];
  return rank[Math.min(rank.indexOf(result), rank.indexOf(limit))];
};

/** The postflop trainer's text for the table: its players are called "villain" and its amounts are always in big blinds. */
export const atTheTable = (view: TableView, text: string): string => {
  const named = text.replace(/\bvillain\b/g, 'your opponent').replace(/\bVillain\b/g, 'Your opponent');
  return view.game === 'cash' ? named : named.replace(/(\d+(?:\.\d+)?)bb\b/g, (_, bb: string) => money(view, Number(bb) * view.bigBlind));
};
