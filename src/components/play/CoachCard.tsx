/** The coach's grade of a decision: a chip, a card beside the table, and the whole story in a sheet. */
import { Button, ChevronRightIcon, Sheet, TargetIcon, cx } from '../../design';
import type { GameAction } from '../../engine/types';
import type { Decision, GradeBasis, LiveGrade } from '../../play/types';
import { PostflopResult } from '../postflop/PostflopFeedback';
import { choiceText, type Money } from './text';

const pct = (x: number) => `${Math.round(x * 100)}%`;

const BASIS: Record<GradeBasis, string> = {
  chart: 'Compared with the preflop charts you train with.',
  pushfold: 'With 15bb or less it’s mostly all-in or fold, so this is graded with a push/fold chart.',
  postflop: 'Compared with the options a coach would consider, against the hands they can have.',
  equity: 'Your chance to win against the hands they can have, compared with the price you got.',
};

/** "34% equity, 28% needed" */
export function equityText({ equity, potOdds }: LiveGrade): string | null {
  if (equity === undefined) return null;
  return potOdds === undefined ? `${pct(equity)} equity` : `${pct(equity)} equity, ${pct(potOdds)} needed`;
}

export interface Graded {
  decision: Decision;
  action: GameAction;
}

const RAIL = { correct: 'before:bg-success', mixed: 'before:bg-warning', mistake: 'before:bg-danger' } as const;

/** Tap for the explanation. Never blocks the table. */
export function CoachCard({ graded, m, onOpen, roomy, className }: { graded: Graded; m: Money; onOpen: () => void; /** Shows the explanation too. */ roomy?: boolean; className?: string }) {
  const { grade } = graded.decision;
  const equity = equityText(grade);
  const own = choiceText(graded.action, m);
  // A good decision needs no other one next to it.
  const title = grade.result === 'correct' || !grade.best || grade.best === own ? own : `Best: ${grade.best}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'relative flex w-full animate-slide-up items-center gap-3 overflow-hidden rounded-tile border border-line bg-surface-2 py-2 pr-2 pl-3.5 text-left transition-colors duration-150 before:absolute before:inset-y-0 before:left-0 before:w-1 can-hover:hover:bg-surface-3',
        RAIL[grade.result],
        roomy && 'items-start py-3',
        className,
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <PostflopResult result={grade.result} size="sm" />
          <span className="min-w-0 truncate text-sm font-semibold text-ink">{title}</span>
        </span>
        <span className={cx('mt-1 block text-caption tabular text-muted', !roomy && 'truncate')}>{[equity, 'Coach advice'].filter(Boolean).join(' · ')}</span>
        {roomy && grade.explanation && <span className="mt-1.5 block text-sm leading-snug text-ink/90 short:line-clamp-2">{grade.explanation}</span>}
      </span>
      <ChevronRightIcon width={18} height={18} className={cx('shrink-0 text-faint', roomy && 'mt-0.5')} />
    </button>
  );
}

/** While hero decides, the last grade shrinks to this in the corner of the table. */
export function GradeChip({ graded, onOpen }: { graded: Graded; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label="Coach: your last decision" className="hit-44 relative animate-pop rounded-full bg-surface shadow-raised">
      <PostflopResult result={graded.decision.grade.result} size="sm" />
    </button>
  );
}

/** Before the first grade, beside the table on big screens. */
export function CoachHint({ on }: { on: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-tile border border-dashed border-line-strong/70 px-3.5 py-3 text-caption text-muted">
      <TargetIcon width={20} height={20} className="shrink-0 text-mint" />
      {on ? 'The coach grades each decision here. Tap a grade for the reasons.' : 'The coach is quiet. Your grades are in the hand review.'}
    </div>
  );
}

export function GradeSheet({ graded, m, onClose }: { graded: Graded; m: Money; onClose: () => void }) {
  const { grade, street } = graded.decision;
  return (
    <Sheet
      title={grade.result === 'correct' ? 'Good decision' : grade.result === 'mixed' ? 'Close, but OK' : 'That was a mistake'}
      eyebrow={`Coach · ${street}`}
      onClose={onClose}
      footer={
        <Button variant="primary" fullWidth onClick={onClose}>
          Back to the table
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <PostflopResult result={grade.result} size="md" />
          <span className="text-sm text-muted">
            You chose <span className="font-semibold text-ink">{choiceText(graded.action, m)}</span>
          </span>
        </div>
        {grade.explanation && <p className="text-body text-ink/90">{grade.explanation}</p>}
        <dl className="grid grid-cols-2 gap-2">
          {grade.best && <Fact label="Best" value={grade.best} />}
          {grade.hand && <Fact label="Your hand" value={grade.hand} />}
          {grade.equity !== undefined && <Fact label="Your equity" value={pct(grade.equity)} />}
          {grade.potOdds !== undefined && <Fact label="Needed to call" value={pct(grade.potOdds)} />}
        </dl>
        <p className="text-caption text-muted">
          <span className="font-semibold text-ink">Coach advice, not solver output.</span> {BASIS[grade.basis]}
        </p>
      </div>
    </Sheet>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 rounded-tile border border-line bg-surface-2 px-3.5 py-2.5">
    <dt className="text-caption text-muted">{label}</dt>
    <dd className="mt-0.5 text-[15px] font-semibold text-ink tabular">{value}</dd>
  </div>
);
