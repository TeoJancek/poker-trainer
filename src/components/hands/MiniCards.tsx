import type { CardId } from '../../engine/types';
import type { Suit } from '../../poker/cards';
import { idToCard } from '../../postflop/scenario';
import { SUIT_PATH } from '../PlayingCard';
import { cardName } from '../table/describe';
import { cx } from '../theme';

const TWO_COLOR: Record<Suit, string> = { s: '#15191a', c: '#15191a', h: '#d3202f', d: '#d3202f' };
const FOUR_COLOR: Record<Suit, string> = { s: '#15191a', h: '#d3202f', d: '#1a66cf', c: '#0f7f42' };

const SIZES = {
  xs: { card: 'h-[22px] w-[17px] rounded-[4px]', rank: 'text-[10.5px]', suit: 'size-[7px]', gap: 'gap-[3px]' },
  sm: { card: 'h-[30px] w-[22px] rounded-[5px]', rank: 'text-[13px]', suit: 'size-[9px]', gap: 'gap-[3px]' },
  md: { card: 'h-[42px] w-[31px] rounded-[7px]', rank: 'text-[18px]', suit: 'size-[12px]', gap: 'gap-1' },
} as const;

/** Real cards in lists and in the log, small. */
export function MiniCards({ cards, fourColor, size = 'sm', className }: { cards: readonly CardId[]; fourColor: boolean; size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  return (
    <span className={cx('inline-flex shrink-0 align-middle', s.gap, className)}>
      {cards.map((id) => {
        const card = idToCard(id);
        return (
          <span
            key={id}
            role="img"
            aria-label={cardName(card)}
            className={cx('flex flex-col items-center justify-center gap-px bg-[#fbfaf7] leading-none shadow-[0_2px_5px_-2px_rgb(0_0_0/0.6)]', s.card)}
            style={{ color: (fourColor ? FOUR_COLOR : TWO_COLOR)[card.suit] }}
          >
            <span className={cx('font-bold tracking-[-0.06em]', s.rank)}>{card.rank === 'T' ? '10' : card.rank}</span>
            <svg viewBox="0 0 100 100" className={s.suit} fill="currentColor" aria-hidden="true" focusable="false">
              <path d={SUIT_PATH[card.suit]} />
            </svg>
          </span>
        );
      })}
    </span>
  );
}
