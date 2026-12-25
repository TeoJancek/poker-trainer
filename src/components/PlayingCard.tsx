import type { CSSProperties } from 'react';
import type { Card, Suit } from '../poker/cards';
import { cardName } from './table/describe';
import { cx } from './theme';

/** Suit shapes on a 100×100 grid. Drawn, not typed: some phones turn "♥" into an emoji. */
export const SUIT_PATH: Record<Suit, string> = {
  s: 'M50 3C44 20 7 36 7 62c0 14 10 22 21 22 8 0 14.500-4 18.500-10C46 84 41 92 32 97h36c-9-5-14-13-14.500-23C57.500 80 64 84 72 84c11 0 21-8 21-22C93 36 56 20 50 3Z',
  h: 'M50 95C44 84 5 61 5 33 5 17 16 7 29 7c9.500 0 17 5 21 14C54 12 61.500 7 71 7c13 0 24 10 24 26 0 28-39 51-45 62Z',
  d: 'M50 2c8 18 21 34 37 48-16 14-29 30-37 48-8-18-21-34-37-48C29 36 42 20 50 2Z',
  c: 'M28 26a22 22 0 1 1 44 0a22 22 0 1 1-44 0ZM5 59a22 22 0 1 1 44 0a22 22 0 1 1-44 0ZM51 59a22 22 0 1 1 44 0a22 22 0 1 1-44 0ZM39 38h22v26h-22ZM54 62c.5 20 5 29 14 35H32c9-6 13.500-15 14-35Z',
};

const TWO_COLOR: Record<Suit, string> = { s: '#14181a', c: '#14181a', h: '#d3202f', d: '#d3202f' };
const FOUR_COLOR: Record<Suit, string> = { s: '#14181a', h: '#d3202f', d: '#1a66cf', c: '#0f7f42' };

/** md = community cards: follows `--card-w` (set by the table), 52px elsewhere. */
const WIDTH = {
  sm: 'w-12',
  md: 'w-(--card-w,52px)',
  lg: 'w-[76px] sm:w-[92px] wide:w-[100px] short:w-[64px] compact:w-[62px]',
} as const;

export function PlayingCard({
  card,
  fourColor,
  index = 0,
  size = 'lg',
  animate = true,
  className,
}: {
  card: Card;
  fourColor: boolean;
  /** Deal order: delays the animation. sm/lg cards also lean left (0) or right. */
  index?: number;
  size?: 'sm' | 'md' | 'lg';
  /** false = already on the table: no deal or flip animation. */
  animate?: boolean;
  className?: string;
}) {
  const color = (fourColor ? FOUR_COLOR : TWO_COLOR)[card.suit];
  const rot = size === 'md' ? 0 : index === 0 ? -4 : 4;
  return (
    <div
      role="img"
      aria-label={cardName(card)}
      className={cx(
        'pt-card relative aspect-[5/7] shrink-0 select-none rounded-[11%/7.9%]',
        WIDTH[size],
        size === 'sm' ? 'shadow-[0_4px_10px_-4px_rgb(0_0_0/0.7)]' : size === 'md' ? 'shadow-[0_5px_10px_-3px_rgb(0_0_0/0.55)]' : 'shadow-[0_14px_28px_-12px_rgb(0_0_0/0.85)]',
        animate && (size === 'md' ? 'animate-flip-in' : 'animate-deal'),
        className,
      )}
      style={
        {
          animationDelay: `${index * (size === 'md' ? 90 : 70)}ms`,
          '--deal-rot': `${rot * 3}deg`,
          '--rest-rot': `${rot}deg`,
          transform: rot ? `rotate(${rot}deg)` : undefined,
        } as CSSProperties
      }
    >
      <svg viewBox="0 0 100 140" className="absolute inset-0 size-full" fill={color} aria-hidden="true" focusable="false">
        <text
          x={card.rank === 'T' ? 5 : 9}
          y="47"
          fontSize="52"
          fontWeight="750"
          letterSpacing={card.rank === 'T' ? -5 : -1}
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {card.rank === 'T' ? '10' : card.rank}
        </text>
        <path d={SUIT_PATH[card.suit]} transform="translate(11 56) scale(0.25)" />
        <path d={SUIT_PATH[card.suit]} transform="translate(37 74) scale(0.56)" />
      </svg>
    </div>
  );
}
