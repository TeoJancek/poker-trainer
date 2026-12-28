/** Progress: the rating curve and this week vs last week by spot type. */
import { useMemo, useState } from 'react';
import { addDays, daysBetween, parseLocalDate } from '../../coach/dates';
import { ratingSeries, weeklyBySpotType, weeklyTotals } from '../../coach/progress';
import type { LocalDate } from '../../coach/types';
import type { HistoryRecord } from '../../poker/history';
import { SPOT_TYPE_LABELS, type SpotType } from '../../poker/spots';
import { href } from '../../router';
import {
  BarChart,
  Card,
  Delta,
  LineChart,
  LinkButton,
  SectionHeader,
  SegmentedControl,
  accuracyTone,
  cx,
  type LineDatum,
} from '../../design';
import { TooltipRow } from '../../design';

const SHORT: Record<SpotType, string> = {
  RFI: 'RFI',
  vsOpen: 'vs Open',
  bbDefense: 'BB def',
  vs3bet: 'vs 3b',
  vsLimp: 'vs Limp',
  bbVsLimp: 'BB Limp',
  squeeze: 'Squeeze',
  vs4bet: 'vs 4b',
  cold4bet: 'Cold 4b',
  vsAllin: 'vs All-in',
};

const dateX = (d: LocalDate) => {
  const { year, month, day } = parseLocalDate(d);
  return Date.UTC(year, month - 1, day);
};
const fmtShort = (x: number) => new Date(x).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtLong = (x: number) => new Date(x).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

type Range = '30' | '90' | 'all';

export function RatingCard({ history, rating, today, className }: { history: readonly HistoryRecord[]; rating: number; today: LocalDate; className?: string }) {
  const [range, setRange] = useState<Range>('30');
  const series = useMemo(() => ratingSeries(history, rating), [history, rating]);
  const points = useMemo(() => {
    const from = range === 'all' ? undefined : addDays(today, -Number(range));
    return series.filter((p) => !from || p.date > from);
  }, [series, range, today]);
  const data: LineDatum[] = points.length >= 2 ? points.map((p) => ({ x: dateX(p.date), y: p.rating, note: `${p.hands} ${p.hands === 1 ? 'hand' : 'hands'}` })) : [];
  // Change over the range: from the end of the day before the range starts (or the first point).
  const before = range === 'all' ? undefined : [...series].reverse().find((p) => daysBetween(p.date, today) >= Number(range));
  const base = before?.rating ?? points[0]?.rating;
  const change = base !== undefined && points.length ? Math.round(rating - base) : null;

  return (
    <Card className={className} aria-labelledby="rating-title">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="rating-title" className="eyebrow text-muted">
            Rating
          </h2>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="num text-[2rem] leading-none font-bold text-ink">{Math.round(rating)}</span>
            {change !== null && <Delta value={change} label={range === 'all' ? 'since the start' : `in the last ${range} days`} />}
          </div>
        </div>
        <SegmentedControl
          label="Chart range"
          size="sm"
          fullWidth={false}
          className="[&>button]:min-w-14"
          value={range}
          onChange={setRange}
          options={[
            { value: '30', label: '30D', ariaLabel: 'Last 30 days' },
            { value: '90', label: '90D', ariaLabel: 'Last 90 days' },
            { value: 'all', label: 'All', ariaLabel: 'All time' },
          ]}
        />
      </div>
      <LineChart
        data={data}
        height={220}
        ariaLabel="Rating at the end of each day you trained"
        valueName="Rating"
        formatX={(x) => fmtShort(x)}
        formatY={(y) => String(Math.round(y))}
        reference={{ y: 1000, label: 'Start' }}
        renderTooltip={(d) => (
          <>
            <div className="mb-1 font-semibold text-muted">{fmtLong(d.x)}</div>
            <TooltipRow color="var(--color-mint)" value={Math.round(d.y)} name="Rating" />
            {d.note && <div className="mt-0.5 text-faint">{d.note}</div>}
          </>
        )}
        empty={{
          title: series.length ? 'Not enough days in this range' : 'No rating history yet',
          text: series.length ? 'Pick a longer range, or train on a couple more days.' : 'Play hands on two different days to see your rating curve.',
          action: series.length ? undefined : (
            <LinkButton href={href('/train')} variant="primary" size="sm">
              Start training
            </LinkButton>
          ),
        }}
      />
    </Card>
  );
}

