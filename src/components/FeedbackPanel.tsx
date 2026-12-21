import type { HandClass } from '../poker/cards';
import type { Result } from '../poker/grading';
import { explain, explainSimple, handName } from '../poker/explain';
import { getRange, type ActionFrequencies } from '../poker/ranges';
import type { ActionKind, Spot } from '../poker/spots';
import { href } from '../router';
import { CheckIcon, HalfIcon, XIcon } from './icons';
import { FrequencyBar, RangeGrid, RangeLegend } from './RangeGrid';
import { RESULT_STYLES, cx } from './theme';

export interface AnswerInfo {
  action: ActionKind;
  result: Result;
  freqs: ActionFrequencies;
  ratingDelta: number;
}

const RESULT_ICON = { correct: CheckIcon, mixed: HalfIcon, mistake: XIcon } as const;

export function ResultBadge({ result, compact }: { result: Result; compact?: boolean }) {
  const s = RESULT_STYLES[result];
  const Icon = RESULT_ICON[result];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full font-bold ring-1', s.text, s.bg, s.ring, compact ? 'px-2.5 py-1 text-sm' : 'px-3 py-1.5 text-base')}>
      <Icon width={compact ? 16 : 18} height={compact ? 16 : 18} strokeWidth={2.6} />
      {s.label}
    </span>
  );
}

export function RatingDelta({ delta }: { delta: number }) {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  return (
    <span className={cx('text-sm font-semibold tabular-nums', delta > 0 ? 'text-good' : delta < 0 ? 'text-bad' : 'text-muted')}>
      {sign}
      {Math.abs(delta).toFixed(1)} rating
    </span>
  );
}

/** "Remember from the lesson: …" callout under a quiz answer. */
export function RememberLine({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-mint/25 bg-mint/[0.07] px-3.5 py-2.5 text-[14.5px] leading-relaxed text-ink/90">
      <span className="font-semibold text-mint">Remember from the lesson:</span> {text}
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
    <div className="animate-slide-up space-y-4 rounded-3xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <ResultBadge result={answer.result} />
          <span className="text-sm text-muted">
            You chose <span className="font-semibold text-ink">{chosen?.label}</span>
          </span>
        </div>
        <RatingDelta delta={answer.ratingDelta} />
      </div>

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
          Correct strategy · {handName(hand)}
        </div>
        <FrequencyBar spot={spot} freqs={answer.freqs} />
      </div>

      <p className="text-[15px] leading-relaxed text-ink/90">{(simple ? explainSimple : explain)(spot, hand, answer.freqs)}</p>
      {remember && <RememberLine text={remember} />}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{spot.title} range</span>
          <a href={href('/ranges', { spot: spot.id, hand })} className="text-xs font-semibold text-mint hover:underline">
            Study this spot →
          </a>
        </div>
        <RangeGrid range={getRange(spot.id)} highlight={hand} />
        <RangeLegend spot={spot} className="mt-3" />
      </div>
    </div>
  );
}
