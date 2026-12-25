/**
 * Monthly training calendar: mint intensity by hands played, ✓ on days with a completed Daily Drill,
 * previous / next month. Used by the Daily Drill and the Progress screen.
 */
import { useEffect, useMemo, useState } from 'react';
import { handsPerDay } from '../../coach/progress';
import { parseLocalDate, shiftMonth } from '../../coach/dates';
import type { DailyDayResult, LocalDate } from '../../coach/types';
import type { HistoryRecord } from '../../poker/history';
import { Button, MonthHeatmap, ChevronLeftIcon, ChevronRightIcon, cx } from '../../design';

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (year: number, month: number) => `${year}-${pad(month)}`;

export function ActivityCalendar({
  history,
  days,
  today,
  title = 'Training calendar',
  className,
}: {
  /** Preflop and postflop answers. */
  history: readonly Pick<HistoryRecord, 'ts'>[];
  days: Record<LocalDate, DailyDayResult>;
  today: LocalDate;
  title?: string;
  className?: string;
}) {
  const current = parseLocalDate(today);
  const [view, setView] = useState({ year: current.year, month: current.month });
  // A new month started while the screen was open: follow it.
  useEffect(() => setView({ year: current.year, month: current.month }), [current.year, current.month]);

  const values = useMemo(() => handsPerDay(history), [history]);
  const earliest = useMemo(() => {
    const all = [...Object.keys(values), ...Object.keys(days)].sort();
    return all[0]?.slice(0, 7) ?? monthKey(current.year, current.month);
  }, [values, days, current.year, current.month]);

  const key = monthKey(view.year, view.month);
  const isCurrent = key === monthKey(current.year, current.month);
  const canPrev = key > earliest;
  const prefix = `${key}-`;
  const trained = Object.keys(values).filter((d) => d.startsWith(prefix)).length;
  const drills = Object.keys(days).filter((d) => d.startsWith(prefix)).length;
  const hands = Object.entries(values).reduce((s, [d, n]) => (d.startsWith(prefix) ? s + n : s), 0);
  const monthName = new Date(view.year, view.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const go = (delta: number) => setView((v) => shiftMonth(v.year, v.month, delta));

  return (
    <div className={cx('mx-auto w-full max-w-[28rem]', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="eyebrow text-muted">{title}</h3>
          <p className="mt-1 truncate text-[15px] font-semibold text-ink" aria-live="polite">
            {monthName}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="sm" iconOnly aria-label="Previous month" disabled={!canPrev} onClick={() => go(-1)}>
            <ChevronLeftIcon width={18} height={18} />
          </Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Next month" disabled={isCurrent} onClick={() => go(1)}>
            <ChevronRightIcon width={18} height={18} />
          </Button>
        </div>
      </div>
      <MonthHeatmap year={view.year} month={view.month - 1} values={values} completed={Object.keys(days)} today={today} />
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
        {[
          { label: 'Days trained', value: trained },
          { label: 'Daily drills', value: drills },
          { label: 'Hands', value: hands },
        ].map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="truncate text-caption text-faint">{s.label}</dt>
            <dd className="num text-[17px] font-bold text-ink">{s.value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
