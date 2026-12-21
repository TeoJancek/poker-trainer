import { CheckIcon } from '../../components/icons';
import { cx } from '../../components/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Mint intensity steps (0 = nothing). Sequential: one hue, more = brighter. */
const LEVEL_BG = ['var(--color-surface-2)', 'rgb(62 230 168 / 0.2)', 'rgb(62 230 168 / 0.4)', 'rgb(62 230 168 / 0.65)', 'var(--color-mint)'];

function level(v: number, max: number): number {
  if (v <= 0) return 0;
  const r = v / Math.max(1, max);
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
}

/**
 * Monthly calendar heatmap (mint intensity by hands played).
 * <MonthHeatmap year={2026} month={11} values={{ '2026-12-03': 10 }} completed={['2026-12-03']} today="2026-12-21" />
 * `completed` days get a ✓ so "drill done" isn't shown by colour alone. Monday-first by default.
 */
export function MonthHeatmap({
  year,
  month,
  values,
  completed,
  today,
  max,
  weekStartsOn = 1,
  onSelect,
  selected,
  unit = 'hands',
  showLegend = true,
  className,
}: {
  year: number;
  /** 0 = January. */
  month: number;
  /** "YYYY-MM-DD" → amount (hands played). */
  values: Record<string, number>;
  completed?: Iterable<string>;
  today?: string;
  /** Value for full intensity (default: the month's maximum, at least 10). */
  max?: number;
  weekStartsOn?: 0 | 1;
  onSelect?: (date: string) => void;
  selected?: string;
  unit?: string;
  showLegend?: boolean;
  className?: string;
}) {
  const done = new Set(completed ?? []);
  const days = new Date(year, month + 1, 0).getDate();
  const firstDow = new Date(year, month, 1).getDay();
  const lead = (firstDow - weekStartsOn + 7) % 7;
  const monthValues = Array.from({ length: days }, (_, i) => values[isoDay(year, month, i + 1)] ?? 0);
  const top = max ?? Math.max(10, ...monthValues);
  const monthName = new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 7 + ((i + weekStartsOn) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' }),
  );
  const weekdayLong = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((i + weekStartsOn) % 7)).toLocaleDateString(undefined, { weekday: 'long' }));

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(<div key={`lead${i}`} aria-hidden="true" />);
  for (let d = 1; d <= days; d++) {
    const date = isoDay(year, month, d);
    const v = monthValues[d - 1];
    const lv = level(v, top);
    const isToday = date === today;
    const isDone = done.has(date);
    const future = today !== undefined && date > today;
    const label = `${new Date(year, month, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}: ${v} ${unit}${isDone ? ', drill completed' : ''}${isToday ? ', today' : ''}`;
    const Tag = onSelect ? 'button' : 'div';
    cells.push(
      <Tag
        key={date}
        type={onSelect ? 'button' : undefined}
        onClick={onSelect ? () => onSelect(date) : undefined}
        aria-label={onSelect ? label : undefined}
        aria-pressed={onSelect ? selected === date : undefined}
        title={label}
        className={cx(
          'relative flex aspect-square items-center justify-center rounded-[22%] text-[12px] font-semibold tabular transition-[scale] duration-150',
          lv >= 3 ? 'text-mint-ink' : lv > 0 ? 'text-ink' : future ? 'text-dim' : 'text-faint',
          isToday && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
          selected === date && 'ring-2 ring-mint ring-offset-2 ring-offset-surface',
          onSelect && 'active:scale-95',
        )}
        style={{ background: LEVEL_BG[lv] }}
      >
        <span aria-hidden="true">{d}</span>
        {!onSelect && <span className="sr-only">{label}</span>}
        {isDone && (
          <CheckIcon
            aria-hidden="true"
            width={10}
            height={10}
            strokeWidth={3.2}
            className={cx('absolute top-[8%] right-[8%]', lv >= 3 ? 'text-mint-ink' : 'text-mint')}
          />
        )}
      </Tag>,
    );
  }

  return (
    <div className={className}>
      <div role="group" aria-label={`${monthName} activity`} className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {weekdayNames.map((w, i) => (
          <div key={i} aria-hidden="true" title={weekdayLong[i]} className="pb-1 text-center text-[11px] font-semibold text-faint">
            {w}
          </div>
        ))}
        {cells}
      </div>
      {showLegend && (
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-faint" aria-hidden="true">
          Less
          {LEVEL_BG.map((bg, i) => (
            <span key={i} className="size-3 rounded-[3px]" style={{ background: bg }} />
          ))}
          More
          <span className="ml-3 inline-flex items-center gap-1">
            <CheckIcon width={11} height={11} strokeWidth={3} className="text-mint" /> Drill done
          </span>
        </div>
      )}
    </div>
  );
}
