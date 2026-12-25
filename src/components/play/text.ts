/** Amounts and actions in words. Cash games count in big blinds, a Sit & Go in chips. */
import { describeHand, evaluate } from '../../engine/evaluator';
import type { CardId, GameAction, HandEvent } from '../../engine/types';
import type { PlayGame } from '../../play/types';
import { classify } from '../../poker/cards';
import { idToCard } from '../../postflop/scenario';
import { formatAmount } from '../table/describe';

export interface Money {
  game: PlayGame;
  bigBlind: number;
}

export const inBb = (chips: number, bigBlind: number): string => `${formatAmount(chips / bigBlind)}bb`;
export const money = (chips: number, { game, bigBlind }: Money): string => (game === 'cash' ? inBb(chips, bigBlind) : chips.toLocaleString('en-US'));
/** "+12.5bb", "−3bb", "0bb" (with a real minus sign). */
export const signed = (chips: number, m: Money): string => `${chips > 0 ? '+' : chips < 0 ? '−' : ''}${money(Math.abs(chips), m)}`;

type Done = Pick<Extract<HandEvent, { type: 'action' }>, 'action' | 'to' | 'added' | 'allIn'>;

/** On the seat: "Raise 7.5bb", "Call 2.5bb", "All-in 34bb". */
export function actionLabel({ action, to, added, allIn }: Done, m: Money): string {
  if (allIn) return `All-in ${money(to, m)}`;
  if (action === 'fold') return 'Fold';
  if (action === 'check') return 'Check';
  if (action === 'call') return `Call ${money(added, m)}`;
  return `${action === 'bet' ? 'Bet' : 'Raise'} ${money(to, m)}`;
}

/** Read out: "Bruno raises to 7.5bb", "You call 2.5bb". */
export function actionSentence(name: string, { action, to, added, allIn }: Done, m: Money): string {
  const you = name === 'You';
  const verb = (word: string) => `${name} ${you ? word : `${word}s`}`;
  if (action === 'fold') return verb('fold');
  if (action === 'check') return verb('check');
  if (action === 'call') return `${verb('call')} ${money(added, m)}${allIn ? ' and ' + (you ? 'are' : 'is') + ' all-in' : ''}`;
  if (allIn) return `${name} ${you ? 'go' : 'goes'} all-in for ${money(to, m)}`;
  return action === 'bet' ? `${verb('bet')} ${money(to, m)}` : `${verb('raise')} to ${money(to, m)}`;
}

/** What hero did, as the coach's "best" would say it: "Raise to 7.5bb". */
export const choiceText = (action: GameAction, m: Money): string => {
  if (action.type === 'bet') return `Bet ${money(action.to, m)}`;
  if (action.type === 'raise') return `Raise to ${money(action.to, m)}`;
  return { fold: 'Fold', check: 'Check', call: 'Call' }[action.type];
};

/** "AKs" before the flop, then the made hand: "Pair of eights". */
export function handName(hole: readonly CardId[], board: readonly CardId[]): string {
  return board.length >= 3 ? describeHand(evaluate([...hole, ...board])) : classify(idToCard(hole[0]), idToCard(hole[1]));
}

export const plural = (n: number, word: string): string => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
export const ordinal = (n: number): string => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
