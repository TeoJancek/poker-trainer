import { useId } from 'react';
import { cx } from '../components/theme';

const SIZES = {
  sm: { icon: 20, text: 'text-[15px]', gap: 'gap-1' },
  md: { icon: 28, text: 'text-xl', gap: 'gap-1.5' },
  lg: { icon: 44, text: 'text-[2rem]', gap: 'gap-2' },
  xl: { icon: 72, text: 'text-[3rem]', gap: 'gap-2.5' },
} as const;

/**
 * Day-streak flame + count. <StreakFlame count={7} /> · <StreakFlame count={7} state="pending" label="day streak" />
 * - active: filled gradient flame with a soft glow (and a gentle flicker unless reduced motion / animate=false)
 * - pending: streak alive but today's drill not done yet — outlined amber flame
 * - off: 0 or broken — muted outline
 */
export function StreakFlame({
  count,
  state,
  size = 'md',
  label,
  showCount = true,
  animate = true,
  vertical,
  className,
}: {
  count: number;
  state?: 'active' | 'pending' | 'off';
  size?: keyof typeof SIZES;
  /** Text after the number ("day streak"); also used in the accessible name. */
  label?: string;
  showCount?: boolean;
  animate?: boolean;
  /** Flame above the number (for hero placements). */
  vertical?: boolean;
  className?: string;
}) {
  const st = state ?? (count > 0 ? 'active' : 'off');
  const s = SIZES[size];
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const name = `${count}-day streak${st === 'pending' ? ', not yet extended today' : ''}`;
  return (
    <span
      role="img"
      aria-label={name}
      className={cx('inline-flex items-center', vertical ? 'flex-col' : '', s.gap, className)}
    >
      <span className="relative inline-flex" aria-hidden="true">
        {st === 'active' && (
          <span
            className="absolute inset-[8%] rounded-full blur-md"
            style={{ background: 'radial-gradient(circle, rgb(255 159 46 / 0.7), rgb(255 106 61 / 0) 70%)' }}
          />
        )}
        <svg
          width={s.icon}
          height={s.icon}
          viewBox="0 0 24 24"
          className={cx('relative origin-bottom', st === 'active' && animate && 'animate-flame')}
        >
          <defs>
            <linearGradient id={`${id}-g`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#ff5a36" />
              <stop offset="55%" stopColor="#ff9f2e" />
              <stop offset="100%" stopColor="#ffd166" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.5c.6 3.6 5.5 5.9 5.5 11.3a5.5 5.5 0 0 1-11 0c0-2.2 1.1-3.9 2.2-5 .3 1.6 1.1 2.8 2.2 3.3-.5-3.3 0-6.5 1.1-9.6Z"
            fill={st === 'active' ? `url(#${id}-g)` : 'none'}
            stroke={st === 'active' ? 'none' : st === 'pending' ? 'var(--color-flame)' : 'var(--color-dim)'}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          {st === 'active' && <path d="M12 12.2c.3 1.6 2.4 2.5 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1.3.8-2.2 1.5-2.8.1.6.4 1 .7 1.2-.1-1 0-2 .2-3Z" fill="#fff3c4" opacity="0.9" />}
        </svg>
      </span>
      {showCount && (
        <span className={cx('num font-bold leading-none', s.text, st === 'active' ? 'text-ink' : st === 'pending' ? 'text-ink' : 'text-faint')} aria-hidden="true">
          {count}
          {label && <span className="ml-1 text-[0.5em] font-semibold text-muted">{label}</span>}
        </span>
      )}
    </span>
  );
}
