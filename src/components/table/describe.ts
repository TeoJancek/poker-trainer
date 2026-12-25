/** The table in words, for screen readers. */
import type { Card, Suit } from '../../poker/cards';
import type { TableModel, TableSeat } from './types';

const SUIT_NAME: Record<Suit, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const RANK_NAME: Partial<Record<Card['rank'], string>> = { A: 'ace', K: 'king', Q: 'queen', J: 'jack', T: '10' };

/** "ace of spades" */
export const cardName = (card: Card): string => `${RANK_NAME[card.rank] ?? card.rank} of ${SUIT_NAME[card.suit]}`;

/** "2.5", "12", "1,250" — at most one decimal. */
export const formatAmount = (value: number): string => (Math.round(value * 10) / 10).toLocaleString('en-US');

export function describeTable(model: TableModel): string {
  const unit = model.unit ?? 'bb';
  const amount = (n: number) => `${formatAmount(n)}${unit}`;
  const seatText = (s: TableSeat): string => {
    const who = [s.id === model.heroId ? `You, ${s.label}` : s.name ? `${s.name}, ${s.label}` : s.label, s.id === model.dealerId && s.label !== 'BTN' ? 'dealer' : '']
      .filter(Boolean)
      .join(', ');
    if (s.folded) return `${who}: folded`;
    // "Raise 220" already says how much.
    const action = [s.action?.toLowerCase(), s.bet > 0 && !/\d/.test(s.action ?? '') ? `${s.action ? '' : 'bet '}${amount(s.bet)}` : ''].filter(Boolean).join(' ');
    return `${who}: ${action ? `${action}, ` : ''}${s.stack > 0 ? `${amount(s.stack)} behind` : 'all-in'}${s.active ? ', to act' : ''}`;
  };
  const parts = [`Pot ${amount(model.pot)}${model.totalPot !== undefined ? `, ${amount(model.totalPot)} with bets` : ''}`];
  if (model.board?.length) parts.push(`Board: ${model.board.map(cardName).join(', ')}`);
  return `Poker table. ${[...parts, ...model.seats.map(seatText)].join('. ')}.`;
}
