import { useEffect, useId, useRef, type ReactNode } from 'react';
import { XIcon } from './icons';
import { cx } from './theme';

// Body scroll lock shared by nested sheets.
let locks = 0;
let savedOverflow = '';
function lockScroll() {
  if (locks++ === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
}
function unlockScroll() {
  if (--locks === 0) document.body.style.overflow = savedOverflow;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal sheet: slides up from the bottom on phones, a centered dialog on larger screens.
 * Focus is trapped inside and returns to the opener on close; Escape and the backdrop close it.
 * While one is open, trainer/quiz keyboard shortcuts are paused (they check for [aria-modal]).
 */
export function Sheet({
  title,
  eyebrow,
  subtitle,
  onClose,
  children,
  headerAction,
  footer,
  size = 'md',
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  headerAction?: ReactNode;
  /** Sticky action area at the bottom (e.g. primary button). */
  footer?: ReactNode;
  /** md: 32rem wide · lg: 42rem wide (on tablets/desktop). */
  size?: 'md' | 'lg';
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    lockScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      // Keep Tab inside the sheet (only the top-most sheet handles it).
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      unlockScroll();
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          'relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line-strong/70 bg-surface-elevated shadow-raised',
          'animate-slide-up sm:max-h-[85dvh] sm:animate-scale-in sm:rounded-card',
          size === 'lg' ? 'max-w-2xl' : 'max-w-lg',
        )}
      >
        {/* grab handle (phones) — decorative */}
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-3 sm:pt-5">
          <div className="min-w-0">
            {headerAction}
            {eyebrow && <div className="eyebrow text-mint">{eyebrow}</div>}
            <h2 id={titleId} className="mt-1 text-xl font-bold tracking-tight">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors duration-150 hover:bg-surface-3 hover:text-ink active:scale-95"
          >
            <XIcon width={20} height={20} />
          </button>
        </div>
        <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4', footer ? 'pb-4' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5')}>
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">{footer}</div>
        )}
      </div>
    </div>
  );
}

/** True when Enter or Space belongs to the focused link or option, not to a keyboard shortcut. */
export const isOwnKey = (e: KeyboardEvent): boolean => (e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.closest('a, [role=radio]') !== null;

/** True while a sheet/dialog is open — keyboard shortcuts should do nothing then. */
export const isModalOpen = (): boolean => typeof document !== 'undefined' && document.querySelector('[aria-modal="true"]') !== null;
