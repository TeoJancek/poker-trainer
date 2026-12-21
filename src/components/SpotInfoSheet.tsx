import { useEffect, useRef } from 'react';
import { getTerm, SPOT_TYPE_TERMS } from '../learn/glossary';
import { SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, type SpotType } from '../poker/spots';
import { href } from '../router';
import { XIcon } from './icons';

/** Short definition of a spot type + its key glossary terms. Bottom sheet on phones, dialog on larger screens. */
export function SpotInfoSheet({ type, onClose }: { type: SpotType; onClose: () => void }) {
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

  const terms = SPOT_TYPE_TERMS[type].map(getTerm).filter((t) => t !== undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade bg-black/60 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spot-info-title"
        className="relative max-h-[85dvh] w-full max-w-lg animate-slide-up overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-mint">Spot type</div>
            <h2 id="spot-info-title" className="mt-1 text-xl font-bold">
              {SPOT_TYPE_LABELS[type]}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{SPOT_TYPE_DESCRIPTIONS[type]}</p>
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
        <dl className="mt-4 space-y-3">
          {terms.map((t) => (
            <div key={t.id} className="rounded-2xl bg-surface-2 p-3.5">
              <dt className="font-semibold">{t.term}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">{t.definition}</dd>
            </div>
          ))}
        </dl>
        <a href={href('/glossary')} onClick={onClose} className="mt-4 inline-block text-sm font-semibold text-mint hover:underline">
          Open the full glossary →
        </a>
      </div>
    </div>
  );
}
