import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-mint text-mint-ink hover:bg-mint-strong shadow-[0_8px_30px_-12px] shadow-mint/50',
  secondary: 'bg-surface-2 text-ink border border-line hover:border-line-strong hover:bg-surface-3',
  ghost: 'text-muted hover:text-ink hover:bg-surface-2',
  danger: 'bg-bad/10 text-bad border border-bad/30 hover:bg-bad/20',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:opacity-40',
        size === 'sm' && 'h-9 px-3 text-sm',
        size === 'md' && 'h-12 px-5 text-[15px]',
        size === 'lg' && 'h-14 px-6 text-base',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

export function LinkButton({
  href,
  variant = 'secondary',
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98]',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </a>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx('rounded-3xl border border-line bg-surface p-4 sm:p-5', className)}>{children}</section>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'h-10 min-w-12 rounded-xl border px-3.5 text-sm font-semibold transition active:scale-[0.97]',
        active ? 'border-mint/60 bg-mint/12 text-mint' : 'border-line bg-surface-2 text-muted hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex w-full rounded-2xl border border-line bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-10 flex-1 rounded-xl px-3 text-sm font-semibold transition',
            o.value === value ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative h-8 w-14 shrink-0 rounded-full border transition',
        checked ? 'border-mint/60 bg-mint/80' : 'border-line bg-surface-3',
      )}
    >
      <span
        className={cx(
          'absolute top-1 left-1 size-[22px] rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-6',
        )}
      />
    </button>
  );
}

export function StatTile({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2 px-4 py-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={cx('mt-1 text-2xl font-bold tabular-nums tracking-tight', accent && 'text-mint')}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-faint">{hint}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="hidden min-w-5 rounded-md border border-current/25 px-1 text-[10px] font-semibold opacity-70 [@media(hover:hover)]:inline-block">
      {children}
    </kbd>
  );
}

export function AccuracyBar({ value }: { value: number }) {
  const color = value >= 85 ? 'bg-good' : value >= 65 ? 'bg-warn' : 'bg-bad';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${Math.max(2, value)}%` }} />
    </div>
  );
}
