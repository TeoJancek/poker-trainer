/** From an intention to a legal action with a natural-looking size. */
import type { GameAction } from '../engine/types';
import type { TableView } from './types';

export const giveUp = (view: TableView): GameAction => (view.legal.canCheck ? { type: 'check' } : { type: 'fold' });

export const callOrCheck = (view: TableView): GameAction => (view.legal.call ? { type: 'call' } : giveUp(view));

/** Players still in the hand, without the one to act. */
export const opponentsOf = (view: TableView) => view.players.filter((p) => !p.folded && p.seat !== view.seat);

/** Street total that puts every opponent all-in; more would come back anyway. */
export const coverTotal = (view: TableView): number => Math.max(0, ...opponentsOf(view).map((p) => p.stack + p.streetBet));

/** Chips this player can still lose: the shorter of their stack and the deepest opponent's. */
export function effectiveStack(view: TableView): number {
  const me = view.players[view.seat];
  return Math.max(0, Math.min(me.stack, coverTotal(view) - me.streetBet));
}

/** What a call can win: a short stack only plays for the part of each bet that it matches. */
export function winnablePot(view: TableView): number {
  const total = view.players[view.seat].totalBet + (view.legal.call?.amount ?? 0);
  return view.players.reduce((sum, p) => sum + Math.min(p.totalBet, total), 0);
}

/** The equity a call needs, 0..1. */
export function potOdds(view: TableView): number {
  const cost = view.legal.call?.amount ?? 0;
  return cost ? cost / (winnablePot(view) + cost) : 0;
}

/** Chips the way people stack them: coarser as amounts grow. */
export function niceAmount(view: TableView, amount: number): number {
  const step =
    view.game === 'cash' ? (amount < 1000 ? 10 : amount < 5000 ? 50 : 100) : amount < 200 ? 5 : amount < 500 ? 10 : amount < 2000 ? 25 : 50;
  return Math.round(amount / step) * step;
}

/** Everything that matters: all-in, or just enough to put the others all-in when they have much less. */
export function shove(view: TableView): GameAction {
  const range = view.legal.raise ?? view.legal.bet;
  if (!range) return callOrCheck(view);
  const cover = coverTotal(view);
  // Nobody left who could call more: a raise would only be shown and handed back.
  if (cover <= Math.max(...view.players.map((p) => p.streetBet))) return callOrCheck(view);
  return raiseTo(view, cover < range.max * 0.75 ? cover : range.max, true);
}

/** Bets or raises to about `to`. A size that leaves hardly anything behind becomes all-in. */
export function raiseTo(view: TableView, to: number, exact = false): GameAction {
  const { legal } = view;
  const range = legal.raise ?? legal.bet;
  if (!range) return callOrCheck(view);
  const nice = exact ? Math.round(to) : niceAmount(view, to);
  const size = !exact && nice >= range.max * 0.85 ? range.max : Math.min(range.max, Math.max(range.min, nice));
  return { type: legal.raise ? 'raise' : 'bet', to: size };
}
