import { useState, type CSSProperties } from 'react';
import { GLOSSARY, SPOT_TYPE_TERMS, getTerm, type GlossaryTerm } from '../learn/glossary';
import { SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, type SpotType } from '../poker/spots';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { Sheet } from './Sheet';
import { cx } from './theme';

export function TermCard({
  term,
  highlight,
  compact,
  className,
  style,
}: {
  term: GlossaryTerm;
  highlight?: boolean;
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      id={`term-${term.id}`}
      style={style}
      className={cx(
        className,
        'scroll-mt-20 border transition-[border-color,box-shadow] duration-200',
        compact ? 'rounded-tile border-transparent bg-surface-2 p-3.5' : 'rounded-card bg-surface p-4 shadow-card sm:p-5',
        highlight
          ? 'border-mint/60 shadow-[0_0_0_1px_rgb(62_230_168/0.4),0_10px_30px_-16px_rgb(62_230_168/0.5)]'
          : !compact && 'border-line',
      )}
    >
      <dt className={cx(compact ? 'font-semibold' : 'text-heading', highlight && 'text-mint')}>{term.term}</dt>
      <dd className={cx('mt-1 text-muted', compact ? 'text-sm leading-relaxed' : 'text-body')}>{term.definition}</dd>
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
          <button
            type="button"
            onClick={() => setFull(false)}
            className="relative hit-44 -ml-2 mb-1 inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted transition-colors duration-150 hover:text-ink"
          >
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
      <button
        type="button"
        onClick={() => setFull(true)}
        className="relative hit-44 mt-4 inline-flex items-center gap-1 text-sm font-semibold text-mint transition-colors duration-150 hover:text-mint-strong"
      >
        Open the full glossary <ChevronRightIcon width={16} height={16} strokeWidth={2.2} />
      </button>
    </Sheet>
  );
}
