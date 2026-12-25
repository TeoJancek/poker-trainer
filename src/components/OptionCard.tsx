import type { ReactNode } from 'react';
import { CheckIcon, type IconComponent } from './icons';
import { KeepWords } from './table/KeepWords';
import { cx } from './theme';

/**
 * One of several big choices (a radio): <OptionCard title="Standard" description="…" selected onSelect={…} />.
 * Put them in an <OptionGroup>.
 */
export function OptionCard({
  title,
  description,
  icon: Icon,
  footer,
  selected,
  onSelect,
  className,
}: {
  title: string;
  description: string;
  icon?: IconComponent;
  footer?: ReactNode;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={cx(
        'flex flex-col items-start rounded-tile border p-3.5 text-left transition-[background-color,border-color,box-shadow,scale] duration-150 ease-snappy active:scale-[0.98]',
        selected
          ? 'border-mint/60 bg-mint-soft shadow-[inset_0_0_0_1px_rgb(62_230_168/0.25),0_10px_30px_-18px_rgb(62_230_168/0.6)]'
          : 'border-line bg-surface-2 can-hover:hover:border-line-strong can-hover:hover:bg-surface-3',
        className,
      )}
    >
      <span className="flex w-full items-center gap-2">
        {Icon && <Icon width={18} height={18} className={cx('shrink-0', selected ? 'text-mint' : 'text-muted')} />}
        <span className={cx('min-w-0 flex-1 text-heading', selected && 'text-mint')}>
          <KeepWords text={title} />
        </span>
        <span
          className={cx(
            'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
            selected ? 'border-mint bg-mint text-mint-ink' : 'border-line-strong',
          )}
          aria-hidden
        >
          {selected && <CheckIcon width={12} height={12} strokeWidth={3.2} />}
        </span>
      </span>
      <span className="mt-1 text-caption leading-snug text-muted">{description}</span>
      {footer}
    </button>
  );
}
