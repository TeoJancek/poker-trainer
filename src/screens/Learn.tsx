import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { ArrowRightIcon, BookIcon, CheckIcon, ChevronLeftIcon, HalfIcon, LockIcon, XIcon } from '../components/icons';
import { LessonVisualView, RichText } from '../components/LessonContent';
import { TrainerSession, type SessionAnswer } from '../components/TrainerSession';
import { Button, LinkButton, Panel } from '../components/ui';
import { cx } from '../components/theme';
import { LESSONS, LESSON_IDS, getLesson, lessonDrill, type Lesson } from '../learn/lessons';
import {
  PASS_SCORE,
  QUIZ_LENGTH,
  completionPercent,
  continueIndex,
  formatScore,
  isCompleted,
  isPassed,
  isUnlocked,
  quizScore,
} from '../learn/progress';
import type { Result } from '../poker/grading';
import { getSpot } from '../poker/spots';
import { href, useRoute } from '../router';
import { recordLessonQuiz, useAppData } from '../state/store';

export function LearnScreen() {
  const { params } = useRoute();
  const lesson = getLesson(params.get('lesson') ?? '');
  return lesson ? <LessonView key={lesson.id} lesson={lesson} /> : <LessonList />;
}

// ───────────────────────────── Course overview ─────────────────────────────

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-mint transition-all" style={{ width: `${Math.max(value, 1.5)}%` }} />
    </div>
  );
}

