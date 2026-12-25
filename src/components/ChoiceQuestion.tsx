/** A multiple-choice lesson question: prompt, options, then the explanation and the lesson point. */
import { sound } from '../sound';
import { useEffect, useRef, type ReactNode } from 'react';
import { RememberLine, ResultBadge } from './FeedbackPanel';
import { ArrowRightIcon, CheckIcon, XIcon } from './icons';
import { useIsFocusMode } from './focus';
import { isModalOpen } from './Sheet';
import { cx } from './theme';
import { Kbd } from './ui';
import { Button } from '../design/Button';
import { resultAnimationClass } from '../design/Feedback';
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
  const focus = useIsFocusMode();

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!answered) return;
    sound.play(correct ? 'correct' : 'mistake', { delayMs: 120 });
    requestAnimationFrame(() =>
        feedbackRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        }),
      );
  }, [answered, correct]);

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

  const stickyBottom = focus
    ? 'bottom-0 pb-[max(12px,env(safe-area-inset-bottom))]'
    : 'bottom-[calc(63px+env(safe-area-inset-bottom))] pb-3';

  return (
    <div className="mx-auto max-w-2xl pt-4 pb-4 topnav:pt-6">
      <div className="flex animate-fade-in items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex h-7 items-center rounded-full bg-mint-soft px-2.5 text-caption font-semibold text-mint">
            {label}
          </span>
          <h1 className="mt-3 text-[1.375rem] leading-snug font-bold tracking-[-0.02em] sm:text-2xl">{question.prompt}</h1>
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
                'flex min-h-14 w-full items-center gap-3 rounded-tile border px-4 py-3 text-left text-[15.5px] font-semibold transition-[background-color,border-color,color,scale] duration-150 ease-snappy',
                !answered &&
                  'animate-slide-up border-line bg-surface-2 can-hover:hover:border-mint/40 can-hover:hover:bg-surface-3 active:scale-[0.99]',
                answered && isAnswer && 'border-success-line bg-success-soft text-ink',
                answered && isChosen && !isAnswer && 'border-danger-line bg-danger-soft text-ink',
                answered && !isAnswer && !isChosen && 'border-line/60 bg-surface-2/50 text-muted',
                answered && isChosen && resultAnimationClass(correct ? 'correct' : 'mistake'),
              )}
              style={{ animationDelay: answered ? undefined : `${i * 35}ms` }}
            >
              <span
                className={cx(
                  'flex size-8 shrink-0 items-center justify-center rounded-[10px] text-caption font-bold',
                  answered && isAnswer
                    ? 'bg-success text-on-success'
                    : answered && isChosen
                      ? 'bg-danger text-on-danger'
                      : 'bg-surface-3 text-muted',
                )}
              >
                {answered && isAnswer ? (
                  <CheckIcon width={16} height={16} strokeWidth={3} />
                ) : answered && isChosen ? (
                  <XIcon width={15} height={15} strokeWidth={3} />
                ) : (
                  LETTERS[i]
                )}
              </span>
              <span className="flex-1">{option}</span>
              {answered && isAnswer && <span className="text-caption font-semibold text-success">Correct answer</span>}
              {answered && isChosen && !isAnswer && <span className="text-caption font-semibold text-danger">Your answer</span>}
            </button>
          );
        })}
      </div>

      {answered && (
        <div ref={feedbackRef} className="ds-card mt-4 animate-slide-up scroll-mt-4 space-y-3.5 p-4 sm:p-5">
          <ResultBadge result={correct ? 'correct' : 'mistake'} />
          <p className="text-body text-ink/90">{question.explanation}</p>
          <RememberLine text={remember} />
        </div>
      )}

      {answered && (
        <div
          className={cx(
            'sticky z-30 -mx-4 mt-4 border-t border-line/60 bg-bg/90 px-4 pt-3 backdrop-blur-xl backdrop-saturate-150 topnav:static topnav:mx-0 topnav:border-0 topnav:bg-transparent topnav:px-0 topnav:pb-0 topnav:backdrop-blur-none',
            stickyBottom,
          )}
        >
          <Button
            variant="primary"
            size="lg"
            fullWidth
            autoFocus
            onClick={onNext}
            className="h-16 text-[17px] font-bold short:h-14"
            trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
          >
            {nextLabel}
            <Kbd>Space</Kbd>
          </Button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {answered ? (correct ? 'Correct' : 'Mistake') : ''}
      </span>
    </div>
  );
}
