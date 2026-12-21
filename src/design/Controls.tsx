import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../components/theme';
import type { IconComponent } from '../components/icons';

/**
 * Selectable chip (toggle button): <Chip selected={on} onClick={toggle}>BTN</Chip>
 * 40px tall with a 44px hit area; selected = mint border + tint + aria-pressed.
 */
export function Chip({
  selected,
  onClick,
  icon: Icon,
  count,
  disabled,
  className,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: IconComponent;
  /** Small trailing number, e.g. how many cards. */
  count?: number;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} disabled={disabled} className={cx('ds-chip disabled:opacity-40', className)}>
      {Icon && <Icon width={16} height={16} />}
      {children}
      {count !== undefined && (
        <span className={cx('tabular rounded-full px-1.5 text-[11px] leading-[18px]', selected ? 'bg-mint/20' : 'bg-surface-3 text-faint')}>{count}</span>
      )}
    </button>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: IconComponent;
  /** Accessible name when the label isn't plain text. */
  ariaLabel?: string;
}

/**
 * One-of-many switch (radio group with arrow-key support):
 * <SegmentedControl value={range} onChange={setRange} options={[{ value: 'week', label: 'Week' }, …]} label="Time range" />
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
  fullWidth = true,
  className,
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label?: string;
  /** sm 36px items (44px total with the track) · md 40px items (48px) */
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = options.findIndex((o) => o.value === value);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next: number | undefined;
    if (e.key in keys) next = (Math.max(index, 0) + keys[e.key] + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('rounded-tile border border-line bg-surface-2 p-1', fullWidth ? 'flex w-full' : 'inline-flex', className)}
    >
      {options.map((o, i) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.ariaLabel}
            tabIndex={active || (index < 0 && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              'hit-44 relative inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[11px] px-3 font-semibold transition-[background-color,color,box-shadow,scale] duration-150 ease-snappy active:scale-[0.98]',
              size === 'sm' ? 'h-9 text-[13px]' : 'h-10 text-sm',
              active ? 'bg-surface-3 text-ink shadow-[0_1px_0_rgb(255_255_255/0.05)_inset,0_2px_8px_-2px_rgb(0_0_0/0.6)]' : 'text-muted can-hover:hover:text-ink',
            )}
          >
            {Icon && <Icon width={16} height={16} className={active ? 'text-mint' : undefined} />}
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** On/off switch: <Switch checked={x} onChange={setX} label="4-colour deck" /> (32px visual, 44px hit area). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'hit-44 relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-200 disabled:opacity-40',
        checked ? 'border-mint/60 bg-mint/85' : 'border-line-strong bg-surface-3',
      )}
    >
      <span
        className={cx(
          'absolute top-[3px] left-[3px] flex size-6 items-center justify-center rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.4)] transition-transform duration-200 ease-snappy',
          checked && 'translate-x-6',
        )}
      >
        {/* tiny glyph so on/off isn't colour-only */}
        <span className={cx('block rounded-full transition-all duration-200', checked ? 'h-2.5 w-[2px] bg-mint-strong' : 'size-2 border-2 border-dim')} />
      </span>
    </button>
  );
}
