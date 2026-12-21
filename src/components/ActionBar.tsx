import type { Spot, SpotAction } from '../poker/spots';
import { formatBb, type ActionKind } from '../poker/spots';
import { Kbd } from './ui';
import { cx } from './theme';

/** Keyboard shortcuts. A spot never offers both call and check, so both use C. */
export const ACTION_KEYS: Record<ActionKind, string> = { fold: 'F', check: 'C', call: 'C', raise: 'R', allin: 'A' };

const STYLE: Record<ActionKind, string> = {
  fold: 'bg-surface-3 text-ink border border-line-strong hover:bg-[#2a312d]',
  check: 'bg-act-check text-white hover:brightness-110',
  call: 'bg-act-call text-white hover:brightness-110',
  raise: 'bg-act-raise text-white hover:brightness-110',
  allin: 'bg-act-allin text-white hover:brightness-110',
};

export function sizeLabel(action: SpotAction): string {
  if (action.kind === 'fold' || action.kind === 'check') return '';
  if (action.kind === 'allin') return `5-bet · ${formatBb(action.sizeBb)} bb`;
  return `${formatBb(action.sizeBb)} bb`;
}

export function ActionButtons({ spot, onAction }: { spot: Spot; onAction: (kind: ActionKind) => void }) {
  return (
    <div className={cx('grid gap-2.5', spot.actions.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {spot.actions.map((a) => (
        <button
          key={a.kind}
          type="button"
          onClick={() => onAction(a.kind)}
          className={cx(
            'flex h-16 select-none flex-col items-center justify-center rounded-2xl font-bold shadow-lg transition active:scale-[0.97] sm:h-[68px]',
            STYLE[a.kind],
          )}
        >
          <span className="flex items-center gap-2 text-[17px] leading-tight">
            {a.label}
            <Kbd>{ACTION_KEYS[a.kind]}</Kbd>
          </span>
          {sizeLabel(a) && <span className="text-[13px] font-semibold opacity-85 tabular-nums">{sizeLabel(a)}</span>}
        </button>
      ))}
    </div>
  );
}