export function WeeklyCard({ history, today, className }: { history: readonly HistoryRecord[]; today: LocalDate; className?: string }) {
  const weekly = useMemo(() => weeklyBySpotType(history, today), [history, today]);
  const data = weekly.map((w) => ({
    label: SPOT_TYPE_LABELS[w.spotType],
    short: SHORT[w.spotType],
    values: [w.thisWeek ? Math.round(w.thisWeek.accuracy) : null, w.lastWeek ? Math.round(w.lastWeek.accuracy) : null],
  }));
  return (
    <Card className={className} aria-labelledby="weekly-title">
      <SectionHeader id="weekly-title" title="Accuracy by spot type" subtitle="This week (Mon–today) vs last week" />
      <BarChart
        ariaLabel="Accuracy by spot type, this week vs last week"
        series={[{ label: 'This week' }, { label: 'Last week', tone: 'context' }]}
        data={data}
        max={100}
        format={(v) => `${Math.round(v)}%`}
        renderTooltip={(g, i) => {
          const w = weekly[i];
          return (
            <>
              <div className="mb-1 font-semibold text-muted">{g.label}</div>
              <TooltipRow value={w.thisWeek ? `${Math.round(w.thisWeek.accuracy)}%` : '—'} name={`This week${w.thisWeek ? ` · ${w.thisWeek.total}` : ''}`} color="var(--color-mint)" />
              <TooltipRow value={w.lastWeek ? `${Math.round(w.lastWeek.accuracy)}%` : '—'} name={`Last week${w.lastWeek ? ` · ${w.lastWeek.total}` : ''}`} color="#6b7a73" />
            </>
          );
        }}
        empty={{ title: 'Nothing this week yet', text: 'Your accuracy per spot type shows up as soon as you play.' }}
      />
    </Card>
  );
}

/** Headline numbers for this week vs last week. */
export function WeekSummary({ history, today, className }: { history: readonly HistoryRecord[]; today: LocalDate; className?: string }) {
  const { thisWeek, lastWeek } = useMemo(() => weeklyTotals(history, today), [history, today]);
  const delta = thisWeek.total && lastWeek.total ? Math.round(thisWeek.accuracy) - Math.round(lastWeek.accuracy) : null;
  const rows = [
    { label: 'This week', s: thisWeek },
    { label: 'Last week', s: lastWeek },
  ];
  return (
    <Card className={className} aria-labelledby="week-title">
      <SectionHeader id="week-title" title="This week" />
      <div className="flex items-baseline gap-2">
        <span className={cx('num text-[2rem] leading-none font-bold', thisWeek.total ? 'text-ink' : 'text-faint')}>
          {thisWeek.total ? `${Math.round(thisWeek.accuracy)}%` : '—'}
        </span>
        {delta !== null && <Delta value={delta} suffix=" pts" label="vs last week" />}
      </div>
      <p className="mt-1 text-caption text-muted">accuracy · {thisWeek.total.toLocaleString()} hands</p>
      <dl className="mt-4 space-y-2 border-t border-line pt-3">
        {rows.map(({ label, s }) => (
          <div key={label} className="flex items-center justify-between gap-3 text-[14px]">
            <dt className="text-muted">{label}</dt>
            <dd className="num">
              <span className={cx('font-semibold', s.total ? (accuracyTone(s.accuracy) === 'danger' ? 'text-danger' : 'text-ink') : 'text-faint')}>
                {s.total ? `${Math.round(s.accuracy)}%` : '—'}
              </span>
              <span className="ml-2 text-faint">{s.total.toLocaleString()} hands</span>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
