import type { KeyboardEvent, ReactNode } from 'react';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** One choice between OptionCards, however many headings and grids they're spread over. Arrow keys move and select. */
export function OptionGroup({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.key in STEPS)) return;
    const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
    const from = radios.indexOf(e.target as HTMLElement);
    if (from < 0) return;
    e.preventDefault();
    const next = radios[(from + STEPS[e.key] + radios.length) % radios.length];
    next.focus();
    next.click();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={className}>
      {children}
    </div>
  );
}
