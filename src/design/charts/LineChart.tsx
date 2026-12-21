import { useId, useMemo, type PointerEvent, type ReactNode } from 'react';
import { TONE_COLOR, cx, type Tone } from '../../components/theme';
import { ChartEmptyState, ChartTooltip, SrTable, TooltipRow, useInspect, type ChartEmpty } from './ChartParts';
import { linear, monotonePath, niceTicks, spreadIndices, svgId, useElementWidth } from './scale';

export interface LineDatum {
  /** Numeric x (timestamp, hand count, index …). Must be ascending. */
  x: number;
  y: number;
  /** Optional extra line in the tooltip (e.g. "Checkup #3"). */
  note?: string;
}

/**
 * Smooth single-series line with a soft gradient fill, a few tabular axis labels and
 * tap/hover/keyboard inspection.
 *
 * <LineChart data={points} formatX={(x) => shortDate(x)} formatY={(y) => `${Math.round(y)}`}
 *   valueName="Rating" ariaLabel="Rating over time" reference={{ y: 1000, label: 'Start' }}
 *   empty={{ title: 'No rating history yet', text: 'Play a few hands to see your curve.' }} />
 */
export function LineChart({
  data,
  height = 220,
  tone = 'mint',
  formatX = (x) => String(x),
  formatY = (y) => String(Math.round(y)),
  valueName,
  yDomain,
  yTicks = 4,
  xLabels = 4,
  xMode = 'linear',
  reference,
  area = true,
  dots = 'auto',
  ariaLabel,
  empty,
  renderTooltip,
  className,
}: {
  data: LineDatum[];
  height?: number;
  tone?: Tone;
  formatX?: (x: number, index: number) => string;
  formatY?: (y: number) => string;
  /** Series name in the tooltip ("Rating", "Accuracy"). */
  valueName?: string;
  /** Fixed y range, e.g. [0, 100] for percentages. Either end may be 'auto'. */
  yDomain?: [number | 'auto', number | 'auto'];
  yTicks?: number;
  /** Max x labels. */
  xLabels?: number;
  /** 'linear': x positions by value · 'index': evenly spaced points (e.g. one per checkup). */
  xMode?: 'linear' | 'index';
  /** Dashed horizontal guide (e.g. starting rating). */
  reference?: { y: number; label?: string };
  area?: boolean;
  /** Point markers: auto = shown when ≤ 24 points. */
  dots?: 'auto' | boolean;
  ariaLabel: string;
  empty?: ChartEmpty;
  /** Custom tooltip body. */
  renderTooltip?: (d: LineDatum, index: number) => ReactNode;
  className?: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const gid = svgId(useId());
  const color = TONE_COLOR[tone];
  const { active, setActive, containerProps } = useInspect(data.length);

  const geo = useMemo(() => {
    if (data.length === 0 || width === 0) return null;
    const ys = data.map((d) => d.y);
    if (reference) ys.push(reference.y);
    let lo = Math.min(...ys);
    let hi = Math.max(...ys);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
    if (yDomain?.[0] === undefined || yDomain[0] === 'auto') lo -= pad;
    else lo = yDomain[0];
    if (yDomain?.[1] === undefined || yDomain[1] === 'auto') hi += pad;
    else hi = yDomain[1];
    let ticks = niceTicks(lo, hi, yTicks);
    if (yDomain && typeof yDomain[0] === 'number') ticks = ticks.filter((t) => t >= (yDomain[0] as number));
    if (yDomain && typeof yDomain[1] === 'number') ticks = ticks.filter((t) => t <= (yDomain[1] as number));
    const d0 = typeof yDomain?.[0] === 'number' ? yDomain[0] : ticks[0];
    const d1 = typeof yDomain?.[1] === 'number' ? yDomain[1] : ticks[ticks.length - 1];
    const labelW = Math.max(...ticks.map((t) => formatY(t).length)) * 7.2 + 14;
    const m = { top: 14, right: 14, bottom: 28, left: Math.max(28, labelW) };
    const iw = Math.max(10, width - m.left - m.right);
    const ih = Math.max(10, height - m.top - m.bottom);
    const xs = data.map((d, i) => (xMode === 'index' ? i : d.x));
    const sx =
      data.length === 1 ? () => m.left + iw / 2 : linear(xs[0], xs[xs.length - 1], m.left, m.left + iw);
    const sy = linear(d0, d1, m.top + ih, m.top);
    const pts = data.map((d, i) => ({ x: sx(xs[i]), y: sy(d.y) }));
    const line = monotonePath(pts);
    const fill = pts.length > 1 ? `${line}L${pts[pts.length - 1].x},${m.top + ih}L${pts[0].x},${m.top + ih}Z` : '';
    return { m, iw, ih, sy, pts, line, fill, ticks };
  }, [data, width, height, yDomain, yTicks, xMode, reference, formatY]);

  if (data.length === 0)
    return (
      <div ref={ref} className={className}>
        <ChartEmptyState empty={empty} height={height} />
      </div>
    );

  const showDots = dots === 'auto' ? data.length <= 24 : dots;
  const labelIdx = spreadIndices(data.length, Math.max(2, Math.min(xLabels, Math.floor(width / 72) || 2)));

  const onPointer = (e: PointerEvent<SVGRectElement>) => {
    if (!geo) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left + geo.m.left;
    let best = 0;
    for (let i = 1; i < geo.pts.length; i++) if (Math.abs(geo.pts[i].x - px) < Math.abs(geo.pts[best].x - px)) best = i;
    setActive(best);
  };

  const a = active !== null && geo ? { d: data[active], p: geo.pts[active], i: active } : null;

  return (
    <div ref={ref} className={cx('relative', className)}>
      <div
        role="group"
        aria-label={`${ariaLabel}. Use left and right arrow keys to inspect points.`}
        className="relative rounded-tile outline-offset-4 select-none"
        style={{ height }}
        {...containerProps}
      >
        {geo && (
          <svg width={width} height={height} className="block overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.3 }} />
                <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
              </linearGradient>
            </defs>

            {/* grid + y labels */}
            {geo.ticks.map((t) => (
              <g key={t}>
                <line x1={geo.m.left} x2={geo.m.left + geo.iw} y1={geo.sy(t)} y2={geo.sy(t)} className="stroke-line" strokeWidth={1} strokeDasharray={t === geo.ticks[0] ? undefined : '2 4'} />
                <text x={geo.m.left - 8} y={geo.sy(t)} dy="0.32em" textAnchor="end" className="fill-faint text-[11px] font-medium tabular">
                  {formatY(t)}
                </text>
              </g>
            ))}

            {reference && (
              <g>
                <line x1={geo.m.left} x2={geo.m.left + geo.iw} y1={geo.sy(reference.y)} y2={geo.sy(reference.y)} className="stroke-line-strong" strokeWidth={1.25} strokeDasharray="5 4" />
                {reference.label && (
                  <text x={geo.m.left + geo.iw} y={geo.sy(reference.y) - 6} textAnchor="end" className="fill-faint text-[10.5px] font-medium">
                    {reference.label}
                  </text>
                )}
              </g>
            )}

            {/* x labels */}
            {labelIdx.map((i) => (
              <text
                key={i}
                x={geo.pts[i].x}
                y={height - 8}
                textAnchor={labelIdx.length > 1 && i === 0 ? 'start' : labelIdx.length > 1 && i === data.length - 1 ? 'end' : 'middle'}
                className="fill-faint text-[11px] font-medium tabular"
              >
                {formatX(data[i].x, i)}
              </text>
            ))}

            {area && geo.fill && <path d={geo.fill} fill={`url(#${gid}-fill)`} className="animate-fade-in" />}
            {geo.pts.length > 1 && (
              <path
                key={data.length}
                d={geo.line}
                fill="none"
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray="1"
                className="animate-line-draw"
                style={{ stroke: color }}
              />
            )}

            {showDots &&
              geo.pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={geo.pts.length === 1 ? 5 : 3} strokeWidth={2} style={{ fill: color, stroke: 'var(--color-surface)' }} />
              ))}

            {a && (
              <g>
                <line x1={a.p.x} x2={a.p.x} y1={geo.m.top} y2={geo.m.top + geo.ih} className="stroke-line-strong" strokeWidth={1} />
                <circle cx={a.p.x} cy={a.p.y} r={9} style={{ fill: color, opacity: 0.18 }} />
                <circle cx={a.p.x} cy={a.p.y} r={5} strokeWidth={2.5} style={{ fill: color, stroke: 'var(--color-surface)' }} />
              </g>
            )}

            {/* hit area: the whole plot, nearest point wins */}
            <rect
              x={geo.m.left - 8}
              y={0}
              width={geo.iw + 16}
              height={height}
              fill="transparent"
              className="touch-pan-y"
              onPointerMove={onPointer}
              onPointerDown={onPointer}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
            />
          </svg>
        )}

        {a && geo && (
          <ChartTooltip x={a.p.x} y={a.p.y} width={width} below={a.p.y < 70}>
            {renderTooltip ? (
              renderTooltip(a.d, a.i)
            ) : (
              <>
                <TooltipRow color={color} value={formatY(a.d.y)} name={valueName} />
                <div className="mt-0.5 text-faint">{formatX(a.d.x, a.i)}</div>
                {a.d.note && <div className="mt-0.5 text-muted">{a.d.note}</div>}
              </>
            )}
          </ChartTooltip>
        )}
      </div>

      <div className="sr-only" aria-live="polite">
        {a ? `${formatX(a.d.x, a.i)}: ${formatY(a.d.y)}${valueName ? ` ${valueName}` : ''}${a.d.note ? `, ${a.d.note}` : ''}` : ''}
      </div>
      <SrTable caption={ariaLabel} columns={['', valueName ?? 'Value']} rows={data.map((d, i) => [formatX(d.x, i), formatY(d.y)])} />
    </div>
  );
}
