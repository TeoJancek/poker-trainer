import type { ReactNode } from 'react';
import { CaretDownIcon, CaretUpIcon, type IconComponent } from '../components/icons';
import { TONE_CLASSES, cx, type Tone } from '../components/theme';

/**
 * Change indicator: ▲ +12 pts (green) / ▼ −3% (red) / ±0 (grey).
 * `invert` when lower is better. The arrow + sign make it readable without colour.
 */
export function Delta({
  value,
  format = (v) => `${Math.abs(Math.round(v))}`,
  suffix = '',
  invert,
  label,
  className,
}: {
  value: number;
  format?: (v: number) => string;
  suffix?: string;
  invert?: boolean;
  /** Screen-reader context, e.g. "since last checkup". */
  label?: string;
  className?: string;
}) {
  const dir = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const good = dir === 'flat' ? null : (dir === 'up') !== Boolean(invert);
  const Icon = dir === 'up' ? CaretUpIcon : dir === 'down' ? CaretDownIcon : null;
  const sign = dir === 'up' ? '+' : dir === 'down' ? '−' : '±';
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-caption font-semibold tabular', good === null ? 'text-faint' : good ? 'text-success' : 'text-danger', className)}>
      {Icon && <Icon width={12} height={12} />}
      <span aria-hidden="true">
        {sign}
        {format(value)}
        {suffix}
      </span>
      <span className="sr-only">
        {dir === 'flat' ? 'No change' : `${dir === 'up' ? 'Up' : 'Down'} ${format(value)}${suffix}`}
        {label ? ` ${label}` : ''}
      </span>
    </span>
  );
}

/**
 * <StatTile label="Rating" value={1184} delta={+24} hint="Best 1210" icon={TrophyIcon} tone="mint" />
 * Values are tabular. `size="lg"` for hero numbers.
 */
export function StatTile({
  label,
  value,
  unit,
  delta,
  deltaSuffix,
  deltaInvert,
  deltaLabel,
  hint,
  icon: Icon,
  tone,
  size = 'md',
  bare,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  /** Small unit after the value ("%", "hands"). */
  unit?: ReactNode;
  delta?: number | null;
  deltaSuffix?: string;
  deltaInvert?: boolean;
  deltaLabel?: string;
  hint?: ReactNode;
  icon?: IconComponent;
  /** Colours the value (and icon). */
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  /** No tile background (inside another card). */
  bare?: boolean;
  className?: string;
}) {
  const toneText = tone ? TONE_CLASSES[tone].text : undefined;
  return (
    <div className={cx(!bare && 'rounded-tile border border-line bg-surface-2 px-4 py-3', 'min-w-0', className)}>
      <div className="flex items-center gap-1.5 text-caption text-muted">
        {Icon && <Icon width={15} height={15} className={toneText ?? 'text-faint'} />}
        {/* Labels and hints wrap rather than truncate ("R…" at large text sizes). */}
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className={cx(
            'num font-bold tracking-tight',
            size === 'sm' && 'text-xl',
            size === 'md' && 'text-stat',
            size === 'lg' && 'text-[2.25rem] leading-none',
            toneText,
          )}
        >
          {value}
          {unit && <span className="ml-0.5 text-[0.6em] font-semibold text-muted">{unit}</span>}
        </span>
        {delta !== undefined && delta !== null && <Delta value={delta} suffix={deltaSuffix} invert={deltaInvert} label={deltaLabel} />}
      </div>
      {hint && <div className="mt-0.5 text-caption text-faint">{hint}</div>}
    </div>
  );
}
