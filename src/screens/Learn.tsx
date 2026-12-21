import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { ChoiceQuestion } from '../components/ChoiceQuestion';
import type { AnswerInfo } from '../components/FeedbackPanel';
import { GlossarySheet } from '../components/Glossary';
import { HandQuestion } from '../components/HandQuestion';
import { ArrowRightIcon, BookIcon, CheckIcon, ChevronLeftIcon, HalfIcon, LockIcon, XIcon } from '../components/icons';
import { LessonVisualView, RichText } from '../components/LessonContent';
import { newId } from '../components/TrainerSession';
import { Button, LinkButton, Panel } from '../components/ui';
import { cx } from '../components/theme';
import { LESSONS, LESSON_IDS, getLesson, rememberLine, type Lesson } from '../learn/lessons';
import {
  PASS_SCORE,
  QUIZ_LENGTH,
  completionPercent,
  continueIndex,
  formatScore,
  isCompleted,
  isPassed,
  isUnlocked,
} from '../learn/progress';
import { gradeChoice, gradeHand, isAnswered, isLastQuestion, questionNumber, runScore, type QuizRun } from '../learn/quiz';
import { closeness } from '../poker/dealer';
import type { Result } from '../poker/grading';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta } from '../poker/rating';
import { getSpot, type ActionKind } from '../poker/spots';
import { href, navigate, useRoute } from '../router';
import { advanceQuiz, answerQuiz, finishQuiz, getAppData, startQuiz, useAppData } from '../state/store';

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

/** Start a lesson's quiz from question 1 and open it. */
function restartQuiz(lessonId: string, replace = false) {
  startQuiz(lessonId);
  navigate('/learn', { lesson: lessonId, step: 'quiz' }, { replace });
}

const resumeHref = (lessonId: string) => href('/learn', { lesson: lessonId, step: 'quiz' });

function ResumeCard({ run }: { run: QuizRun }) {
  const lesson = getLesson(run.lessonId);
  if (!lesson) return null;
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-mint/30 bg-mint/[0.06] p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-mint">Quiz in progress</div>
        <div className="truncate text-[15px] font-semibold">
          Lesson {LESSON_IDS.indexOf(lesson.id) + 1}: {lesson.title}
        </div>
        <div className="text-xs text-muted">
          Question {questionNumber(run)}/{run.items.length} · {formatScore(runScore(run))} points so far
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <LinkButton href={resumeHref(lesson.id)} variant="primary" className="h-11 flex-1 px-5 text-sm sm:flex-none">
          Resume quiz ({questionNumber(run)}/{run.items.length})
        </LinkButton>
        <Button size="sm" className="h-11 px-4" onClick={() => restartQuiz(lesson.id)}>
          Restart
        </Button>
      </div>
    </div>
  );
}

