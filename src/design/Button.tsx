import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from '../components/theme';
import { Spinner } from './Skeleton';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  /** sm 40px (+ invisible 44px hit area) · md 48px · lg 56px. */
  size?: ButtonSize;
  /** Icon before the label, e.g. `<BoltIcon />` (sized to the text automatically). */
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  /** Square button with only an icon — give it an aria-label. */
  iconOnly?: boolean;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Class list for a button-looking element (use when you need a custom element). */
export function buttonClass({
  variant = 'secondary',
  size = 'md',
  iconOnly,
  fullWidth,
  className,
}: Pick<CommonProps, 'variant' | 'size' | 'iconOnly' | 'fullWidth' | 'className'> = {}): string {
  return cx('ds-btn', `ds-btn-${size}`, `ds-btn-${variant}`, iconOnly && 'ds-btn-icon-only', fullWidth && 'ds-btn-block', className);
}

function Inner({ leadingIcon, trailingIcon, loading, children }: Pick<CommonProps, 'leadingIcon' | 'trailingIcon' | 'children'> & { loading?: boolean }) {
  return (
    <>
      {loading ? (
        <span className="ds-btn-icon">
          <Spinner />
        </span>
      ) : (
        leadingIcon && <span className="ds-btn-icon">{leadingIcon}</span>
      )}
      {children}
      {trailingIcon && <span className="ds-btn-icon">{trailingIcon}</span>}
    </>
  );
}

/**
 * <Button variant="primary" size="lg" leadingIcon={<BoltIcon />} fullWidth>Start drill</Button>
 * Utility classes in `className` always win over the built-in size/variant styles.
 */
export function Button({
  variant,
  size,
  leadingIcon,
  trailingIcon,
  iconOnly,
  fullWidth,
  loading,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, iconOnly, fullWidth, className })}
      {...props}
    >
      <Inner leadingIcon={leadingIcon} trailingIcon={trailingIcon} loading={loading}>
        {children}
      </Inner>
    </button>
  );
}

/** A link that looks like a Button: <LinkButton href={href('/daily')} variant="primary">Start</LinkButton> */
export function LinkButton({
  variant,
  size,
  leadingIcon,
  trailingIcon,
  iconOnly,
  fullWidth,
  disabled,
  className,
  children,
  href,
  ...props
}: CommonProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; disabled?: boolean }) {
  return (
    <a
      href={disabled ? undefined : href}
      aria-disabled={disabled || undefined}
      role={disabled ? 'link' : undefined}
      className={buttonClass({ variant, size, iconOnly, fullWidth, className })}
      {...props}
    >
      <Inner leadingIcon={leadingIcon} trailingIcon={trailingIcon}>
        {children}
      </Inner>
    </a>
  );
}
