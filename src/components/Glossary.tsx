import { useState } from 'react';
import { GLOSSARY, SPOT_TYPE_TERMS, getTerm, type GlossaryTerm } from '../learn/glossary';
import { SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, type SpotType } from '../poker/spots';
import { ChevronLeftIcon } from './icons';
import { Sheet } from './Sheet';
import { cx } from './theme';

export function TermCard({ term, highlight, compact }: { term: GlossaryTerm; highlight?: boolean; compact?: boolean }) {
  return (
    <div
      id={`term-${term.id}`}
      className={cx(
        'scroll-mt-20 border',
        compact ? 'rounded-2xl border-transparent bg-surface-2 p-3.5' : 'rounded-3xl bg-surface p-4 sm:p-5',
        highlight ? 'border-mint/60 ring-1 ring-mint/40' : !compact && 'border-line',
      )}
    >
      <dt className={cx('font-bold', compact ? 'font-semibold' : 'text-[17px]')}>{term.term}</dt>
      <dd className={cx('mt-1 leading-relaxed text-muted', compact ? 'text-sm' : 'text-[15px]')}>{term.definition}</dd>
    </div>
  );
}

/** The whole glossary in a sheet — used inside quizzes and the trainer, so you never lose your place. */
export function GlossarySheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Glossary" eyebrow="Learn" subtitle="Close it to get back to your hand." onClose={onClose}>
      <dl className="space-y-2.5">
        {GLOSSARY.map((t) => (
          <TermCard key={t.id} term={t} compact />
        ))}
      </dl>
    </Sheet>
  );
}

/** Short definition of a spot type + its key terms, with the full glossary one tap away (in the same sheet). */
export function SpotInfoSheet({ type, onClose }: { type: SpotType; onClose: () => void }) {
  const [full, setFull] = useState(false);
  if (full) {
    return (
      <Sheet
        title="Glossary"
        onClose={onClose}
        headerAction={
          <button type="button" onClick={() => setFull(false)} className="-ml-2 mb-1 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted hover:text-ink">
            <ChevronLeftIcon width={16} height={16} /> {SPOT_TYPE_LABELS[type]}
          </button>
        }
      >
        <dl className="space-y-2.5">
          {GLOSSARY.map((t) => (
            <TermCard key={t.id} term={t} compact highlight={SPOT_TYPE_TERMS[type].includes(t.id)} />
          ))}
        </dl>
      </Sheet>
    );
  }
  const terms = SPOT_TYPE_TERMS[type].map(getTerm).filter((t) => t !== undefined);
  return (
    <Sheet title={SPOT_TYPE_LABELS[type]} eyebrow="Spot type" subtitle={SPOT_TYPE_DESCRIPTIONS[type]} onClose={onClose}>
      <dl className="space-y-3">
        {terms.map((t) => (
          <TermCard key={t.id} term={t} compact />
        ))}
      </dl>
      <button type="button" onClick={() => setFull(true)} className="mt-4 text-sm font-semibold text-mint hover:underline">
        Open the full glossary →
      </button>
    </Sheet>
  );
}
