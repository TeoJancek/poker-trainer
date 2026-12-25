/** Feedback for a postflop answer: the grade, why, the numbers behind it and how every option was graded. */
import { RESULT_META, ResultPill } from '../../design/Badge';
import { situationOf } from '../../postflop/scenario';
import {
  POSTFLOP_RESULT_LABELS,
  type OptionAnalysis,
  type PostflopChoice,
  type PostflopScenario,
  type ScenarioAnalysis,
} from '../../postflop/types';
import type { Result } from '../../poker/grading';
import { RememberLine } from '../FeedbackPanel';
import { ChevronDownIcon, InfoIcon } from '../icons';
import { TONE_CLASSES, cx } from '../theme';
import { optionText } from './table';

const RESULT_STRIP: Record<Result, string> = {
  correct: 'from-success/70 via-success/25',
  mixed: 'from-warning/70 via-warning/25',
  mistake: 'from-danger/70 via-danger/25',
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Good / OK / Mistake: icon + label + colour. */
export function PostflopResult({ result, size = 'lg' }: { result: Result; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <ResultPill
      result={result}
      label={POSTFLOP_RESULT_LABELS[result]}
      size={size === 'sm' ? 'sm' : 'md'}
      className={cx(size !== 'sm' && 'animate-pop font-bold', size === 'lg' && 'h-9 px-3 text-base [&_svg]:size-[18px]')}
    />
  );
}

function Fact({ label, value, hint, wide }: { label: string; value: string; hint?: string; wide?: boolean }) {
  return (
    <div className={cx('min-w-0 rounded-tile border border-line bg-surface-2 px-3.5 py-2.5', wide && 'col-span-2')}>
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="mt-0.5">
        <span className={cx('text-ink', wide ? 'text-[15px] font-semibold' : 'num text-xl font-bold')}>{value}</span>
        {hint && <span className="block text-caption leading-snug text-faint">{hint}</span>}
      </dd>
    </div>
  );
}

export function PostflopFeedback({
  scenario,
  analysis,
  choice,
  remember,
}: {
  scenario: PostflopScenario;
  analysis: ScenarioAnalysis;
  choice: PostflopChoice;
  remember?: string;
}) {
  const options = situationOf(scenario).options;
  const graded = (c: PostflopChoice): OptionAnalysis | undefined => analysis.options.find((o) => o.choice === c);
  const named = (c: PostflopChoice): string => {
    const option = options.find((o) => o.choice === c);
    return option ? optionText(option) : c;
  };
  const chosen = graded(choice);
  const best = graded(analysis.best);
  if (!chosen) return null;
  // Betting numbers come from your bet, or from the best option when that is one.
  const bet = chosen.foldFrequency !== undefined ? chosen : best?.foldFrequency !== undefined ? best : undefined;

  return (
    <div className="ds-card relative animate-slide-up space-y-4 overflow-hidden p-4 sm:p-5">
      <div aria-hidden="true" className={cx('absolute inset-x-0 top-0 h-[3px] bg-linear-to-r to-transparent', RESULT_STRIP[chosen.result])} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PostflopResult result={chosen.result} />
        <span className="min-w-0 text-sm text-muted">
          You chose <span className="font-semibold text-ink">{named(choice)}</span>
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-body text-ink/90">{chosen.explanation}</p>
        {choice !== analysis.best && best && (
          <p className="text-body text-ink/90">
            <span className="font-semibold text-success">
              {chosen.result === 'correct' ? 'Coach’s first choice' : 'Best'}: {named(analysis.best)}.
            </span>{' '}
            {best.explanation}
          </p>
        )}
      </div>
      {remember && <RememberLine text={remember} />}

      <dl className="grid grid-cols-2 gap-2">
        <Fact label="Your equity" value={pct(analysis.equity)} hint="vs their likely hands" />
        {analysis.potOdds !== undefined ? (
          <Fact label="Pot odds" value={pct(analysis.potOdds)} hint="equity needed to call" />
        ) : (
          <Fact
            label="Board favours"
            value={Math.abs(analysis.rangeEquity - 0.5) < 0.02 ? 'Neither' : analysis.rangeEquity > 0.5 ? 'You' : 'Them'}
            hint={`your whole range: ${pct(analysis.rangeEquity)}`}
          />
        )}
        {bet?.foldFrequency !== undefined && (
          <Fact label="They fold" value={pct(bet.foldFrequency)} hint={`to ${named(bet.choice)}`} />
        )}
        {bet?.equityWhenCalled !== undefined && <Fact label="Equity when called" value={pct(bet.equityWhenCalled)} hint="if they don’t fold" />}
        <Fact wide label="Your hand" value={analysis.hand.label} hint={analysis.hand.outs > 0 ? `${analysis.hand.outs} outs to a straight or flush` : undefined} />
        <Fact wide label="Board" value={analysis.texture.label} />
      </dl>

      <div>
        <div className="eyebrow mb-2 text-muted">Every option</div>
        <ul className="overflow-hidden rounded-tile border border-line">
          {options.map((option) => {
            const o = graded(option.choice);
            if (!o) return null;
            const meta = RESULT_META[o.result];
            const isChosen = o.choice === choice;
            return (
              <li
                key={o.choice}
                className={cx(
                  'flex min-h-11 items-center gap-2.5 border-t border-line-subtle px-3 py-2 first:border-t-0',
                  isChosen ? 'bg-surface-3' : 'bg-surface-2/60',
                )}
              >
                <meta.icon width={17} height={17} strokeWidth={2.6} className={cx('shrink-0', TONE_CLASSES[meta.tone].text)} />
                <span className="min-w-0 flex-1 text-sm font-semibold tabular">
                  {optionText(option)}
                  {isChosen && <span className="ml-1.5 text-caption font-medium text-muted">your play</span>}
                  {o.choice === analysis.best && <span className="ml-1.5 text-caption font-semibold text-success">best</span>}
                </span>
                <span className={cx('shrink-0 text-caption font-semibold', TONE_CLASSES[meta.tone].text)}>{POSTFLOP_RESULT_LABELS[o.result]}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <CoachNote />
    </div>
  );
}

/** "Coach advice, not solver output", with how the grading works one tap away. */
export function CoachNote({ className }: { className?: string }) {
  return (
    <details className={cx('group rounded-tile border border-line bg-surface-2/60 text-caption text-muted', className)}>
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 rounded-tile px-3.5 py-2 [&::-webkit-details-marker]:hidden">
        <InfoIcon width={16} height={16} className="shrink-0 text-info" />
        <span className="font-semibold text-ink">Coach advice, not solver output</span>
        <span className="inline-flex items-center gap-0.5 pl-6 font-semibold text-mint sm:ml-auto sm:pl-0">
          How is this graded?
          <ChevronDownIcon width={15} height={15} strokeWidth={2.2} className="transition-transform duration-150 group-open:rotate-180" />
        </span>
      </summary>
      <ul className="list-disc space-y-1 px-3.5 pb-3 pl-8 marker:text-faint">
        <li>We estimate which hands they can have from the action so far, then count how often yours wins.</li>
        <li>Facing a bet, that equity is compared with your pot odds.</li>
        <li>When you bet, we estimate how often they fold and how you do when called.</li>
        <li>Simple rules cover the rest. Close options can both be Good, and a real opponent may play differently.</li>
      </ul>
    </details>
  );
}
