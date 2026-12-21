import type { ReactNode } from 'react';
import { parseHandClass, type HandClass, type Suit } from '../poker/cards';
import { handName } from '../poker/explain';
import { TONE_CLASSES, cx, type Tone } from '../components/theme';

const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const TWO_COLOR: Record<Suit, string> = { s: '#15191a', c: '#15191a', h: '#d92b3a', d: '#d92b3a' };
const FOUR_COLOR: Record<Suit, string> = { s: '#15191a', h: '#d92b3a', d: '#1f6fd6', c: '#16884a' };
const RANK_LABEL: Record<string, string> = { T: '10' };

/** Suits used to draw a hand class: suited = same suit, offsuit/pairs = two different suits. */
export function displaySuits(hand: HandClass): [Suit, Suit] {
  const { suited } = parseHandClass(hand);
  return suited ? ['h', 'h'] : ['s', 'h'];
}

const SIZES = {
  xs: { card: 'h-[22px] w-[16px] rounded-[3px]', rank: 'text-[10px]', suit: 'text-[8px]', gap: 'gap-[2px]' },
  sm: { card: 'h-[28px] w-[20px] rounded-[4px]', rank: 'text-[12px]', suit: 'text-[9.5px]', gap: 'gap-[3px]' },
  md: { card: 'h-[38px] w-[27px] rounded-[5px]', rank: 'text-[15px]', suit: 'text-[12px]', gap: 'gap-1' },
} as const;

function MiniCard({ rank, suit, size, fourColor }: { rank: string; suit: Suit; size: keyof typeof SIZES; fourColor?: boolean }) {
  const s = SIZES[size];
  return (
    <span
      className={cx('flex flex-col items-center justify-center bg-[#fbfaf7] leading-none shadow-[0_2px_6px_-2px_rgb(0_0_0/0.6)] ring-1 ring-black/10', s.card)}
      style={{ color: (fourColor ? FOUR_COLOR : TWO_COLOR)[suit] }}
    >
      <span className={cx('font-bold tracking-[-0.06em]', s.rank)}>{RANK_LABEL[rank] ?? rank}</span>
      <span className={cx('-mt-px', s.suit)}>{SUIT_SYMBOL[suit]}</span>
    </span>
  );
}

/**
 * A hand class as two tiny cards: <HandChip hand="K5s" /> → K♥ 5♥ (suited), "K5o" → K♠ 5♥.
 * `tone` adds a coloured ring (e.g. danger for a mistake); with `onClick`/`href` it's a ≥44px target.
 * `children` render as a caption next to the cards (e.g. "Fold → Call").
 */
export function HandChip({
  hand,
  size = 'sm',
  tone,
  fourColor,
  showLabel,
  onClick,
  href,
  selected,
  className,
  children,
}: {
  hand: HandClass;
  size?: 'xs' | 'sm' | 'md';
  tone?: Tone;
  fourColor?: boolean;
  /** Also print "K5s" as text next to the cards. */
  showLabel?: boolean;
  onClick?: () => void;
  href?: string;
  selected?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  let info;
  try {
    info = parseHandClass(hand);
  } catch {
    return <span className={className}>{hand}</span>;
  }
  const [s1, s2] = displaySuits(hand);
  const s = SIZES[size];
  const name = handName(hand);
  const interactive = Boolean(onClick || href);
  const toneRing = tone ? TONE_CLASSES[tone] : undefined;
  const body = (
    <>
      <span className={cx('flex', s.gap)} aria-hidden="true">
        <MiniCard rank={info.high} suit={s1} size={size} fourColor={fourColor} />
        <MiniCard rank={info.low} suit={s2} size={size} fourColor={fourColor} />
      </span>
      {showLabel && <span className="text-caption font-bold tabular text-ink">{hand}</span>}
      {children && <span className="text-caption text-muted">{children}</span>}
      <span className="sr-only">{name}</span>
    </>
  );
  const cls = cx(
    'inline-flex items-center gap-2 rounded-[10px] border p-1',
    showLabel || children ? 'pr-2.5' : '',
    toneRing ? [toneRing.line, toneRing.soft].join(' ') : 'border-line bg-surface-2',
    selected && 'ring-2 ring-mint ring-offset-2 ring-offset-bg',
    interactive && 'relative hit-44 min-h-11 transition-[scale,border-color,background-color] duration-150 ease-snappy active:scale-[0.97] can-hover:hover:border-line-strong',
    className,
  );
  if (href)
    return (
      <a href={href} className={cls}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} aria-pressed={selected} className={cls}>
        {body}
      </button>
    );
  return (
    <span className={cls} title={name}>
      {body}
    </span>
  );
}
