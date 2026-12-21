import type { ReactNode } from 'react';
import { ChevronRightIcon, type IconComponent } from '../components/icons';
import { cx, type Tone } from '../components/theme';
import { IconBadge } from './Badge';

/**
 * Friendly placeholder for "nothing here yet":
 * <EmptyState icon={TargetIcon} title="No leaks yet" text="Take your first checkup to see your leaks."
 *   action={<LinkButton href={href('/checkup')} variant="primary">Take a checkup</LinkButton>} />
 */
export function EmptyState({
  icon,
  tone = 'mint',
  title,
  text,
  action,
  compact,
  className,
}: {
  icon?: IconComponent;
  tone?: Tone;
  title: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  /** Less padding, smaller icon (inside a chart or a small card). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cx('flex flex-col items-center text-center', compact ? 'px-4 py-6' : 'px-6 py-10', className)}>
      {icon && <IconBadge icon={icon} tone={tone} size={compact ? 'md' : 'lg'} className="mb-3" />}
      <p className={cx('text-ink', compact ? 'text-[15px] font-semibold' : 'text-heading')}>{title}</p>
      {text && <p className="mt-1 max-w-sm text-caption text-muted">{text}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/**
 * A row in a list (settings, history, menu). Becomes a link/button with a chevron when href/onClick is set.
 * <ListRow icon={RepeatIcon} title="Review" subtitle="6 cards due" trailing={<Badge>6</Badge>} href={href('/review')} />
 */
export function ListRow({
  icon,
  iconTone = 'mint',
  leading,
  title,
  subtitle,
  trailing,
  href,
  onClick,
  chevron,
  disabled,
  className,
}: {
  icon?: IconComponent;
  iconTone?: Tone;
  /** Custom leading element instead of `icon` (e.g. a HandChip or ProgressRing). */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** Defaults to true for links/buttons. */
  chevron?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const interactive = Boolean(href || onClick) && !disabled;
  const showChevron = chevron ?? interactive;
  const content = (
    <>
      {leading ?? (icon && <IconBadge icon={icon} tone={iconTone} size="md" />)}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-caption text-muted">{subtitle}</span>}
      </span>
      {trailing && <span className="flex shrink-0 items-center gap-2">{trailing}</span>}
      {showChevron && <ChevronRightIcon width={18} height={18} className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" />}
    </>
  );
  const cls = cx(
    'group flex min-h-14 w-full items-center gap-3 rounded-tile px-3 py-2.5 text-left',
    interactive && 'transition-[background-color,scale] duration-150 ease-snappy can-hover:hover:bg-surface-2 active:scale-[0.99] active:bg-surface-2',
    disabled && 'opacity-50',
    className,
  );
  if (href && !disabled)
    return (
      <a href={href} className={cls}>
        {content}
      </a>
    );
  if (onClick && !disabled)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {content}
      </button>
    );
  return <div className={cls}>{content}</div>;
}

/** Page title block. <PageTitle eyebrow="Coach" title="Leak report" subtitle="…" action={…} /> */
export function PageTitle({ eyebrow, title, subtitle, action, className }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-end justify-between gap-4 pt-5 pb-4 topnav:pt-8 topnav:pb-6 short:pt-4 short:pb-3', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5 text-mint">{eyebrow}</div>}
        <h1 className="text-title text-ink">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-body text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
