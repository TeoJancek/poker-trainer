import type { CSSProperties } from 'react';
import { cx } from '../components/theme';

/** Loading placeholder block: <Skeleton className="h-24" /> (shimmer stops under reduced motion). */
export function Skeleton({ className, style, rounded = 'tile' }: { className?: string; style?: CSSProperties; rounded?: 'tile' | 'card' | 'full' | 'control' }) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={cx(
        'ds-skeleton',
        rounded === 'tile' && 'rounded-tile',
        rounded === 'card' && 'rounded-card',
        rounded === 'control' && 'rounded-control',
        rounded === 'full' && 'rounded-full',
        className,
      )}
    />
  );
}

/** A few lines of placeholder text. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cx('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} rounded="full" className="h-3" style={{ width: i === lines - 1 ? '60%' : '100%' }} />
      ))}
    </div>
  );
}

/** Small circular spinner (1em). Under reduced motion it shows as a static ring. */
export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      className={cx('animate-spin [animation-duration:800ms]', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
