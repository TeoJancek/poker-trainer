import type { ReactNode } from 'react';
import type { Severity } from '../coach/types';
import type { Result } from '../poker/grading';
import { AlertCircleIcon, AlertIcon, CheckIcon, HalfIcon, InfoIcon, XIcon, type IconComponent } from '../components/icons';
import { TONE_CLASSES, cx, type Tone } from '../components/theme';

/**
 * Small status pill. Colour is never the only signal — give it text, and an icon where it carries meaning.
 * <Badge tone="success" icon={CheckIcon}>Done</Badge>
 */
export function Badge({
  tone = 'neutral',
  variant = 'soft',
  size = 'md',
  icon: Icon,
  className,
  children,
  title,
}: {
  tone?: Tone;
  /** soft: tinted bg + coloured text · solid: filled · outline: border only */
  variant?: 'soft' | 'solid' | 'outline';
  size?: 'sm' | 'md';
  icon?: IconComponent;
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  const t = TONE_CLASSES[tone];
  return (
    <span
      title={title}
      className={cx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-semibold leading-none tabular',
        size === 'sm' ? 'h-6 px-2 text-[11.5px]' : 'h-7 px-2.5 text-[12.5px]',
        variant === 'soft' && [t.soft, t.text, 'ring-1 ring-inset ring-current/20'].join(' '),
        variant === 'solid' && t.solid,
        variant === 'outline' && ['border', t.line, t.text].join(' '),
        className,
      )}
    >
      {Icon && <Icon width={size === 'sm' ? 13 : 14} height={size === 'sm' ? 13 : 14} strokeWidth={2.4} />}
      {children}
    </span>
  );
}

/** Alias — some screens call it a pill. */
export const Pill = Badge;

// ─── Severity ────────────────────────────────────────────────────────────────

export const SEVERITY_META: Record<Severity, { label: string; tone: Tone; icon: IconComponent }> = {
  big: { label: 'Big leak', tone: 'danger', icon: AlertIcon },
  medium: { label: 'Medium leak', tone: 'warning', icon: AlertCircleIcon },
  small: { label: 'Small leak', tone: 'info', icon: InfoIcon },
};

/** <SeverityPill severity="big" /> → red pill with ⚠ "Big leak". */
export function SeverityPill({ severity, label, size, className }: { severity: Severity; label?: string; size?: 'sm' | 'md'; className?: string }) {
  const m = SEVERITY_META[severity];
  return (
    <Badge tone={m.tone} icon={m.icon} size={size} className={className}>
      {label ?? m.label}
    </Badge>
  );
}

// ─── Result (Correct / Mixed / Mistake) ──────────────────────────────────────

export const RESULT_META: Record<Result, { label: string; tone: Tone; icon: IconComponent }> = {
  correct: { label: 'Correct', tone: 'success', icon: CheckIcon },
  mixed: { label: 'Mixed', tone: 'warning', icon: HalfIcon },
  mistake: { label: 'Mistake', tone: 'danger', icon: XIcon },
};

/** <ResultPill result="mistake" /> → ✕ Mistake (icon + label + colour). */
export function ResultPill({ result, label, size, className }: { result: Result; label?: string; size?: 'sm' | 'md'; className?: string }) {
  const m = RESULT_META[result];
  return (
    <Badge tone={m.tone} icon={m.icon} size={size} className={className}>
      {label ?? m.label}
    </Badge>
  );
}

// ─── IconBadge ───────────────────────────────────────────────────────────────

/** An icon in a tinted rounded square: <IconBadge icon={BoltIcon} tone="mint" /> */
export function IconBadge({
  icon: Icon,
  tone = 'mint',
  size = 'md',
  solid,
  className,
  label,
}: {
  icon: IconComponent;
  tone?: Tone;
  /** sm 32 · md 40 · lg 48 · xl 64 */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Filled background with on-colour icon. */
  solid?: boolean;
  className?: string;
  /** Accessible name if the icon is meaningful on its own. */
  label?: string;
}) {
  const t = TONE_CLASSES[tone];
  const px = { sm: 32, md: 40, lg: 48, xl: 64 }[size];
  const icon = { sm: 17, md: 21, lg: 24, xl: 30 }[size];
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center',
        size === 'sm' ? 'rounded-[10px]' : size === 'xl' ? 'rounded-[20px]' : 'rounded-[14px]',
        solid ? t.solid : [t.soft, t.text].join(' '),
        className,
      )}
      style={{ width: px, height: px }}
    >
      <Icon width={icon} height={icon} />
    </span>
  );
}
