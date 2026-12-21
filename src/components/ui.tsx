/**
 * Legacy UI API used by the older screens. Every component here is a thin wrapper over the
 * design system (src/design), so old and new screens look the same. New code: import from
 * '../design' directly.
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Button as DSButton, LinkButton as DSLinkButton, type ButtonVariant } from '../design/Button';
import { Card } from '../design/Card';
import { Chip as DSChip, SegmentedControl, Switch } from '../design/Controls';
import { ProgressBar } from '../design/Progress';
import { StatTile as DSStatTile } from '../design/StatTile';
import { cx } from './theme';

type Variant = Exclude<ButtonVariant, 'subtle'>;

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return <DSButton variant={variant} size={size} className={className} {...props} />;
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
  // Older call sites set their own height/padding via className (which wins over the size styles).
  return (
    <DSLinkButton href={href} variant={variant} size="md" className={className}>
      {children}
    </DSLinkButton>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <Card className={className}>{children}</Card>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="eyebrow text-muted">{children}</h2>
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
    <DSChip selected={active} onClick={onClick} className={className}>
      {children}
    </DSChip>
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
  return <SegmentedControl value={value} options={options} onChange={onChange} />;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <Switch checked={checked} onChange={onChange} label={label} />;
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
  return <DSStatTile label={label} value={value} hint={hint} tone={accent ? 'mint' : undefined} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="hidden min-w-5 rounded-md border border-current/25 px-1 text-[10px] font-semibold opacity-70 [@media(hover:hover)]:inline-block">
      {children}
    </kbd>
  );
}

export function AccuracyBar({ value, className }: { value: number; className?: string }) {
  return <ProgressBar value={value} tone="auto" minVisible={2} label={`Accuracy ${Math.round(value)}%`} className={cx(className)} />;
}
