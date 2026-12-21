import { useId } from 'react';
import { TONE_COLOR, type Tone } from '../../components/theme';
import { linear, monotonePath, svgId } from './scale';

/** Tiny trend line without axes (for tiles/rows). Decorative unless `label` is given. */
export function Sparkline({
  values,
  width = 96,
  height = 32,
  tone = 'mint',
  fill = true,
  label,
  className,
}: {
  values: number[];
  width?: number;
  height?: number;
  tone?: Tone;
  fill?: boolean;
  label?: string;
  className?: string;
}) {
  const gid = svgId(useId());
  if (values.length < 2) return null;
  const color = TONE_COLOR[tone];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const sx = linear(0, values.length - 1, 2, width - 3);
  const sy = linear(lo, hi === lo ? lo + 1 : hi, height - 3, 3);
  const pts = values.map((v, i) => ({ x: sx(i), y: sy(v) }));
  const line = monotonePath(pts);
  const last = pts[pts.length - 1];
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.28 }} />
          <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {fill && <path d={`${line}L${last.x},${height}L${pts[0].x},${height}Z`} fill={`url(#${gid})`} />}
      <path d={line} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: color }} />
      <circle cx={last.x} cy={last.y} r={2.5} style={{ fill: color }} />
    </svg>
  );
}
