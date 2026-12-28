import type { HandClass } from '../poker/cards';
import type { Result } from '../poker/grading';
import { explain, explainSimple, handName } from '../poker/explain';
import { getRange, type ActionFrequencies } from '../poker/ranges';
import type { ActionKind, Spot } from '../poker/spots';
import { href } from '../router';
import { RESULT_META } from '../design/Badge';
import { CheckIcon, ChevronRightIcon, HalfIcon, SparkleIcon, XIcon } from './icons';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { RANGE_BASIS } from '../poker/ranges/basis';
import { FrequencyBar, RangeGrid, RangeLegend } from './RangeGrid';
import { TONE_CLASSES, cx } from './theme';

export interface AnswerInfo {
  action: ActionKind;
  result: Result;
  freqs: ActionFrequencies;
  ratingDelta: number;
}

const RESULT_ICON = {
  correct: CheckIcon,
  mixed: HalfIcon,
  mistake: XIcon,
} as const;
/** Thin coloured strip at the top of the feedback card. */
const RESULT_STRIP: Record<Result, string> = {
  correct: 'from-success/70 via-success/25',
  mixed: 'from-warning/70 via-warning/25',
  mistake: 'from-danger/70 via-danger/25',
};

/** Correct / Mixed / Mistake pill — icon + label + colour. */
export function ResultBadge({ result, compact }: { result: Result; compact?: boolean }) {
  const meta = RESULT_META[result];
  const t = TONE_CLASSES[meta.tone];
  const Icon = RESULT_ICON[result];
  return (
    <span
      className={cx(
        'inline-flex shrink-0 animate-pop items-center gap-1.5 rounded-full font-bold ring-1 ring-inset ring-current/25',
        t.text,
        t.soft,
        compact ? 'h-8 px-2.5 text-sm' : 'h-9 px-3 text-base',
      )}
    >
      <Icon width={compact ? 16 : 18} height={compact ? 16 : 18} strokeWidth={2.6} />
      {meta.label}
    </span>
  );
}

export function RatingDelta({ delta }: { delta: number }) {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  return (
    <span className={cx('text-sm font-semibold tabular', delta > 0 ? 'text-success' : delta < 0 ? 'text-danger' : 'text-muted')}>
      {sign}
      {Math.abs(delta).toFixed(1)} rating
    </span>
  );
}

/** "Remember from the lesson: …" callout under a quiz answer. */
export function RememberLine({ text }: { text: string }) {
  return (
    <p className="flex gap-2.5 rounded-tile border border-mint/25 bg-mint-soft px-3.5 py-3 text-body text-ink/90">
      <SparkleIcon width={18} height={18} className="mt-0.5 shrink-0 text-mint" />
      <span>
        <span className="font-semibold text-mint">Remember from the lesson:</span> {text}
      </span>
    </p>
  );
}

/** Whether the range is calculated or approximated, and for which blinds. */
export function RangeNote({ stack, className }: { stack: Depth; className?: string }) {
  const { label, text } = RANGE_BASIS[stack];
  return (
    <p className={cx('text-caption text-muted', className)}>
      <span className="font-semibold text-ink">{label}.</span> {text}
    </p>
  );
}

export function FeedbackPanel({
  spot,
  hand,
  answer,
  simple,
  remember,
}: {
  spot: Spot;
  hand: HandClass;
  answer: AnswerInfo;
  simple?: boolean;
  remember?: string;
}) {
  const chosen = spot.actions.find((a) => a.kind === answer.action);
  return (
    <div className="ds-card relative animate-slide-up space-y-4 overflow-hidden p-4 sm:p-5">
      <div
        aria-hidden="true"
        className={cx('absolute inset-x-0 top-0 h-[3px] bg-linear-to-r to-transparent', RESULT_STRIP[answer.result])}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <ResultBadge result={answer.result} />
          <span className="text-sm text-muted">
            You chose <span className="font-semibold text-ink">{chosen?.label}</span>
          </span>
        </div>
        <RatingDelta delta={answer.ratingDelta} />
      </div>

      <div>
        <div className="eyebrow mb-2 text-muted">Correct strategy · {handName(hand)}</div>
        <FrequencyBar spot={spot} freqs={answer.freqs} />
      </div>

      <p className="text-body text-ink/90">{(simple ? explainSimple : explain)(spot, hand, answer.freqs)}</p>
      {remember && <RememberLine text={remember} />}

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="eyebrow truncate text-muted">{spot.title} range</span>
          <a
            href={href('/ranges', { spot: spot.id, hand })}
            className="relative hit-44 inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-mint transition-colors duration-150 can-hover:hover:text-mint-strong"
          >
            Study this spot <ChevronRightIcon width={15} height={15} strokeWidth={2.2} />
          </a>
        </div>
        <RangeGrid range={getRange(spot.id)} highlight={hand} />
        <RangeLegend spot={spot} className="mt-3" />
        {spot.stack !== DEFAULT_DEPTH && <RangeNote stack={spot.stack} className="mt-3" />}
      </div>
    </div>
  );
}
