import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChartIcon, type IconComponent } from '../../components/icons';
import { cx } from '../../components/theme';
import { EmptyState } from '../Layout';

export interface ChartEmpty {
  title: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  icon?: IconComponent;
}

/** Chart-sized empty state (keeps the chart's height so layouts don't jump). */
export function ChartEmptyState({ empty, height }: { empty?: ChartEmpty; height: number }) {
  return (
    <div className="flex items-center justify-center rounded-tile border border-dashed border-line-strong/70 bg-surface-2/40" style={{ minHeight: height }}>
      <EmptyState compact icon={empty?.icon ?? ChartIcon} title={empty?.title ?? 'No data yet'} text={empty?.text} action={empty?.action} />
    </div>
  );
}

/**
 * Index-based inspection shared by the charts: pointer + keyboard (←/→, Home/End, Esc).
 * Mouse: follows the pointer, clears on leave. Touch: tap to pin, tap again elsewhere to move.
 */
export function useInspect(count: number) {
  const [active, setActive] = useState<number | null>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    if (count === 0) return;
    let next: number | null | undefined;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = active === null ? count - 1 : Math.min(count - 1, active + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = active === null ? count - 1 : Math.max(0, active - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = count - 1;
    else if (e.key === 'Escape') next = null;
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
  };
  return {
    active,
    setActive,
    containerProps: {
      tabIndex: 0,
      onKeyDown,
      onFocus: () => setActive((a) => (a === null && count > 0 ? count - 1 : a)),
      onBlur: () => setActive(null),
    },
  };
}

/** Tooltip bubble positioned over a chart (x/y in px within the chart box). */
export function ChartTooltip({ x, y, width, children, below }: { x: number; y: number; width: number; children: ReactNode; below?: boolean }) {
  const half = 74;
  const left = Math.min(Math.max(x, half), Math.max(half, width - half));
  return (
    <div
      className="pointer-events-none absolute z-20 min-w-24 animate-fade-in rounded-xl border border-line-strong bg-surface-elevated/95 px-3 py-2 text-caption shadow-raised backdrop-blur-md"
      style={{ left, top: y, transform: below ? 'translate(-50%, 14px)' : 'translate(-50%, calc(-100% - 14px))' }}
    >
      {children}
    </div>
  );
}

/** A row in a tooltip: line key + strong value + secondary name. */
export function TooltipRow({ color, value, name, dashed }: { color: string; value: ReactNode; name?: ReactNode; dashed?: boolean }) {
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <span className={cx('h-0.5 w-3 rounded-full', dashed && 'opacity-80')} style={{ background: color }} />
      <span className="font-bold tabular text-ink">{value}</span>
      {name && <span className="text-faint">{name}</span>}
    </div>
  );
}

/** Visually hidden data table so screen-reader users get every value. */
export function SrTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((v, j) => (j === 0 ? <th key={j} scope="row">{v}</th> : <td key={j}>{v}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Legend: swatch mirrors the mark (rect for bars, line for lines). */
export function ChartLegend({ items, className }: { items: { label: string; color: string; shape?: 'rect' | 'line'; pattern?: boolean }[]; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted', className)}>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          {it.shape === 'line' ? (
            <span className="h-0.5 w-4 rounded-full" style={{ background: it.color }} />
          ) : (
            <span className="size-3 rounded-[3px]" style={{ background: it.color }} />
          )}
          {it.label}
        </span>
      ))}
    </div>
  );
}
