import type { ActionKind } from '../poker/spots';
import type { Result } from '../poker/grading';

/** Action colours — keep in sync with --color-act-* in index.css. */
export const ACTION_COLORS: Record<ActionKind, string> = {
  raise: '#f0643c',
  allin: '#c4283f',
  call: '#27b866',
  check: '#3d5a73',
  fold: '#2b322e',
};

/** Correct / Mixed / Mistake styling. Always pair the colour with RESULT_ICONS (src/design) or the label. */
export const RESULT_STYLES: Record<Result, { label: string; text: string; bg: string; ring: string }> = {
  correct: { label: 'Correct', text: 'text-good', bg: 'bg-good/12', ring: 'ring-good/40' },
  mixed: { label: 'Mixed', text: 'text-warn', bg: 'bg-warn/12', ring: 'ring-warn/40' },
  mistake: { label: 'Mistake', text: 'text-bad', bg: 'bg-bad/12', ring: 'ring-bad/40' },
};

/** Semantic tones shared by Badge, IconBadge, ProgressBar, charts, … */
export type Tone = 'neutral' | 'mint' | 'success' | 'warning' | 'danger' | 'info';

/** CSS colour (a var) per tone — for SVG strokes/fills and inline styles. */
export const TONE_COLOR: Record<Tone, string> = {
  neutral: 'var(--color-muted)',
  mint: 'var(--color-mint)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning)',
  danger: 'var(--color-danger)',
  info: 'var(--color-info)',
};

/** Raw hex per tone (when a CSS var can't be used, e.g. inside an SVG gradient in some exports). */
export const TONE_HEX: Record<Tone, string> = {
  neutral: '#a1aba5',
  mint: '#3ee6a8',
  success: '#43d68a',
  warning: '#f3b33d',
  danger: '#f26b6b',
  info: '#5ea8ff',
};

/** Tailwind class sets per tone: text colour, soft background, tinted border, solid background + on-colour text. */
export const TONE_CLASSES: Record<Tone, { text: string; soft: string; line: string; solid: string }> = {
  neutral: { text: 'text-muted', soft: 'bg-surface-3', line: 'border-line-strong', solid: 'bg-surface-3 text-ink' },
  mint: { text: 'text-mint', soft: 'bg-mint-soft', line: 'border-mint/35', solid: 'bg-mint text-mint-ink' },
  success: { text: 'text-success', soft: 'bg-success-soft', line: 'border-success-line', solid: 'bg-success text-on-success' },
  warning: { text: 'text-warning', soft: 'bg-warning-soft', line: 'border-warning-line', solid: 'bg-warning text-on-warning' },
  danger: { text: 'text-danger', soft: 'bg-danger-soft', line: 'border-danger-line', solid: 'bg-danger text-on-danger' },
  info: { text: 'text-info', soft: 'bg-info-soft', line: 'border-info-line', solid: 'bg-info text-on-info' },
};

/** Accuracy (0–100) → tone, using the app's usual thresholds (≥ 85 good, ≥ 65 ok). */
export function accuracyTone(value: number): Tone {
  return value >= 85 ? 'success' : value >= 65 ? 'warning' : 'danger';
}

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
