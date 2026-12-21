import { memo, useMemo } from 'react';
import { handAt, type HandClass } from '../poker/cards';
import type { ActionKind } from '../poker/spots';
import type { SpotRange } from '../poker/ranges';
import { ACTION_COLORS, TONE_COLOR, cx, type Tone } from '../components/theme';

function mainAction(freqs: Record<ActionKind, number>): ActionKind {
  let best: ActionKind = 'fold';
  for (const k of Object.keys(freqs) as ActionKind[]) if (freqs[k] > freqs[best]) best = k;
  return best;
}

/**
 * Compact 13×13 grid that highlights a set of hands (e.g. a leak's hand group):
 * <MiniHandGrid highlight={handsInGroup('suitedKingQueen')} emphasis={['K5s']} label="Suited kings and queens" />
 *
 * - Without `range`: highlighted cells use `tone` (default danger), the rest are dim.
 * - With `range`: every cell shows its main action colour; non-highlighted ones are faded.
 * - `emphasis`: hands to ring in white (e.g. the example hands you missed).
 * - Labels show automatically when the grid is wide enough (container query); force with `labels`.
 */
export const MiniHandGrid = memo(function MiniHandGrid({
  highlight,
  emphasis,
  range,
  tone = 'danger',
  labels = 'auto',
  label,
  className,
}: {
  highlight: Iterable<HandClass>;
  emphasis?: Iterable<HandClass>;
  range?: SpotRange;
  tone?: Tone;
  labels?: 'auto' | boolean;
  /** What the highlighted set is, for the accessible name ("Suited kings"). */
  label?: string;
  className?: string;
}) {
  const hi = useMemo(() => new Set(highlight), [highlight]);
  const em = useMemo(() => new Set(emphasis ?? []), [emphasis]);
  const toneColor = TONE_COLOR[tone];

  const cells = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      const hand = handAt(row, col);
      const on = hi.has(hand);
      const ring = em.has(hand);
      let background: string;
      let opacity = 1;
      if (range) {
        background = ACTION_COLORS[mainAction(range[hand])];
        opacity = on ? 1 : 0.22;
      } else {
        background = on ? toneColor : 'var(--color-surface-3)';
      }
      cells.push(
        <div
          key={hand}
          className={cx(
            'relative flex aspect-square items-center justify-center overflow-hidden rounded-[2px] font-semibold leading-none tracking-[-0.04em] @[13rem]:rounded-[3px]',
            on ? (range ? 'text-white' : 'text-bg') : 'text-white/30',
            ring && 'z-10 shadow-[0_0_0_1.5px_#fff]',
          )}
          style={{ background, opacity }}
        >
          <span
            className={cx(
              'text-[clamp(5px,2.6cqw,10px)]',
              labels === false && 'hidden',
              labels === 'auto' && 'hidden @[15rem]:inline',
            )}
          >
            {hand}
          </span>
        </div>,
      );
    }
  }

  const list = [...hi];
  const summary =
    list.length === 0
      ? 'no hands highlighted'
      : `${list.length} of 169 hands highlighted${label ? ` (${label})` : ''}: ${list.slice(0, 10).join(', ')}${list.length > 10 ? ', …' : ''}`;

  return (
    <div className={cx('@container', className)}>
      <div role="img" aria-label={`Hand grid, ${summary}`} className="grid select-none grid-cols-13 gap-px @[13rem]:gap-[2px]">
        {cells}
      </div>
    </div>
  );
});
