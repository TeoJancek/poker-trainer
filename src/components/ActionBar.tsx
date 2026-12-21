import type { Spot, SpotAction } from '../poker/spots';
import { formatBb, type ActionKind } from '../poker/spots';
import { Kbd } from './ui';
import { cx } from './theme';

/** Keyboard shortcuts. A spot never offers both call and check, so both use C. */
export const ACTION_KEYS: Record<ActionKind, string> = {
  fold: 'F',
  check: 'C',
  call: 'C',
  raise: 'R',
  allin: 'A',
};

/**
 * Same hues as the range grid and table chips. Call and raise are bright, so they carry dark text
 * (7.3:1 / 5.9:1); check, all-in and fold carry white/ink (≥ 5.6:1).
 */
const STYLE: Record<ActionKind, string> = {
  fold: 'bg-surface-3 text-ink border-line-strong can-hover:hover:bg-[#2a312d]',
  check: 'bg-act-check text-white border-white/10 can-hover:hover:brightness-110',
  call: 'bg-act-call text-mint-ink border-white/15 can-hover:hover:brightness-110',
  raise: 'bg-act-raise text-[#1a0a04] border-white/15 can-hover:hover:brightness-110',
  allin: 'bg-act-allin text-white border-white/10 can-hover:hover:brightness-110',
};

export function sizeLabel(action: SpotAction): string {
  if (action.kind === 'fold' || action.kind === 'check') return '';
  if (action.kind === 'allin') return `5-bet · ${formatBb(action.sizeBb)} bb`;
  return `${formatBb(action.sizeBb)} bb`;
}

export function ActionButtons({ spot, onAction, disabled }: { spot: Spot; onAction: (kind: ActionKind) => void; disabled?: boolean }) {
  return (
    <div className={cx('grid gap-2.5', spot.actions.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {spot.actions.map((a) => (
        <button
          key={a.kind}
          type="button"
          disabled={disabled}
          onClick={() => onAction(a.kind)}
          className={cx(
            'relative flex h-16 select-none flex-col items-center justify-center overflow-hidden rounded-tile border font-bold sm:h-[68px] short:h-14',
            'shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_10px_24px_-14px_rgb(0_0_0/0.9)]',
            'transition-[scale,filter,background-color] duration-150 ease-snappy active:scale-[0.97] active:brightness-95 disabled:opacity-50',
            STYLE[a.kind],
          )}
        >
          <span className="flex items-center gap-2 text-[17px] leading-tight tracking-[-0.01em]">
            {a.label}
            <Kbd>{ACTION_KEYS[a.kind]}</Kbd>
          </span>
          {sizeLabel(a) && <span className="text-[13px] font-semibold opacity-80 tabular">{sizeLabel(a)}</span>}
        </button>
      ))}
    </div>
  );
}
