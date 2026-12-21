import type { CSSProperties, ReactNode } from 'react';
import { TONE_COLOR, accuracyTone, cx, type Tone } from '../components/theme';

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 0));

/**
 * Horizontal bar. <ProgressBar value={62} label="Daily drill progress" /> ·
 * <ProgressBar value={acc} tone="auto" /> (auto = accuracy thresholds: ≥85 green, ≥65 amber, else red)
 */
export function ProgressBar({
  value,
  max = 100,
  tone = 'mint',
  size = 'regular',
  label,
  valueText,
  animate = true,
  minVisible = 0,
  className,
  trackClassName,
}: {
  value: number;
  max?: number;
  tone?: Tone | 'auto';
  /** slim 4px · regular 8px · thick 12px */
  size?: 'slim' | 'regular' | 'thick';
  /** Accessible name (required unless a visible label is linked another way). */
  label?: string;
  /** e.g. "Hand 23 of 60". Defaults to "NN%". */
  valueText?: string;
  /** Grow from 0 on mount (instant with reduced motion). */
  animate?: boolean;
  /** Smallest visible fill in % (e.g. 2, so 0% accuracy still shows a sliver). */
  minVisible?: number;
  className?: string;
  trackClassName?: string;
}) {
  const pct = clamp(max > 0 ? (value / max) * 100 : 0);
  const shown = pct > 0 ? Math.max(minVisible, pct) : minVisible;
  const t = tone === 'auto' ? accuracyTone(pct) : tone;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value * 100) / 100}
      aria-valuetext={valueText ?? `${Math.round(pct)}%`}
      className={cx(
        'w-full overflow-hidden rounded-full bg-surface-3',
        size === 'slim' && 'h-1',
        size === 'regular' && 'h-2',
        size === 'thick' && 'h-3',
        trackClassName,
        className,
      )}
    >
      <div
        className={cx('h-full origin-left rounded-full transition-[width] duration-[400ms] ease-out', animate && 'animate-progress')}
        style={{ width: `${shown}%`, background: TONE_COLOR[t] }}
      />
    </div>
  );
}

/**
 * Circular progress (SVG). <ProgressRing value={78} size={120} tone="mint" label="Checkup score">
 *   <span className="text-stat">78</span></ProgressRing>
 */
export function ProgressRing({
  value,
  max = 100,
  size = 96,
  stroke,
  tone = 'mint',
  label,
  valueText,
  animate = true,
  glow,
  className,
  children,
}: {
  value: number;
  max?: number;
  /** Diameter in px. */
  size?: number;
  /** Ring thickness in px (default ≈ size / 11). */
  stroke?: number;
  tone?: Tone | 'auto';
  label?: string;
  valueText?: string;
  /** Draws from 0 on mount (instant with reduced motion). */
  animate?: boolean;
  /** Soft coloured glow behind the ring. */
  glow?: boolean;
  className?: string;
  /** Centre content (a number, an icon …). */
  children?: ReactNode;
}) {
  const pct = clamp(max > 0 ? (value / max) * 100 : 0);
  const t = tone === 'auto' ? accuracyTone(pct) : tone;
  const sw = stroke ?? Math.max(4, Math.round(size / 11));
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  const color = TONE_COLOR[t];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value * 100) / 100}
      aria-valuetext={valueText ?? `${Math.round(pct)}%`}
      className={cx('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {glow && (
        <div
          aria-hidden="true"
          className="absolute inset-[12%] rounded-full opacity-40 blur-2xl"
          style={{ background: color }}
        />
      )}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={sw} style={{ stroke: 'var(--color-surface-3)' }} />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={sw}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className={cx('transition-[stroke-dashoffset] duration-500 ease-out', animate && 'animate-ring-fill')}
            style={{ stroke: color, '--ring-from': `${c}px` } as CSSProperties}
          />
        )}
      </svg>
      <div className="relative flex flex-col items-center justify-center text-center tabular">{children}</div>
    </div>
  );
}
