/** A multiple-choice lesson question: prompt, options, then the explanation and the lesson point. */
import { useEffect, useRef, type ReactNode } from 'react';
import { RememberLine, ResultBadge } from './FeedbackPanel';
import { ArrowRightIcon, CheckIcon, XIcon } from './icons';
import { isModalOpen } from './Sheet';
import { cx } from './theme';
import { Kbd } from './ui';
import type { QuizQuestion } from '../learn/lessons';

type Choice = Extract<QuizQuestion, { kind: 'choice' }>;
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function ChoiceQuestion({
  question,
  chosen,
  onChoose,
  onNext,
  nextLabel,
  label,
  headerRight,
  remember,
}: {
  question: Choice;
  /** The option picked, once answered. */
  chosen: number | undefined;
  onChoose: (index: number) => void;
  onNext: () => void;
  nextLabel: string;
  label: string;
  headerRight: ReactNode;
  remember: string;
}) {
  const answered = chosen !== undefined;
  const correct = chosen === question.answer;
  const feedbackRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (answered) requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, [answered]);

  // Keys: A–D or 1–4 to answer, Space / Enter / N for next.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isModalOpen()) return;
      const key = e.key.toUpperCase();
      if (answered) {
        if (e.key === ' ' || e.key === 'Enter' || key === 'N') {
          e.preventDefault();
          onNext();
        }
        return;
      }
      const index = /^[1-9]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      if (index >= 0 && index < question.options.length) onChoose(index);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answered, onChoose, onNext, question.options.length]);

  return (
    <div className="mx-auto max-w-2xl pt-4 pb-4 topnav:pt-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="rounded-full bg-mint/12 px-2.5 py-1 text-xs font-semibold text-mint">{label}</span>
          <h1 className="mt-3 text-xl font-bold leading-snug tracking-tight sm:text-2xl">{question.prompt}</h1>
        </div>
        <div className="shrink-0 text-right">{headerRight}</div>
      </div>

      <div className="mt-5 grid gap-2.5" role="group" aria-label="Answers">
        {question.options.map((option, i) => {
          const isAnswer = i === question.answer;
          const isChosen = i === chosen;
          return (
            <button
              key={option}
              type="button"
              disabled={answered}
              onClick={() => onChoose(i)}
              aria-pressed={isChosen}
              className={cx(
                'flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15.5px] font-semibold transition',
                !answered && 'border-line bg-surface-2 hover:border-mint/40 hover:bg-surface-3 active:scale-[0.99]',
                answered && isAnswer && 'border-good/60 bg-good/12 text-ink',
                answered && isChosen && !isAnswer && 'border-bad/60 bg-bad/10 text-ink',
                answered && !isAnswer && !isChosen && 'border-line/60 bg-surface-2/50 text-muted',
              )}
            >
              <span
                className={cx(
                  'flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                  answered && isAnswer ? 'bg-good text-bg' : answered && isChosen ? 'bg-bad text-white' : 'bg-surface-3 text-muted',
                )}
              >
                {answered && isAnswer ? <CheckIcon width={16} height={16} strokeWidth={3} /> : answered && isChosen ? <XIcon width={15} height={15} strokeWidth={3} /> : LETTERS[i]}
              </span>
              <span className="flex-1">{option}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div ref={feedbackRef} className="mt-4 animate-slide-up scroll-mt-4 space-y-3.5 rounded-3xl border border-line bg-surface p-4 sm:p-5">
          <ResultBadge result={correct ? 'correct' : 'mistake'} />
          <p className="text-[15px] leading-relaxed text-ink/90">{question.explanation}</p>
          <RememberLine text={remember} />
        </div>
      )}

      {answered && (
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 -mx-4 mt-4 border-t border-line/60 bg-bg/90 px-4 py-3 backdrop-blur-xl topnav:static topnav:mx-0 topnav:border-0 topnav:bg-transparent topnav:px-0 topnav:backdrop-blur-none">
          <button
            type="button"
            onClick={onNext}
            autoFocus
            className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-mint text-[17px] font-bold text-mint-ink shadow-[0_10px_30px_-12px] shadow-mint/60 transition hover:bg-mint-strong active:scale-[0.99] short:h-14"
          >
            {nextLabel} <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
            <Kbd>Space</Kbd>
          </button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {answered ? (correct ? 'Correct' : 'Mistake') : ''}
      </span>
    </div>
  );
}
