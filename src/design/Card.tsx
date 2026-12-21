import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../components/theme';
import { ChevronRightIcon } from '../components/icons';

export type CardTone = 'default' | 'raised' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

interface CardProps {
  tone?: CardTone;
  /** none · sm 14px · md 16/20px (default) · lg 20/28px */
  padding?: CardPadding;
  /** Hover lift + press state. Automatic when href or onClick is given. */
  interactive?: boolean;
  /** Render as a link (`<a>`) … */
  href?: string;
  /** … or as a button. */
  onClick?: () => void;
  /** Element for a static card. */
  as?: 'section' | 'div' | 'article' | 'li' | 'aside';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

/** Class list for a card-looking element. */
export function cardClass({ tone = 'default', padding = 'md', interactive, className }: Pick<CardProps, 'tone' | 'padding' | 'interactive' | 'className'> = {}) {
  return cx('ds-card', padding !== 'none' && `ds-card-pad-${padding}`, tone !== 'default' && `ds-card-${tone}`, interactive && 'ds-card-interactive', className);
}

/**
 * Surface panel. <Card>…</Card> · <Card tone="accent" padding="lg">hero</Card> ·
 * <Card href={href('/review')} >tappable</Card>
 */
export function Card({ tone, padding, interactive, href, onClick, as: Tag = 'section', className, style, children, ...aria }: CardProps) {
  const isInteractive = interactive ?? Boolean(href || onClick);
  const cls = cardClass({ tone, padding, interactive: isInteractive, className });
  if (href)
    return (
      <a href={href} className={cls} style={style} {...aria}>
        {children}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} style={style} {...aria}>
        {children}
      </button>
    );
  return (
    <Tag className={cls} style={style} {...aria}>
      {children}
    </Tag>
  );
}

/**
 * Title row above a group: <SectionHeader title="Quick drills" action={{ label: 'See all', href: href('/train') }} />
 * `variant="eyebrow"` (default) is the small uppercase label; `"heading"` a bolder 17px title.
 */
export function SectionHeader({
  title,
  subtitle,
  action,
  variant = 'eyebrow',
  id,
  className,
  as: Tag = 'h2',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode | { label: string; href?: string; onClick?: () => void };
  variant?: 'eyebrow' | 'heading';
  id?: string;
  className?: string;
  as?: 'h2' | 'h3' | 'h4';
}) {
  let actionNode: ReactNode = null;
  if (action && typeof action === 'object' && 'label' in action) {
    const content = (
      <>
        {action.label}
        <ChevronRightIcon width={16} height={16} strokeWidth={2.2} />
      </>
    );
    const cls =
      'relative hit-44 -mr-1 inline-flex items-center gap-0.5 rounded-lg px-1 text-caption font-semibold text-mint transition-colors duration-150 can-hover:hover:text-mint-strong';
    actionNode = action.href ? (
      <a href={action.href} className={cls}>
        {content}
      </a>
    ) : (
      <button type="button" onClick={action.onClick} className={cls}>
        {content}
      </button>
    );
  } else actionNode = action as ReactNode;

  return (
    <div className={cx('mb-3 flex items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <Tag id={id} className={variant === 'eyebrow' ? 'eyebrow text-muted' : 'text-heading text-ink'}>
          {title}
        </Tag>
        {subtitle && <p className="mt-0.5 text-caption text-faint">{subtitle}</p>}
      </div>
      {actionNode}
    </div>
  );
}

/** Hairline separator. <Divider /> · <Divider label="or" /> · <Divider vertical /> */
export function Divider({ label, vertical, className }: { label?: string; vertical?: boolean; className?: string }) {
  if (vertical) return <div role="separator" aria-orientation="vertical" className={cx('w-px self-stretch bg-line', className)} />;
  if (label)
    return (
      <div role="separator" className={cx('flex items-center gap-3 text-caption text-faint', className)}>
        <span className="h-px flex-1 bg-line" />
        {label}
        <span className="h-px flex-1 bg-line" />
      </div>
    );
  return <hr className={cx('border-0 border-t border-line', className)} />;
}
