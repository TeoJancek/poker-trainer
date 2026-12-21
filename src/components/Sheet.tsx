import { useEffect, useRef, type ReactNode } from 'react';
import { XIcon } from './icons';

/**
 * Modal sheet: slides up from the bottom on phones, a centered dialog on larger screens.
 * While one is open, trainer/quiz keyboard shortcuts are paused (they check for [aria-modal]).
 */
export function Sheet({
  title,
  eyebrow,
  subtitle,
  onClose,
  children,
  headerAction,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  headerAction?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade bg-black/60 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        className="relative max-h-[85dvh] w-full max-w-lg animate-slide-up overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {headerAction}
            {eyebrow && <div className="text-xs font-semibold uppercase tracking-[0.08em] text-mint">{eyebrow}</div>}
            <h2 id="sheet-title" className="mt-1 text-xl font-bold">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <XIcon width={20} height={20} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/** True while a sheet/dialog is open — keyboard shortcuts should do nothing then. */
export const isModalOpen = (): boolean => typeof document !== 'undefined' && document.querySelector('[aria-modal="true"]') !== null;
