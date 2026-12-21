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

export const RESULT_STYLES: Record<Result, { label: string; text: string; bg: string; ring: string }> = {
  correct: { label: 'Correct', text: 'text-good', bg: 'bg-good/12', ring: 'ring-good/40' },
  mixed: { label: 'Mixed', text: 'text-warn', bg: 'bg-warn/12', ring: 'ring-warn/40' },
  mistake: { label: 'Mistake', text: 'text-bad', bg: 'bg-bad/12', ring: 'ring-bad/40' },
};

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
