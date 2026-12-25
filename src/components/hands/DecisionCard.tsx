/** What the coach says about one of your decisions. */
import { RESULT_META, ResultPill } from '../../design/Badge';
import { LinkButton } from '../../design/Button';
import type { Decision, GradeBasis, HandRecord } from '../../play/types';
import type { Result } from '../../poker/grading';
import { POSTFLOP_RESULT_LABELS } from '../../postflop/types';
import { InfoIcon, TargetIcon } from '../icons';
import { formatAmount } from '../table/describe';
import { TONE_CLASSES, cx } from '../theme';
import { practiceLink } from './links';
import { REPLAY_STREET_LABELS, actionText, fullAmount, isBest, priceText, type StepAction } from './replay';

/** Good / OK / Mistake, as in the postflop drills. */
export function GradePill({ result, size = 'sm', className }: { result: Result; size?: 'sm' | 'md'; className?: string }) {
  return <ResultPill result={result} label={POSTFLOP_RESULT_LABELS[result]} size={size} className={className} />;
}

/** The same grade as a small icon, for lists. */
export function GradeMark({ result, size = 18 }: { result: Result; size?: number }) {
  const { icon: Icon, tone } = RESULT_META[result];
  return (
    <span
      role="img"
      aria-label={POSTFLOP_RESULT_LABELS[result]}
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full', TONE_CLASSES[tone].soft, TONE_CLASSES[tone].text)}
      style={{ width: size, height: size }}
    >
      <Icon width={size * 0.62} height={size * 0.62} strokeWidth={3} />
    </span>
  );
}

const STRIP: Record<Result, string> = {
  correct: 'from-success/70 via-success/25',
  mixed: 'from-warning/70 via-warning/25',
  mistake: 'from-danger/70 via-danger/25',
};

const BASIS: Record<GradeBasis, { label: string; note: string }> = {
  chart: { label: 'Preflop chart', note: 'Compared with the preflop charts you train with.' },
  pushfold: { label: 'Push or fold', note: 'Compared with push/fold charts for short stacks.' },
  postflop: { label: 'Postflop coach', note: 'Based on the hands they are likely to have after this action.' },
  equity: { label: 'Equity and pot odds', note: 'Based on how often you win against the hands they are likely to have.' },
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Your chance to win on a 0–100% track, with a mark at what a call needs. */
function EquityBar({ equity, needed }: { equity: number; needed?: number }) {
  const enough = needed === undefined || equity >= needed;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-caption text-muted">
        <span>
          Your equity <b className="num ml-0.5 text-[1.0625rem] font-bold text-ink">{pct(equity)}</b>
        </span>
        {needed !== undefined && (
          <span>
            Needed to call <b className="num ml-0.5 text-[1.0625rem] font-bold text-ink">{pct(needed)}</b>
          </span>
        )}
      </div>
      <div aria-hidden="true" className="relative mt-2 h-2 rounded-full bg-surface-3">
        <div className={cx('h-full rounded-full', enough ? 'bg-success' : 'bg-danger')} style={{ width: `${Math.max(2, equity * 100)}%` }} />
        {needed !== undefined && <div className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface-2" style={{ left: `${needed * 100}%` }} />}
      </div>
    </div>
  );
}

function Choice({ label, value, detail, strong }: { label: string; value: string; detail?: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-faint">{label}</dt>
      <dd className={cx('mt-0.5 text-[1.0625rem] leading-snug font-bold tracking-[-0.01em]', strong ? 'text-success' : 'text-ink')}>
        {value}
        {detail && <span className="block text-caption font-medium text-muted">{detail}</span>}
      </dd>
    </div>
  );
}

export function DecisionCard({ hand, action, decision, className }: { hand: HandRecord; action: StepAction; decision: Decision; className?: string }) {
  const { grade } = decision;
  const did = actionText(hand, action);
  // What was already in front of you is part of a "raise to" total.
  const adds = action.type === 'raise' && action.added !== action.to ? `adds ${fullAmount(hand, action.added)}` : undefined;
  const differs = !isBest(did, action, grade.best);
  const practice = practiceLink(grade.training);
  const basis = BASIS[grade.basis];
  return (
    <section aria-label={`Your decision: ${POSTFLOP_RESULT_LABELS[grade.result]}`} className={cx('ds-card relative overflow-hidden p-4 sm:p-5', className)}>
      <div aria-hidden="true" className={cx('absolute inset-x-0 top-0 h-[3px] bg-linear-to-r to-transparent', STRIP[grade.result])} />
      <div className="flex items-center justify-between gap-3">
        <GradePill result={grade.result} size="md" />
        <span className="min-w-0 text-right text-caption leading-snug text-muted tabular">
          {REPLAY_STREET_LABELS[decision.street]} · {priceText(hand, action)}
        </span>
      </div>

      <dl className={cx('mt-3.5 grid gap-x-4 gap-y-2', differs && 'grid-cols-2')}>
        <Choice label="You" value={did} detail={adds} />
        {differs && <Choice strong label={grade.result === 'correct' ? 'Coach’s first choice' : 'Coach prefers'} value={grade.best} detail={grade.cost > 0 ? `worth about ${formatAmount(grade.cost)}bb more` : undefined} />}
      </dl>

      {grade.explanation && <p className="mt-3.5 text-body text-ink/90">{grade.explanation}</p>}

      {(grade.equity !== undefined || grade.hand) && (
        <div className="mt-4 space-y-3 rounded-tile bg-surface-2 px-3.5 py-3">
          {grade.equity !== undefined && <EquityBar equity={grade.equity} needed={grade.potOdds} />}
          {grade.hand && (
            <p className="flex items-baseline justify-between gap-3 text-caption text-muted">
              Your hand <span className="text-right text-[0.9375rem] font-semibold text-ink">{grade.hand}</span>
            </p>
          )}
        </div>
      )}

      {practice && (
        <LinkButton href={practice.href} variant="secondary" fullWidth leadingIcon={<TargetIcon />} className="mt-4 h-auto min-h-12 min-w-0 py-2 whitespace-normal">
          <span className="min-w-0 text-left leading-tight">
            Practice this spot<span className="block text-caption font-medium text-muted">{practice.label}</span>
          </span>
        </LinkButton>
      )}

      <p className="mt-4 flex gap-2 text-caption text-faint">
        <InfoIcon width={16} height={16} className="mt-px shrink-0 text-info" />
        <span>
          <span className="font-semibold text-muted">Coach advice, not solver output.</span> {basis.note}
        </span>
      </p>
    </section>
  );
}
