import { useMemo, type ReactNode } from 'react';
import { TONE_COLOR, cx, type Tone } from '../../components/theme';
import { ChartEmptyState, ChartLegend, ChartTooltip, SrTable, TooltipRow, useInspect, type ChartEmpty } from './ChartParts';
import { linear, niceTicks, useElementWidth } from './scale';

export interface BarSeries {
  label: string;
  /** A tone, or 'context' — a quiet grey for comparison series such as "Last week". */
  tone?: Tone | 'context';
}

export interface BarGroup {
  label: string;
  /** Shorter axis label for narrow vertical layouts ("BB def"). */
  short?: string;
  /** One value per series (null = no data). */
  values: (number | null)[];
}

const CONTEXT = '#6b7a73';
const seriesColor = (s: BarSeries) => (s.tone === 'context' ? CONTEXT : TONE_COLOR[s.tone ?? 'mint']);

/** Rect with rounded top corners (data end), square at the baseline. */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * Grouped bars, e.g. accuracy per spot type, this week vs last week:
 * <BarChart ariaLabel="Accuracy by spot type" series={[{ label: 'This week' }, { label: 'Last week', tone: 'context' }]}
 *   data={[{ label: 'BB defense', short: 'BB', values: [78, 61] }, …]} max={100} format={(v) => `${Math.round(v)}%`} />
 *
 * `orientation="auto"` switches to horizontal rows when there isn't room for vertical groups (phones).
 */
