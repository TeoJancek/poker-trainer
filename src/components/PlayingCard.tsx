import type { CSSProperties } from 'react';
import type { Card, Suit } from '../poker/cards';
import { cx } from './theme';

const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAME: Record<Suit, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };

const TWO_COLOR: Record<Suit, string> = { s: '#15191a', c: '#15191a', h: '#d92b3a', d: '#d92b3a' };
const FOUR_COLOR: Record<Suit, string> = { s: '#15191a', h: '#d92b3a', d: '#1f6fd6', c: '#16884a' };

const RANK_LABEL: Record<string, string> = { T: '10' };

export function PlayingCard({
  card,
  fourColor,
  index = 0,
  size = 'lg',
  className,
}: {
  card: Card;
  fourColor: boolean;
  index?: number;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const color = (fourColor ? FOUR_COLOR : TWO_COLOR)[card.suit];
  const rank = RANK_LABEL[card.rank] ?? card.rank;
  const rot = index === 0 ? -4 : 4;
  return (
    <div
      role="img"
      aria-label={`${card.rank === 'T' ? '10' : card.rank} of ${SUIT_NAME[card.suit]}`}
      className={cx(
        size === 'lg' ? 'w-[76px] text-[13px] sm:w-[92px] sm:text-[15px] wide:w-[100px] wide:text-[17px] short:w-[64px] short:text-[11px]' : 'w-12 text-[9px]',
        'relative flex aspect-[5/7] select-none flex-col justify-between rounded-[14%/10%] bg-[#fbfaf7] px-[0.5em] py-[0.45em] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.8)] ring-1 ring-black/10 animate-deal',
        className,
      )}
      style={
        {
          color,
          animationDelay: `${index * 70}ms`,
          '--deal-rot': `${rot * 3}deg`,
          '--rest-rot': `${rot}deg`,
          transform: `rotate(${rot}deg)`,
        } as CSSProperties
      }
    >
      <div className="flex flex-col items-start leading-none">
        <span className="text-[1.9em] font-bold tracking-tighter">{rank}</span>
        <span className="text-[1.3em]">{SUIT_SYMBOL[card.suit]}</span>
      </div>
      <div className="absolute inset-0 flex items-center justify-center pt-[18%] text-[3.6em] leading-none">
        {SUIT_SYMBOL[card.suit]}
      </div>
    </div>
  );
}
