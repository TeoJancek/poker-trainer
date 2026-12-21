import { memo } from 'react';
import { ACTION_KINDS, type ActionKind, type Spot } from '../poker/spots';
import { handAt, type HandClass } from '../poker/cards';
import type { ActionFrequencies, SpotRange } from '../poker/ranges';
import { actionName } from '../poker/explain';
import { ACTION_COLORS, cx } from './theme';

/** Fold is drawn lighter in bars so it stands out from the empty track. */
const FOLD_BAR = '#5d6762';

/** Left-to-right order of colour bars inside a cell. */
const BAR_ORDER: ActionKind[] = ['allin', 'raise', 'call', 'check', 'fold'];

export function cellBackground(freqs: ActionFrequencies): string {
  const stops: string[] = [];
  let at = 0;
  for (const kind of BAR_ORDER) {
    const f = freqs[kind];
    if (f <= 0) continue;
    stops.push(`${ACTION_COLORS[kind]} ${at}% ${at + f}%`);
    at += f;
  }
  return stops.length ? `linear-gradient(to right, ${stops.join(', ')})` : ACTION_COLORS.fold;
}

export const RangeGrid = memo(function RangeGrid({
  range,
  highlight,
  selected,
  onSelect,
  className,
}: {
  range: SpotRange;
  highlight?: HandClass;
  selected?: HandClass;
  onSelect?: (hand: HandClass) => void;
  className?: string;
}) {
  const cells = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      const hand = handAt(row, col);
      const freqs = range[hand];
      const isHighlight = hand === highlight;
      const isSelected = hand === selected;
      const folded = freqs.fold >= 99.5 || freqs.check >= 99.5;
      const Tag = onSelect ? 'button' : 'div';
      cells.push(
        <Tag
          key={hand}
          type={onSelect ? 'button' : undefined}
          onClick={onSelect ? () => onSelect(hand) : undefined}
          aria-pressed={onSelect ? isSelected : undefined}
          title={hand}
          className={cx(
            'relative flex aspect-square items-center justify-center overflow-hidden rounded-[3px] text-[clamp(6px,3cqw,12px)] font-semibold leading-none tracking-tight sm:rounded-[5px]',
            folded ? 'text-white/45' : 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.7)]',
            onSelect &&
              'transition-[scale,box-shadow] duration-150 ease-snappy can-hover:hover:z-10 can-hover:hover:scale-[1.12] focus-visible:z-20 focus-visible:outline-offset-1',
            isHighlight && 'z-10 scale-[1.18] shadow-[0_0_0_2px_#fff,0_0_18px_rgba(255,255,255,0.5)]',
            isSelected && !isHighlight && 'z-10 scale-[1.1] shadow-[0_0_0_2px_var(--color-mint),0_0_14px_rgb(62_230_168/0.45)]',
          )}
          style={{ background: cellBackground(freqs) }}
        >
          {hand}
        </Tag>,
      );
    }
  }
  return (
    // @container: cell labels scale with the grid's own width (it is also shown small, e.g. two side by side in lessons).
    <div
      className={cx('@container grid select-none grid-cols-13 gap-[2px] sm:gap-[3px]', className)}
      role={onSelect ? 'group' : 'img'}
      aria-label={onSelect ? 'Range grid — pick a hand' : `Range grid${highlight ? `, ${highlight} highlighted` : ''}`}
    >
      {cells}
    </div>
  );
});

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RangeLegend({ spot, className }: { spot: Spot; className?: string }) {
  const kinds = ACTION_KINDS.filter((k) => k === 'fold' || spot.actions.some((a) => a.kind === k));
  const ordered = BAR_ORDER.filter((k) => kinds.includes(k));
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption text-muted', className)}>
      {ordered.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[3px] ring-1 ring-white/10" style={{ background: ACTION_COLORS[k] }} />
          <span>{capitalize(actionName(spot, k))}</span>
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-3 w-5 rounded-[3px]"
          style={{
            background: `linear-gradient(to right, ${ACTION_COLORS.raise} 0 50%, ${ACTION_COLORS.fold} 50% 100%)`,
          }}
        />
        Mixed (split by frequency)
      </span>
    </div>
  );
}

/** Horizontal stacked bar of a hand's frequencies with labels. */
export function FrequencyBar({ spot, freqs }: { spot: Spot; freqs: ActionFrequencies }) {
  const parts = spot.actions.filter((a) => freqs[a.kind] > 0).sort((a, b) => BAR_ORDER.indexOf(a.kind) - BAR_ORDER.indexOf(b.kind));
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3">
        {parts.map((a) => (
          <div
            key={a.kind}
            style={{
              width: `${freqs[a.kind]}%`,
              background: a.kind === 'fold' ? FOLD_BAR : ACTION_COLORS[a.kind],
            }}
            className="h-full origin-left animate-progress first:rounded-l-full last:rounded-r-full"
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {[...parts]
          .sort((a, b) => freqs[b.kind] - freqs[a.kind])
          .map((a) => (
            <span key={a.kind} className="inline-flex items-center gap-1.5 font-semibold">
              <span
                className="size-2.5 rounded-full"
                style={{
                  background: a.kind === 'fold' ? FOLD_BAR : ACTION_COLORS[a.kind],
                }}
              />
              {a.label} <span className="tabular text-muted">{Math.round(freqs[a.kind])}%</span>
            </span>
          ))}
      </div>
    </div>
  );
}