function LessonList() {
  const { lessons: progress, settings } = useAppData();
  const percent = completionPercent(LESSON_IDS, progress);
  const done = LESSON_IDS.filter((id) => isCompleted(progress[id])).length;
  const next = LESSONS[continueIndex(LESSON_IDS, progress)];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learn"
        subtitle="A step-by-step preflop course. Read, then answer 5 hands."
        action={
          <LinkButton href={href('/glossary')} className="h-10 shrink-0 px-4 text-sm">
            <BookIcon width={17} height={17} /> Glossary
          </LinkButton>
        }
      />

      <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold text-muted">Course progress</span>
            <span className="text-sm tabular-nums text-muted">
              <b className="text-lg text-ink">{percent}%</b> · {done}/{LESSONS.length} lessons
            </span>
          </div>
          <div className="mt-2">
            <ProgressBar value={percent} />
          </div>
        </div>
        <LinkButton href={href('/learn', { lesson: next.id })} variant="primary" className="h-12 shrink-0 px-6">
          {done === 0 ? 'Start course' : done === LESSONS.length ? 'Review' : 'Continue'}
          <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
        </LinkButton>
      </Panel>

      <ol className="grid gap-2.5 md:grid-cols-2">
        {LESSONS.map((lesson, i) => {
          const p = progress[lesson.id];
          const completed = isCompleted(p);
          const unlocked = isUnlocked(LESSON_IDS, i, progress, settings.unlockAllLessons);
          const inner = (
            <>
              <span
                className={cx(
                  'flex size-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold tabular-nums',
                  completed ? 'bg-good/15 text-good' : unlocked ? 'bg-mint/12 text-mint' : 'bg-surface-3 text-faint',
                )}
              >
                {completed ? <CheckIcon width={20} height={20} strokeWidth={2.6} /> : unlocked ? i + 1 : <LockIcon width={18} height={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">
                  <span className="text-faint">{i + 1}. </span>
                  {lesson.title}
                </span>
                <span className="mt-0.5 block text-sm leading-snug text-muted">
                  {unlocked ? lesson.summary : 'Pass the previous lesson to unlock.'}
                </span>
              </span>
              {p && (
                <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums', completed ? 'bg-good/12 text-good' : 'bg-surface-3 text-muted')}>
                  Best {formatScore(p.bestScore)}/{QUIZ_LENGTH}
                </span>
              )}
            </>
          );
          return (
            <li key={lesson.id}>
              {unlocked ? (
                <a
                  href={href('/learn', { lesson: lesson.id })}
                  className="flex h-full items-center gap-3.5 rounded-3xl border border-line bg-surface p-4 transition hover:border-mint/40 hover:bg-surface-2 active:scale-[0.99]"
                >
                  {inner}
                </a>
              ) : (
                <div aria-disabled="true" className="flex h-full items-center gap-3.5 rounded-3xl border border-line/60 bg-surface/50 p-4 opacity-70">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!settings.unlockAllLessons && (
        <p className="text-center text-xs text-faint">
          Already know the basics? Turn on “Unlock all lessons” in{' '}
          <a href={href('/settings')} className="font-semibold text-muted underline">
            Settings
          </a>
          .
        </p>
      )}
    </div>
  );
}

// ───────────────────────────── One lesson: read → quiz → result ─────────────────────────────

type Step = 'read' | 'quiz' | 'result';
const STEPS: { id: Step; label: string }[] = [
  { id: 'read', label: 'Read' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'result', label: 'Result' },
];

function LessonView({ lesson }: { lesson: Lesson }) {
  const data = useAppData();
  const index = LESSON_IDS.indexOf(lesson.id);
  const unlocked = isUnlocked(LESSON_IDS, index, data.lessons, data.settings.unlockAllLessons);
  const [step, setStep] = useState<Step>('read');
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<SessionAnswer[]>([]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, attempt]);

  const onComplete = useCallback(
    (list: SessionAnswer[]) => {
      recordLessonQuiz(lesson.id, quizScore(list.map((a) => a.result)));
      setAnswers(list);
      setStep('result');
    },
    [lesson.id],
  );

  const startQuiz = () => {
    setAttempt((n) => n + 1);
    setStep('quiz');
  };

  if (!unlocked) {
    return (
      <div className="space-y-5">
        <LessonTopBar index={index} step={null} />
        <Panel className="py-10 text-center">
          <LockIcon width={36} height={36} className="mx-auto text-faint" />
          <p className="mt-3 text-lg font-semibold">{lesson.title} is locked</p>
          <p className="mt-1 text-sm text-muted">Pass the previous lesson first (at least {PASS_SCORE}/{QUIZ_LENGTH}).</p>
          <LinkButton href={href('/learn')} variant="primary" className="mt-5 h-12 px-8">
            All lessons
          </LinkButton>
        </Panel>
      </div>
    );
  }

  return (
    <div>
      <LessonTopBar index={index} step={step} />
      {step === 'read' && <ReadStep lesson={lesson} index={index} onStart={startQuiz} />}
      {step === 'quiz' && (
        <TrainerSession
          key={attempt}
          drill={lessonDrill(lesson)}
          dealing={data.settings.dealing}
          fourColor={data.settings.fourColorDeck}
          limit={QUIZ_LENGTH}
          lessonId={lesson.id}
          onComplete={onComplete}
        />
      )}
      {step === 'result' && (
        <ResultStep lesson={lesson} index={index} answers={answers} best={data.lessons[lesson.id]?.bestScore ?? 0} onRetry={startQuiz} onReread={() => setStep('read')} />
      )}
    </div>
  );
}

function LessonTopBar({ index, step }: { index: number; step: Step | null }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-4 topnav:pt-6 short:pt-3">
      <a href={href('/learn')} className="-ml-2 inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-muted transition hover:text-ink">
        <ChevronLeftIcon width={18} height={18} />
        Lesson {index + 1} of {LESSONS.length}
      </a>
      {step && (
        <ol className="flex items-center gap-1.5 text-xs font-semibold" aria-label="Lesson steps">
          {STEPS.map((s, i) => {
            const at = STEPS.findIndex((x) => x.id === step);
            return (
              <li
                key={s.id}
                aria-current={s.id === step ? 'step' : undefined}
                className={cx(
                  'rounded-full px-2.5 py-1',
                  s.id === step ? 'bg-mint/15 text-mint' : i < at ? 'text-muted' : 'text-faint',
                )}
              >
                {s.label}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function ReadStep({ lesson, index, onStart }: { lesson: Lesson; index: number; onStart: () => void }) {
  const visuals = lesson.visuals ?? [];
  return (
    <div className="pb-4">
      <div className={cx('mt-3 grid gap-5', visuals.length > 0 && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8')}>
        <article className="min-w-0">
          <p className="text-sm font-semibold text-mint">Lesson {index + 1}</p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight md:text-3xl">{lesson.title}</h1>
          <RichText text={lesson.body} className="mt-4 max-w-[68ch]" />
          <div className="mt-6 hidden gap-2.5 lg:flex">
            <StartButtons lesson={lesson} onStart={onStart} />
          </div>
        </article>
        {visuals.length > 0 && (
          <div className="min-w-0 space-y-4">
            {visuals.map((v, i) => (
              <LessonVisualView key={i} visual={v} />
            ))}
          </div>
        )}
      </div>
      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row lg:hidden">
        <StartButtons lesson={lesson} onStart={onStart} />
      </div>
    </div>
  );
}

function StartButtons({ lesson, onStart }: { lesson: Lesson; onStart: () => void }) {
  return (
    <>
      <Button variant="primary" size="lg" onClick={onStart} className="sm:px-8">
        Start quiz · {QUIZ_LENGTH} hands <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
      </Button>
      <LinkButton href={href('/train', { lesson: lesson.id })} className="h-14 px-6">
        Practice this spot
      </LinkButton>
    </>
  );
}

const RESULT_ICON: Record<Result, { Icon: typeof CheckIcon; className: string }> = {
  correct: { Icon: CheckIcon, className: 'bg-good/15 text-good' },
  mixed: { Icon: HalfIcon, className: 'bg-warn/15 text-warn' },
  mistake: { Icon: XIcon, className: 'bg-bad/15 text-bad' },
};

function ResultStep({
  lesson,
  index,
  answers,
  best,
  onRetry,
  onReread,
}: {
  lesson: Lesson;
  index: number;
  answers: SessionAnswer[];
  best: number;
  onRetry: () => void;
  onReread: () => void;
}) {
  const score = quizScore(answers.map((a) => a.result));
  const passed = isPassed(score);
  const nextLesson = LESSONS[index + 1];

  return (
    <div className="mx-auto max-w-2xl space-y-5 pt-4 pb-4">
      <Panel className="text-center">
        <p className={cx('text-sm font-semibold', passed ? 'text-good' : 'text-warn')}>
          {score === QUIZ_LENGTH ? 'Perfect!' : passed ? 'Lesson passed' : 'Not quite yet'}
        </p>
        <div className="mt-1 text-6xl font-bold tracking-tight tabular-nums">
          {formatScore(score)}
          <span className="text-3xl text-faint">/{QUIZ_LENGTH}</span>
        </div>
        <p className="mt-2 text-sm text-muted">
          {passed
            ? nextLesson
              ? `${nextLesson.title} is unlocked.`
              : 'You finished the whole course!'
            : `Score ${PASS_SCORE}/${QUIZ_LENGTH} or more to pass. Mixed answers count ½.`}
          {best > score && ` Best: ${formatScore(best)}/${QUIZ_LENGTH}.`}
        </p>
      </Panel>

      <Panel>
        <ul className="divide-y divide-line">
          {answers.map((a, i) => {
            const spot = getSpot(a.spotId);
            const { Icon, className } = RESULT_ICON[a.result];
            const chosen = spot?.actions.find((x) => x.kind === a.action)?.label ?? a.action;
            return (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-xl', className)}>
                  <Icon width={17} height={17} strokeWidth={2.6} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {a.hand} <span className="font-normal text-muted">· {spot?.title}</span>
                  </span>
                  <span className="block text-xs text-muted">You chose {chosen}</span>
                </span>
                <a href={href('/ranges', { spot: a.spotId, hand: a.hand })} className="shrink-0 text-xs font-semibold text-mint hover:underline">
                  Range →
                </a>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {passed && nextLesson ? (
          <LinkButton href={href('/learn', { lesson: nextLesson.id })} variant="primary" className="h-14 sm:col-span-2">
            Next lesson <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
          </LinkButton>
        ) : (
          !passed && (
            <Button variant="primary" size="lg" onClick={onRetry} className="sm:col-span-2">
              Retry quiz
            </Button>
          )
        )}
        {passed && (
          <Button size="lg" onClick={onRetry}>
            Retry quiz
          </Button>
        )}
        <LinkButton href={href('/train', { lesson: lesson.id })} className="h-14">
          Practice this spot
        </LinkButton>
        <Button size="lg" onClick={onReread}>
          Read again
        </Button>
        <LinkButton href={href('/learn')} variant="ghost" className={cx('h-14', !passed && 'sm:col-span-2')}>
          All lessons
        </LinkButton>
      </div>
    </div>
  );
}