export function BarChart({
  data,
  series,
  max,
  format = (v) => String(Math.round(v)),
  orientation = 'auto',
  height = 220,
  ariaLabel,
  empty,
  renderTooltip,
  className,
}: {
  data: BarGroup[];
  series: BarSeries[];
  /** Top of the value axis (default: nice max of the data). */
  max?: number;
  format?: (v: number) => string;
  orientation?: 'auto' | 'vertical' | 'horizontal';
  /** Height of the vertical chart (horizontal grows with rows). */
  height?: number;
  ariaLabel: string;
  empty?: ChartEmpty;
  renderTooltip?: (group: BarGroup, index: number) => ReactNode;
  className?: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const { active, setActive, containerProps } = useInspect(data.length);
  const hasData = data.some((g) => g.values.some((v) => v !== null));

  const top = useMemo(() => {
    if (max !== undefined) return max;
    const all = data.flatMap((g) => g.values.filter((v): v is number => v !== null));
    const t = niceTicks(0, Math.max(1, ...all), 4);
    return t[t.length - 1];
  }, [data, max]);

  const horizontal = orientation === 'horizontal' || (orientation === 'auto' && width > 0 && width / Math.max(1, data.length) < 30 + series.length * 14);

  const legend = series.length > 1 && <ChartLegend className="mb-3" items={series.map((s) => ({ label: s.label, color: seriesColor(s) }))} />;
  const table = (
    <SrTable
      caption={ariaLabel}
      columns={['', ...series.map((s) => s.label)]}
      rows={data.map((g) => [g.label, ...g.values.map((v) => (v === null ? 'no data' : format(v)))])}
    />
  );
  const tooltipBody = (g: BarGroup, i: number) =>
    renderTooltip ? (
      renderTooltip(g, i)
    ) : (
      <>
        <div className="mb-1 font-semibold text-muted">{g.label}</div>
        {series.map((s, si) => (
          <TooltipRow key={s.label} color={seriesColor(s)} value={g.values[si] === null ? '—' : format(g.values[si] as number)} name={s.label} />
        ))}
      </>
    );
  const live = (
    <div className="sr-only" aria-live="polite">
      {active !== null && data[active]
        ? `${data[active].label}: ${series.map((s, si) => `${s.label} ${data[active].values[si] === null ? 'no data' : format(data[active].values[si] as number)}`).join(', ')}`
        : ''}
    </div>
  );

  if (!hasData)
    return (
      <div ref={ref} className={className}>
        <ChartEmptyState empty={empty} height={height} />
      </div>
    );

  // ── Horizontal rows (HTML) ─────────────────────────────────────────────────
  if (horizontal) {
    return (
      <div ref={ref} className={className}>
        {legend}
        <div role="group" aria-label={`${ariaLabel}. Use arrow keys to inspect.`} className="rounded-tile outline-offset-4" {...containerProps}>
          <ul className="space-y-1">
            {data.map((g, i) => (
              <li
                key={g.label}
                className={cx(
                  'grid grid-cols-[minmax(5.5rem,34%)_1fr] items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors duration-150',
                  active === i && 'bg-surface-2',
                )}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
                onPointerDown={() => setActive(i)}
              >
                <span className="truncate text-caption font-semibold text-ink">{g.label}</span>
                <span className="space-y-[3px]">
                  {series.map((s, si) => {
                    const v = g.values[si];
                    const pct = v === null ? 0 : Math.max(0, Math.min(100, (v / (top || 1)) * 100));
                    return (
                      <span key={s.label} className="flex items-center gap-2">
                        <span className="relative h-2 flex-1 overflow-hidden rounded-r-[4px] bg-surface-3/60">
                          {v !== null && (
                            <span className="absolute inset-y-0 left-0 origin-left animate-progress rounded-r-[4px]" style={{ width: `${pct}%`, background: seriesColor(s) }} />
                          )}
                        </span>
                        <span className={cx('w-10 text-right text-[11.5px] tabular', si === 0 ? 'font-bold text-ink' : 'text-faint')}>{v === null ? '—' : format(v)}</span>
                      </span>
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {live}
        {table}
      </div>
    );
  }

  // ── Vertical groups (SVG) ──────────────────────────────────────────────────
  const ticks = niceTicks(0, top, 4).filter((t) => t <= top);
  const labelW = Math.max(...ticks.map((t) => format(t).length)) * 7.2 + 14;
  const m = { top: 12, right: 6, bottom: 28, left: Math.max(28, labelW) };
  const iw = Math.max(10, width - m.left - m.right);
  const ih = Math.max(10, height - m.top - m.bottom);
  const sy = linear(0, top || 1, m.top + ih, m.top);
  const gw = iw / Math.max(1, data.length);
  const gap = 2;
  const bw = Math.max(4, Math.min(22, (gw * 0.68 - gap * (series.length - 1)) / series.length));
  const groupInner = bw * series.length + gap * (series.length - 1);
  const useShort = data.some((g) => g.label.length * 6.6 > gw - 4);

  return (
    <div ref={ref} className={className}>
      {legend}
      <div role="group" aria-label={`${ariaLabel}. Use arrow keys to inspect.`} className="relative rounded-tile outline-offset-4 select-none" style={{ height }} {...containerProps}>
        {width > 0 && (
          <svg width={width} height={height} className="block" aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.left} x2={m.left + iw} y1={sy(t)} y2={sy(t)} className="stroke-line" strokeDasharray={t === 0 ? undefined : '2 4'} />
                <text x={m.left - 8} y={sy(t)} dy="0.32em" textAnchor="end" className="fill-faint text-[11px] font-medium tabular">
                  {format(t)}
                </text>
              </g>
            ))}
            {data.map((g, i) => {
              const gx = m.left + i * gw;
              const x0 = gx + (gw - groupInner) / 2;
              return (
                <g key={g.label}>
                  {active === i && <rect x={gx + 2} y={m.top - 4} width={gw - 4} height={ih + 4} rx={8} className="fill-surface-2" />}
                  {g.values.map((v, si) => {
                    if (v === null) return <line key={si} x1={x0 + si * (bw + gap)} x2={x0 + si * (bw + gap) + bw} y1={sy(0) - 1} y2={sy(0) - 1} className="stroke-dim" strokeWidth={2} />;
                    const y = sy(Math.min(v, top));
                    const h = Math.max(1, sy(0) - y);
                    return (
                      <path
                        key={si}
                        d={barPath(x0 + si * (bw + gap), y, bw, h)}
                        className="origin-bottom animate-scale-in [transform-box:fill-box]"
                        style={{ fill: seriesColor(series[si]) }}
                      />
                    );
                  })}
                  <text x={gx + gw / 2} y={height - 8} textAnchor="middle" className={cx('text-[11px] font-medium', active === i ? 'fill-ink' : 'fill-faint')}>
                    {useShort ? (g.short ?? g.label.slice(0, 4)) : g.label}
                  </text>
                  <rect
                    x={gx}
                    y={0}
                    width={gw}
                    height={height}
                    fill="transparent"
                    className="touch-pan-y"
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
                    onPointerDown={() => setActive(i)}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {active !== null && data[active] && width > 0 && (
          <ChartTooltip x={m.left + active * gw + gw / 2} y={m.top + 6} width={width} below>
            {tooltipBody(data[active], active)}
          </ChartTooltip>
        )}
      </div>
      {live}
      {table}
    </div>
  );
}