function LessonList() {
  const { lessons: progress, settings, quizzes } = useAppData();
  const inProgress = Object.values(quizzes)
    .filter((r) => !r.finished)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const percent = completionPercent(LESSON_IDS, progress);
  const done = LESSON_IDS.filter((id) => isCompleted(progress[id])).length;
  const next = LESSONS[continueIndex(LESSON_IDS, progress)];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learn"
        subtitle="A step-by-step preflop course. Read, then answer 5 questions."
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

      {inProgress.map((run) => (
        <ResumeCard key={run.lessonId} run={run} />
      ))}

      <ol className="grid gap-2.5 md:grid-cols-2">
        {LESSONS.map((lesson, i) => {
          const p = progress[lesson.id];
          const run = quizzes[lesson.id];
          const running = run && !run.finished ? run : undefined;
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
              {running ? (
                <span className="shrink-0 rounded-full bg-mint/12 px-2.5 py-1 text-xs font-bold tabular-nums text-mint">
                  Quiz {questionNumber(running)}/{running.items.length}
                </span>
              ) : p && (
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

// ───────────────────────────── One lesson: read → intro → quiz → result ─────────────────────────────
//
// The step lives in the URL (#/learn?lesson=rfi&step=quiz) and the quiz itself in saved app state,
// so leaving (another tab, a link, a reload) and coming back lands on the same question.

type View = 'read' | 'intro' | 'quiz' | 'result';

/** What to show for a requested step, given the saved run. */
function resolveView(step: string | null, run: QuizRun | undefined): View {
  if (step === 'quiz') return run ? (run.finished ? 'result' : 'quiz') : 'intro';
  if (step === 'result') return run?.finished ? 'result' : run ? 'quiz' : 'read';
  if (step === 'intro') return 'intro';
  return 'read';
}

const STEPS: { id: 'read' | 'quiz' | 'result'; label: string }[] = [
  { id: 'read', label: 'Read' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'result', label: 'Result' },
];

function LessonView({ lesson }: { lesson: Lesson }) {
  const { params } = useRoute();
  const data = useAppData();
  const index = LESSON_IDS.indexOf(lesson.id);
  const unlocked = isUnlocked(LESSON_IDS, index, data.lessons, data.settings.unlockAllLessons);
  const run = data.quizzes[lesson.id];
  const view = resolveView(params.get('step'), run);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  if (!unlocked) {
    return (
      <div className="space-y-5">
        <LessonTopBar index={index} view={null} />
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

  const unfinished = run && !run.finished ? run : undefined;
  return (
    <div>
      {view === 'read' && (
        <>
          <LessonTopBar index={index} view={view} />
          <ReadStep lesson={lesson} index={index} run={unfinished} />
        </>
      )}
      {view === 'intro' && (
        <>
          <LessonTopBar index={index} view={view} />
          <IntroStep lesson={lesson} run={unfinished} />
        </>
      )}
      {view === 'quiz' && run && <QuizStep lesson={lesson} index={index} run={run} />}
      {view === 'result' && run && (
        <>
          <LessonTopBar index={index} view={view} />
          <ResultStep lesson={lesson} index={index} run={run} best={data.lessons[lesson.id]?.bestScore ?? 0} />
        </>
      )}
    </div>
  );
}

function LessonTopBar({ index, view, onGlossary }: { index: number; view: View | null; onGlossary?: () => void }) {
  const current = view === 'intro' ? 'quiz' : view;
  const at = STEPS.findIndex((x) => x.id === current);
  return (
    <div className="flex items-center justify-between gap-3 pt-4 topnav:pt-6 short:pt-3">
      <a href={href('/learn')} className="-ml-2 inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-muted transition hover:text-ink">
        <ChevronLeftIcon width={18} height={18} />
        Lesson {index + 1}
        <span className="hidden sm:inline"> of {LESSONS.length}</span>
      </a>
      <div className="flex items-center gap-2">
        {current && (
          <ol className="flex items-center gap-1 text-xs font-semibold" aria-label="Lesson steps">
            {STEPS.map((s, i) => (
              <li
                key={s.id}
                aria-current={s.id === current ? 'step' : undefined}
                className={cx('rounded-full px-2.5 py-1', s.id === current ? 'bg-mint/15 text-mint' : i < at ? 'text-muted' : 'text-faint')}
              >
                {s.label}
              </li>
            ))}
          </ol>
        )}
        {onGlossary && (
          <button
            type="button"
            onClick={onGlossary}
            aria-label="Glossary"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-sm font-semibold text-muted transition hover:text-ink"
          >
            <BookIcon width={16} height={16} />
            <span className="hidden sm:inline">Glossary</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Resume / restart controls for a quiz in progress. */
function ResumeButtons({ lesson, run }: { lesson: Lesson; run: QuizRun }) {
  return (
    <>
      <LinkButton href={resumeHref(lesson.id)} variant="primary" className="h-14 px-8">
        Resume quiz (question {questionNumber(run)}/{run.items.length}) <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
      </LinkButton>
      <Button size="lg" onClick={() => restartQuiz(lesson.id)}>
        Restart quiz
      </Button>
    </>
  );
}

function ReadStep({ lesson, index, run }: { lesson: Lesson; index: number; run: QuizRun | undefined }) {
  const visuals = lesson.visuals ?? [];
  const actions = run ? (
    <ResumeButtons lesson={lesson} run={run} />
  ) : (
    <>
      <LinkButton href={href('/learn', { lesson: lesson.id, step: 'intro' })} variant="primary" className="h-14 px-8">
        Take the quiz · {QUIZ_LENGTH} questions <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
      </LinkButton>
      <LinkButton href={href('/train', { lesson: lesson.id })} className="h-14 px-6">
        Practice this spot
      </LinkButton>
    </>
  );
  return (
    <div className="pb-4">
      {run && (
        <div className="mt-3">
          <ResumeCard run={run} />
        </div>
      )}
      <div className={cx('mt-3 grid gap-5', visuals.length > 0 && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8')}>
        <article className="min-w-0">
          <p className="text-sm font-semibold text-mint">Lesson {index + 1}</p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight md:text-3xl">{lesson.title}</h1>
          <RichText text={lesson.body} className="mt-4 max-w-[68ch]" />
          <div className="mt-6 hidden gap-2.5 lg:flex">{actions}</div>
        </article>
        {visuals.length > 0 && (
          <div className="min-w-0 space-y-4">
            {visuals.map((v, i) => (
              <LessonVisualView key={i} visual={v} />
            ))}
          </div>
        )}
      </div>
      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row lg:hidden">{actions}</div>
    </div>
  );
}

function IntroStep({ lesson, run }: { lesson: Lesson; run: QuizRun | undefined }) {
  const { intro } = lesson;
  const counts = {
    hands: lesson.questions.filter((q) => q.kind !== 'choice').length,
    choice: lesson.questions.filter((q) => q.kind === 'choice').length,
  };
  return (
    <div className="mx-auto max-w-2xl pt-4 pb-4">
      <Panel className="space-y-5 sm:p-7">
        <div>
          <p className="text-sm font-semibold text-mint">
            {QUIZ_LENGTH} questions · {counts.choice ? `${counts.hands} hands + ${counts.choice} multiple choice` : 'all hands'}
          </p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight md:text-3xl">{intro.title}</h1>
          <p className="mt-2 text-[15.5px] leading-relaxed text-ink/85">{intro.covers}</p>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">What to focus on</div>
          <ul className="space-y-2">
            {intro.focus.map((f) => (
              <li key={f} className="flex gap-2.5 text-[15px] leading-relaxed">
                <CheckIcon width={18} height={18} strokeWidth={2.6} className="mt-0.5 shrink-0 text-mint" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-faint">Pass with {PASS_SCORE}/{QUIZ_LENGTH} or more. Mixed answers count ½.</p>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          {run ? (
            <ResumeButtons lesson={lesson} run={run} />
          ) : (
            <Button variant="primary" size="lg" onClick={() => restartQuiz(lesson.id, true)} className="sm:px-10">
              Start quiz <ArrowRightIcon width={18} height={18} strokeWidth={2.4} />
            </Button>
          )}
        </div>
        <a href={href('/learn', { lesson: lesson.id })} className="inline-block text-sm font-semibold text-mint hover:underline">
          ← Re-read lesson
        </a>
      </Panel>
    </div>
  );
}

const DOT_COLOR: Record<Result, string> = { correct: 'bg-good', mixed: 'bg-warn', mistake: 'bg-bad' };

function QuizProgress({ run }: { run: QuizRun }) {
  return (
    <>
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Question</div>
      <div className="text-lg font-bold tabular-nums">
        {questionNumber(run)}/{run.items.length}
      </div>
      <div className="mt-1 flex justify-end gap-1" aria-hidden>
        {run.items.map((_, i) => (
          <span key={i} className={cx('size-2 rounded-full', run.answers[i] ? DOT_COLOR[run.answers[i].result] : i === run.position ? 'bg-mint/50' : 'bg-surface-3')} />
        ))}
      </div>
    </>
  );
}

function QuizStep({ lesson, index, run }: { lesson: Lesson; index: number; run: QuizRun }) {
  const { settings } = useAppData();
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const question = lesson.questions[run.position];
  const item = run.items[run.position];
  const current = run.answers[run.position];
  const last = isLastQuestion(run);

  const onNext = useCallback(() => {
    if (!isAnswered(run)) return;
    if (last) {
      finishQuiz(lesson.id);
      navigate('/learn', { lesson: lesson.id, step: 'result' }, { replace: true });
    } else {
      advanceQuiz(lesson.id);
      window.scrollTo(0, 0);
    }
  }, [run, last, lesson.id]);

  const onAnswer = useCallback(
    (action: ActionKind) => {
      if (item.kind !== 'hand' || isAnswered(run)) return;
      const spot = getSpot(item.spotId);
      if (!spot || !spot.actions.some((a) => a.kind === action)) return;
      const result = gradeHand(item.spotId, item.hand, action);
      const delta = ratingDelta(getAppData().rating, difficultyFor(closeness(spot, item.hand)), result);
      answerQuiz(
        lesson.id,
        { result, action, ratingDelta: delta },
        {
          id: newId(),
          ts: Date.now(),
          spotId: spot.id,
          spotType: spot.type,
          hero: spot.hero,
          villain: spot.villain,
          hand: item.hand,
          action,
          result,
          ratingDelta: delta,
          source: 'lesson',
          lessonId: lesson.id,
        },
      );
    },
    [item, run, lesson.id],
  );

  const onChoose = useCallback(
    (choice: number) => {
      if (question.kind !== 'choice' || isAnswered(run)) return;
      answerQuiz(lesson.id, { result: gradeChoice(question, choice), choice });
    },
    [question, run, lesson.id],
  );

  const handAnswer = useMemo<AnswerInfo | null>(() => {
    if (item.kind !== 'hand' || !current?.action) return null;
    return { action: current.action, result: current.result, freqs: getFrequencies(item.spotId, item.hand), ratingDelta: current.ratingDelta ?? 0 };
  }, [item, current]);

  const nextLabel = last ? 'See result' : 'Next question';
  const remember = rememberLine(lesson, question);
  const header = <QuizProgress run={run} />;

  return (
    <>
      <LessonTopBar index={index} view="quiz" onGlossary={() => setGlossaryOpen(true)} />
      {item.kind === 'hand' && question.kind !== 'choice' ? (
        <HandQuestion
          spot={getSpot(item.spotId)!}
          hand={item.hand}
          cards={item.cards}
          dealKey={`${run.startedAt}-${run.position}`}
          answer={handAnswer}
          onAnswer={onAnswer}
          onNext={onNext}
          nextLabel={nextLabel}
          label={lesson.title}
          headerRight={header}
          fourColor={settings.fourColorDeck}
          simple={lesson.practice.simple}
          remember={remember}
        />
      ) : question.kind === 'choice' ? (
        <ChoiceQuestion
          key={`${run.startedAt}-${run.position}`}
          question={question}
          chosen={current?.choice}
          onChoose={onChoose}
          onNext={onNext}
          nextLabel={nextLabel}
          label={lesson.title}
          headerRight={header}
          remember={remember}
        />
      ) : null}
      {glossaryOpen && <GlossarySheet onClose={() => setGlossaryOpen(false)} />}
    </>
  );
}

const RESULT_ICON: Record<Result, { Icon: typeof CheckIcon; className: string }> = {
  correct: { Icon: CheckIcon, className: 'bg-good/15 text-good' },
  mixed: { Icon: HalfIcon, className: 'bg-warn/15 text-warn' },
  mistake: { Icon: XIcon, className: 'bg-bad/15 text-bad' },
};

function ResultStep({ lesson, index, run, best }: { lesson: Lesson; index: number; run: QuizRun; best: number }) {
  const score = runScore(run);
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
          {run.answers.map((a, i) => {
            const item = run.items[i];
            const question = lesson.questions[i];
            const { Icon, className } = RESULT_ICON[a.result];
            let title: string;
            let detail: string;
            let link: string | undefined;
            if (item.kind === 'hand') {
              const spot = getSpot(item.spotId);
              title = `${item.hand} · ${spot?.title ?? item.spotId}`;
              detail = `You chose ${spot?.actions.find((x) => x.kind === a.action)?.label ?? a.action}`;
              link = href('/ranges', { spot: item.spotId, hand: item.hand });
            } else {
              title = question.kind === 'choice' ? question.prompt : 'Question';
              const picked = question.kind === 'choice' && a.choice !== undefined ? question.options[a.choice] : '';
              detail = a.result === 'correct' ? `You answered ${picked}` : `You answered ${picked} · correct: ${question.kind === 'choice' ? question.options[question.answer] : ''}`;
            }
            return (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-xl', className)}>
                  <Icon width={17} height={17} strokeWidth={2.6} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{title}</span>
                  <span className="block truncate text-xs text-muted">{detail}</span>
                </span>
                {link && (
                  <a href={link} className="shrink-0 text-xs font-semibold text-mint hover:underline">
                    Range →
                  </a>
                )}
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
            <Button variant="primary" size="lg" onClick={() => restartQuiz(lesson.id, true)} className="sm:col-span-2">
              Retry quiz
            </Button>
          )
        )}
        {passed && (
          <Button size="lg" onClick={() => restartQuiz(lesson.id, true)}>
            Retry quiz
          </Button>
        )}
        <LinkButton href={href('/train', { lesson: lesson.id })} className="h-14">
          Practice this spot
        </LinkButton>
        <LinkButton href={href('/learn', { lesson: lesson.id })} className="h-14">
          Read again
        </LinkButton>
        <LinkButton href={href('/learn')} variant="ghost" className={cx('h-14', !passed && 'sm:col-span-2')}>
          All lessons
        </LinkButton>
      </div>
    </div>
  );
}
