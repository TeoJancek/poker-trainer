/**
 * The decision buttons (2–6) for preflop and postflop. Phones: 2, 3, 2×2, 3+2 or 3×2; one row when
 * the bar itself is wide. Labels wrap onto a second line instead of being cut off.
 * The caller handles the keyboard: `shortcut` is only shown.
 */
import { cx } from '../theme';
import { KeepWords } from './KeepWords';
import type { ActionBarProps, BarAction } from './types';

/**
 * Same hues as the range grid and table tags. Call and raise are bright, so they carry dark text
 * (7.3:1 / 5.9:1); check, all-in and fold carry white/ink (≥ 5.6:1).
 */
const TONE: Record<BarAction['tone'], string> = {
  fold: 'bg-surface-3 text-ink border-line-strong can-hover:hover:bg-[#2a312d]',
  check: 'bg-act-check text-white border-white/10 can-hover:hover:brightness-110',
  call: 'bg-act-call text-mint-ink border-white/15 can-hover:hover:brightness-110',
  raise: 'bg-act-raise text-[#1a0a04] border-white/15 can-hover:hover:brightness-110',
  allin: 'bg-act-allin text-white border-white/10 can-hover:hover:brightness-110',
};

const GRID: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 @lg:grid-cols-4',
  5: 'grid-cols-6 @xl:grid-cols-5',
  6: 'grid-cols-3 @2xl:grid-cols-6',
};

export function ActionBar({ actions, onAction, disabled }: ActionBarProps) {
  const count = actions.length;
  return (
    <div className="@container">
      <div className={cx('grid auto-rows-fr gap-2', GRID[count] ?? 'grid-cols-3', count <= 3 && 'sm:gap-2.5')}>
        {actions.map((a, i) => (
          <button
            key={a.id}
            type="button"
            disabled={disabled}
            onClick={() => onAction(a.id)}
            aria-label={a.ariaLabel}
            aria-keyshortcuts={a.shortcut}
            className={cx(
              'relative flex min-w-0 select-none flex-col items-center justify-center rounded-tile border px-1.5 py-1.5 text-center',
              count <= 3 ? 'min-h-[68px] short:min-h-14' : 'min-h-[58px] short:min-h-[52px]',
              'shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-2px_0_rgb(0_0_0/0.14),0_10px_24px_-14px_rgb(0_0_0/0.9)]',
              'transition-[scale,filter,background-color] duration-150 ease-snappy active:scale-[0.97] active:brightness-95 disabled:opacity-50',
              count === 5 && (i < 3 ? 'col-span-2 @xl:col-span-1' : 'col-span-3 @xl:col-span-1'),
              TONE[a.tone],
            )}
          >
            <span className="text-[16px] leading-[1.15] font-bold tracking-[-0.015em] text-balance"><KeepWords text={a.label} /></span>
            {a.detail && <span className="mt-0.5 text-[12.5px] leading-tight font-semibold opacity-85">{a.detail}</span>}
            {a.shortcut && (
              <kbd
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 hidden min-w-4.5 rounded-[5px] border border-current/25 px-1 font-sans text-[10px] leading-4 font-semibold opacity-70 can-hover:block"
              >
                {a.shortcut}
              </kbd>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
