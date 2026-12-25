import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PageHeader } from '../components/AppShell';
import { ChoiceQuestion } from '../components/ChoiceQuestion';
import type { AnswerInfo } from '../components/FeedbackPanel';
import { GlossarySheet } from '../components/Glossary';
import { HandQuestion } from '../components/HandQuestion';
import {
  ArrowRightIcon,
  BookIcon,
  CardsIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HalfIcon,
  InfoIcon,
  ListIcon,
  LockIcon,
  PlayTriangleIcon,
  RefreshIcon,
  StarIcon,
  XIcon,
} from '../components/icons';
import { LessonVisualView, RichText } from '../components/LessonContent';
import { postflopHref } from '../components/postflop/drills';
import { PostflopQuestion } from '../components/postflop/PostflopQuestion';
import { optionText } from '../components/postflop/table';
import { usePostflopAnswer } from '../components/postflop/useAnalysis';
import { newId } from '../components/TrainerSession';
import {
  Badge,
  Button as DSButton,
  Card,
  Celebration,
  EmptyState,
  HandChip,
  IconBadge,
  LinkButton as DSLinkButton,
  ProgressRing,
  RESULT_META,
  SectionHeader,
  cardClass,
  stagger,
} from '../design';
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
import { scenarioHand, parseScenario, scenarioTitle, situationOf } from '../postflop/scenario';
import { POSTFLOP_RESULT_LABELS, type PostflopChoice, type ScenarioAnalysis } from '../postflop/types';
import { href, navigate, useRoute } from '../router';
import { advanceQuiz, answerPostflopQuiz, answerQuiz, finishQuiz, getAppData, startQuiz, useAppData } from '../state/store';

export function LearnScreen() {
  const { params } = useRoute();
  const lesson = getLesson(params.get('lesson') ?? '');
  return lesson ? <LessonView key={lesson.id} lesson={lesson} /> : <LessonList />;
}

// ───────────────────────────── Course overview ─────────────────────────────

/** Start a lesson's quiz from question 1 and open it. */
function restartQuiz(lessonId: string, replace = false) {
  startQuiz(lessonId);
  navigate('/learn', { lesson: lessonId, step: 'quiz' }, { replace });
}

/** "Practice this spot": the endless trainer for a lesson, preflop or postflop. */
const practiceHref = (lesson: Lesson) =>
  lesson.postflopPractice ? postflopHref({ ...lesson.postflopPractice, label: lesson.title }) : href('/train', { lesson: lesson.id });

/** Half points are called "Mixed" before the flop and "OK" after it. */
const halfPointLabel = (lesson: Lesson) => (lesson.postflopPractice ? POSTFLOP_RESULT_LABELS.mixed : 'Mixed');

const resumeHref = (lessonId: string) => href('/learn', { lesson: lessonId, step: 'quiz' });

function ResumeCard({ run }: { run: QuizRun }) {
  const lesson = getLesson(run.lessonId);
  if (!lesson) return null;
  return (
    <Card tone="accent" className="flex animate-slide-up flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <IconBadge icon={PlayTriangleIcon} tone="mint" />
        <div className="min-w-0">
          <div className="text-caption font-semibold text-mint">Quiz in progress</div>
          <div className="truncate text-[15px] font-semibold">
            Lesson {LESSON_IDS.indexOf(lesson.id) + 1}: {lesson.title}
          </div>
          <div className="text-caption text-muted tabular">
            Question {questionNumber(run)}/{run.items.length} · {formatScore(runScore(run))} points so far
          </div>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <DSLinkButton
          href={resumeHref(lesson.id)}
          variant="primary"
          size="md"
          className="h-11 flex-1 text-sm sm:flex-none"
          trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
        >
          Resume ({questionNumber(run)}/{run.items.length})
        </DSLinkButton>
        <DSButton size="md" className="h-11 text-sm" leadingIcon={<RefreshIcon />} onClick={() => restartQuiz(lesson.id)}>
          Restart
        </DSButton>
      </div>
    </Card>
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
        subtitle="A step-by-step course from preflop to the river. Read, then answer 5 questions."
        action={
          <DSLinkButton href={href('/glossary')} size="sm" leadingIcon={<BookIcon />} className="shrink-0">
            Glossary
          </DSLinkButton>
        }
      />

      <Card tone="accent" padding="lg" className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <ProgressRing value={percent} size={76} label="Course progress" glow={percent > 0}>
            <span className="num text-lg leading-none font-bold">{percent}%</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <div className="eyebrow text-muted">Course progress</div>
            <div className="mt-1 text-heading">
              {done === 0 ? 'Start with the basics' : done === LESSONS.length ? 'Course complete' : `Next: ${next.title}`}
            </div>
            <div className="mt-0.5 text-caption text-muted tabular">
              {done}/{LESSONS.length} lessons passed
            </div>
          </div>
        </div>
        <DSLinkButton
          href={href('/learn', { lesson: next.id })}
          variant="primary"
          size="lg"
          className="shrink-0 sm:px-7"
          trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
        >
          {done === 0 ? 'Start course' : done === LESSONS.length ? 'Review' : 'Continue'}
        </DSLinkButton>
      </Card>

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
                  'flex size-11 shrink-0 items-center justify-center rounded-[14px] text-[15px] font-bold tabular',
                  completed ? 'bg-success-soft text-success' : unlocked ? 'bg-mint-soft text-mint' : 'bg-surface-3 text-faint',
                )}
              >
                {completed ? (
                  <CheckIcon width={20} height={20} strokeWidth={2.6} />
                ) : unlocked ? (
                  i + 1
                ) : (
                  <LockIcon width={18} height={18} />
                )}
                <span className="sr-only">{completed ? ' (passed)' : unlocked ? '' : ' (locked)'}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] leading-snug font-semibold">
                  <span className="text-faint tabular">{i + 1}. </span>
                  {lesson.title}
                </span>
                <span className="mt-0.5 block text-caption leading-snug text-muted">
                  {unlocked ? lesson.summary : 'Pass the previous lesson to unlock.'}
                </span>
              </span>
              {running ? (
                <Badge tone="mint" icon={PlayTriangleIcon} size="sm">
                  Quiz {questionNumber(running)}/{running.items.length}
                </Badge>
              ) : (
                p && (
                  <Badge tone={completed ? 'success' : 'neutral'} icon={completed ? StarIcon : undefined} size="sm">
                    Best {formatScore(p.bestScore)}/{QUIZ_LENGTH}
                  </Badge>
                )
              )}
              {unlocked && (
                <ChevronRightIcon
                  width={18}
                  height={18}
                  className="hidden shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 sm:block"
                />
              )}
            </>
          );
          return (
            <li key={lesson.id} className="animate-slide-up" style={stagger(i, 30)}>
              {unlocked ? (
                <a
                  href={href('/learn', { lesson: lesson.id })}
                  className={cardClass({
                    interactive: true,
                    className: 'group flex h-full items-center gap-3.5',
                  })}
                >
                  {inner}
                </a>
              ) : (
                <div
                  aria-disabled="true"
                  className={cardClass({
                    className: 'flex h-full items-center gap-3.5 border-line/60 bg-surface/50 shadow-none',
                  })}
                >
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!settings.unlockAllLessons && (
        <p className="text-center text-caption text-faint">
          Already know the basics? Turn on “Unlock all lessons” in{' '}
          <a href={href('/settings')} className="relative hit-44 font-semibold text-muted underline underline-offset-2 hover:text-ink">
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

// Coach links (leak report, hand sheets) carry `from=coach`: they may open a lesson that is still
// locked — its Read step and its quiz. Remembered for the tab, so the lesson's own links
// (Take the quiz, Resume, Retry) and a reload keep working without the parameter.
const COACH_KEY = 'preflop-trainer:coach-lessons';
function coachLessons(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(COACH_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function rememberCoachLesson(id: string) {
  try {
    const ids = coachLessons();
    if (!ids.includes(id)) sessionStorage.setItem(COACH_KEY, JSON.stringify([...ids, id]));
  } catch {
    // storage unavailable — the URL parameter still works
  }
}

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
  const fromCoach = params.get('from') === 'coach';
  // A locked lesson opened from the coach (or one whose quiz was started that way).
  const viaCoach = !unlocked && (fromCoach || Boolean(run) || coachLessons().includes(lesson.id));

  useEffect(() => {
    if (fromCoach) rememberCoachLesson(lesson.id);
  }, [fromCoach, lesson.id]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  if (!unlocked && !viaCoach) {
    return (
      <div className="space-y-5">
        <LessonTopBar index={index} view={null} />
        <Card>
          <EmptyState
            icon={LockIcon}
            tone="neutral"
            title={`${lesson.title} is locked`}
            text={`Pass the previous lesson first (at least ${PASS_SCORE}/${QUIZ_LENGTH}).`}
            action={
              <DSLinkButton href={href('/learn')} variant="primary">
                All lessons
              </DSLinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const unfinished = run && !run.finished ? run : undefined;
  const coachNote = viaCoach && (view === 'read' || view === 'intro') && (
    <p className="mt-3 flex items-start gap-2 rounded-tile border border-info/25 bg-info-soft px-3.5 py-2.5 text-caption text-muted">
      <InfoIcon width={16} height={16} className="mt-px shrink-0 text-info" />
      <span>
        Opened from your leak report — normally unlocked after lesson <span className="tabular">{index}</span>.
      </span>
    </p>
  );
  return (
    <div>
      {view === 'read' && (
        <>
          <LessonTopBar index={index} view={view} />
          {coachNote}
          <ReadStep lesson={lesson} index={index} run={unfinished} />
        </>
      )}
      {view === 'intro' && (
        <>
          <LessonTopBar index={index} view={view} />
          {coachNote && <div className="mx-auto max-w-2xl">{coachNote}</div>}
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
    <div className={cx('flex items-center justify-between gap-3 pt-4 topnav:pt-6', view === 'quiz' ? 'short:pt-1!' : 'short:pt-3')}>
      <a
        href={href('/learn')}
        className="relative hit-44 -ml-2 inline-flex h-10 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-muted short:h-8 transition-colors duration-150 hover:text-ink"
      >
        <ChevronLeftIcon width={18} height={18} />
        Lesson <span className="tabular">{index + 1}</span>
        <span className="hidden sm:inline"> of {LESSONS.length}</span>
      </a>
      <div className="flex items-center gap-2">
        {current && (
          <ol
            className={cx('flex items-center text-caption font-semibold', onGlossary && 'max-[379px]:hidden')}
            aria-label="Lesson steps"
          >
            {STEPS.map((s, i) => (
              <li key={s.id} aria-current={s.id === current ? 'step' : undefined} className="flex items-center">
                {i > 0 && <span aria-hidden="true" className={cx('mx-0.5 h-px w-3 sm:mx-1 sm:w-5', i <= at ? 'bg-mint/50' : 'bg-line-strong')} />}
                <span
                  className={cx(
                    'inline-flex h-7 items-center gap-1 rounded-full px-2 transition-colors duration-200 sm:px-2.5',
                    s.id === current ? 'bg-mint-soft text-mint' : i < at ? 'text-muted' : 'text-faint',
                  )}
                >
                  {i < at && <CheckIcon width={13} height={13} strokeWidth={2.8} className="text-mint" />}
                  {s.label}
                </span>
              </li>
            ))}
          </ol>
        )}
        {onGlossary && (
          <DSButton size="sm" onClick={onGlossary} aria-label="Glossary" leadingIcon={<BookIcon />} className="px-3 short:h-8">
            <span className="hidden sm:inline">Glossary</span>
          </DSButton>
        )}
      </div>
    </div>
  );
}

/** Resume / restart controls for a quiz in progress. */
function ResumeButtons({ lesson, run }: { lesson: Lesson; run: QuizRun }) {
  return (
    <>
      <DSLinkButton
        href={resumeHref(lesson.id)}
        variant="primary"
        size="lg"
        className="px-8"
        trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
      >
        Resume quiz (question {questionNumber(run)}/{run.items.length})
      </DSLinkButton>
      <DSButton size="lg" leadingIcon={<RefreshIcon />} onClick={() => restartQuiz(lesson.id)}>
        Restart quiz
      </DSButton>
    </>
  );
}

function ReadStep({ lesson, index, run }: { lesson: Lesson; index: number; run: QuizRun | undefined }) {
  const visuals = lesson.visuals ?? [];
  const actions = run ? (
    <ResumeButtons lesson={lesson} run={run} />
  ) : (
    <>
      <DSLinkButton
        href={href('/learn', { lesson: lesson.id, step: 'intro' })}
        variant="primary"
        size="lg"
        className="px-8"
        trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
      >
        Take the quiz · {QUIZ_LENGTH} questions
      </DSLinkButton>
      <DSLinkButton href={practiceHref(lesson)} size="lg" leadingIcon={<CardsIcon />}>
        Practice this spot
      </DSLinkButton>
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
        <article className="min-w-0 animate-fade-in">
          <p className="eyebrow text-mint">Lesson {index + 1}</p>
          <h1 className="mt-1.5 text-title">{lesson.title}</h1>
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
      <Card padding="lg" className="animate-scale-in space-y-5">
        <div>
          <p className="eyebrow text-mint tabular">
            {QUIZ_LENGTH} questions · {counts.choice ? `${counts.hands} hands + ${counts.choice} multiple choice` : 'all hands'}
          </p>
          <h1 className="mt-1.5 text-title">{intro.title}</h1>
          <p className="mt-2 text-[15.5px] leading-relaxed text-ink/85">{intro.covers}</p>
        </div>
        <div className="rounded-tile border border-line bg-surface-2/60 p-4">
          <div className="eyebrow mb-2.5 text-muted">What to focus on</div>
          <ul className="space-y-2.5">
            {intro.focus.map((f) => (
              <li key={f} className="flex gap-2.5 text-body">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint">
                  <CheckIcon width={13} height={13} strokeWidth={3} />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-1.5 text-caption text-faint">
          <InfoIcon width={15} height={15} /> Pass with {PASS_SCORE}/{QUIZ_LENGTH} or more. {halfPointLabel(lesson)} answers count ½.
        </p>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          {run ? (
            <ResumeButtons lesson={lesson} run={run} />
          ) : (
            <DSButton
              variant="primary"
              size="lg"
              onClick={() => restartQuiz(lesson.id, true)}
              className="sm:px-10"
              trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
            >
              Start quiz
            </DSButton>
          )}
          <DSLinkButton href={href('/learn', { lesson: lesson.id })} variant="ghost" size="lg" leadingIcon={<ChevronLeftIcon />}>
            Re-read lesson
          </DSLinkButton>
        </div>
      </Card>
    </div>
  );
}

const DOT: Record<Result, { className: string; Icon: typeof CheckIcon }> = {
  correct: { className: 'bg-success text-on-success', Icon: CheckIcon },
  mixed: { className: 'bg-warning text-on-warning', Icon: HalfIcon },
  mistake: { className: 'bg-danger text-on-danger', Icon: XIcon },
};

/** Question n/5 plus one marker per question (icon, not just colour). */
function QuizProgress({ run }: { run: QuizRun }) {
  return (
    <>
      <div className="eyebrow text-[11px] text-faint">Question</div>
      <div className="num text-xl font-bold">
        {questionNumber(run)}/{run.items.length}
      </div>
      <div className="mt-1 flex justify-end gap-1" aria-hidden>
        {run.items.map((_, i) => {
          const a = run.answers[i];
          if (a) {
            const { className, Icon } = DOT[a.result];
            return (
              <span key={i} className={cx('flex size-4 animate-pop items-center justify-center rounded-full', className)}>
                <Icon width={10} height={10} strokeWidth={3.4} />
              </span>
            );
          }
          return (
            <span
              key={i}
              className={cx('size-4 rounded-full border-2', i === run.position ? 'border-mint bg-mint/20' : 'border-line-strong')}
            />
          );
        })}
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
    return {
      action: current.action,
      result: current.result,
      freqs: getFrequencies(item.spotId, item.hand),
      ratingDelta: current.ratingDelta ?? 0,
    };
  }, [item, current]);

  const nextLabel = last ? 'See result' : 'Next question';
  const remember = rememberLine(lesson, question);
  const header = <QuizProgress run={run} />;

  return (
    <>
      <LessonTopBar index={index} view="quiz" onGlossary={() => setGlossaryOpen(true)} />
      {item.kind === 'hand' ? (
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
      ) : item.kind === 'postflop' ? (
        <PostflopQuizQuestion
          key={`${run.startedAt}-${run.position}`}
          lesson={lesson}
          scenarioId={item.scenarioId}
          dealKey={`${run.startedAt}-${run.position}`}
          saved={current?.postflopChoice}
          onNext={onNext}
          nextLabel={nextLabel}
          headerRight={header}
          fourColor={settings.fourColorDeck}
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

/** A postflop scenario in a quiz. The answer is saved once the coach has graded it. */
function PostflopQuizQuestion({
  lesson,
  saved,
  ...view
}: {
  lesson: Lesson;
  saved: PostflopChoice | undefined;
  scenarioId: string;
  dealKey: string;
  onNext: () => void;
  nextLabel: string;
  headerRight: ReactNode;
  fourColor: boolean;
  remember: string;
}) {
  const commit = useCallback(
    (analysis: ScenarioAnalysis, choice: PostflopChoice) => answerPostflopQuiz(lesson.id, analysis, choice),
    [lesson.id],
  );
  const { analysis, choice, failed, retry, onAnswer } = usePostflopAnswer({ scenarioId: view.scenarioId, dealKey: view.dealKey, saved, commit });
  return (
    <PostflopQuestion {...view} label={lesson.title} choice={choice} analysis={analysis} failed={failed} onRetry={retry} onAnswer={onAnswer} />
  );
}

function ResultStep({ lesson, index, run, best }: { lesson: Lesson; index: number; run: QuizRun; best: number }) {
  const score = runScore(run);
  const passed = isPassed(score);
  const nextLesson = LESSONS[index + 1];

  return (
    <div className="mx-auto max-w-2xl space-y-5 pt-4 pb-4">
      <Card tone={passed ? 'accent' : 'default'} padding="lg" className="relative animate-reveal overflow-hidden text-center">
        {passed && <Celebration variant={score === QUIZ_LENGTH ? 'confetti' : 'glow'} />}
        <div className="relative flex flex-col items-center">
          <ProgressRing
            value={score}
            max={QUIZ_LENGTH}
            size={148}
            tone={passed ? 'mint' : 'warning'}
            glow={passed}
            label="Quiz score"
            valueText={`${formatScore(score)} of ${QUIZ_LENGTH}`}
          >
            <span className="text-display leading-none tabular">{formatScore(score)}</span>
            <span className="text-caption text-faint tabular">of {QUIZ_LENGTH}</span>
          </ProgressRing>
          <Badge
            tone={passed ? 'success' : 'warning'}
            icon={score === QUIZ_LENGTH ? StarIcon : passed ? CheckIcon : RefreshIcon}
            className="mt-4"
          >
            {score === QUIZ_LENGTH ? 'Perfect!' : passed ? 'Lesson passed' : 'Not quite yet'}
          </Badge>
        </div>
        <p className="relative mt-3 text-body text-muted">
          {passed
            ? nextLesson
              ? `${nextLesson.title} is unlocked.`
              : 'You finished the whole course!'
            : `Score ${PASS_SCORE}/${QUIZ_LENGTH} or more to pass. ${halfPointLabel(lesson)} answers count ½.`}
          {best > score && ` Best: ${formatScore(best)}/${QUIZ_LENGTH}.`}
        </p>
      </Card>

      <Card padding="sm">
        <SectionHeader title="Your answers" className="mb-1 px-2 pt-1" />
        <ul className="divide-y divide-line-subtle">
          {run.answers.map((a, i) => {
            const item = run.items[i];
            const question = lesson.questions[i];
            const meta = RESULT_META[a.result];
            let title: string;
            let detail: string;
            let link: string | undefined;
            if (item.kind === 'hand') {
              const spot = getSpot(item.spotId);
              title = `${item.hand} · ${spot?.title ?? item.spotId}`;
              detail = `You chose ${spot?.actions.find((x) => x.kind === a.action)?.label ?? a.action}`;
              link = href('/ranges', { spot: item.spotId, hand: item.hand });
            } else if (item.kind === 'postflop') {
              const scenario = parseScenario(item.scenarioId);
              const option = scenario && situationOf(scenario).options.find((o) => o.choice === a.postflopChoice);
              title = scenario ? `${scenarioHand(item.scenarioId)} · ${scenarioTitle(scenario)}` : 'Postflop hand';
              detail = `You chose ${option ? optionText(option) : a.postflopChoice}`;
            } else {
              title = question.kind === 'choice' ? question.prompt : 'Question';
              const picked = question.kind === 'choice' && a.choice !== undefined ? question.options[a.choice] : '';
              detail =
                a.result === 'correct'
                  ? `You answered ${picked}`
                  : `You answered ${picked} · correct: ${question.kind === 'choice' ? question.options[question.answer] : ''}`;
            }
            return (
              <li key={i} className="flex animate-slide-up items-center gap-3 px-2 py-2.5" style={stagger(i, 50)}>
                <IconBadge
                  icon={meta.icon}
                  tone={meta.tone}
                  size="sm"
                  label={item.kind === 'postflop' ? POSTFLOP_RESULT_LABELS[a.result] : meta.label}
                />
                {item.kind === 'hand' && <HandChip hand={item.hand} size="xs" />}
                {item.kind === 'postflop' && <HandChip hand={scenarioHand(item.scenarioId)} size="xs" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{title}</span>
                  <span className="block truncate text-caption text-muted">{detail}</span>
                </span>
                {link && (
                  <a
                    href={link}
                    className="relative hit-44 inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-mint transition-colors duration-150 hover:text-mint-strong"
                  >
                    Range <ChevronRightIcon width={14} height={14} strokeWidth={2.4} />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {passed && nextLesson ? (
          <DSLinkButton
            href={href('/learn', { lesson: nextLesson.id })}
            variant="primary"
            size="lg"
            className="sm:col-span-2"
            trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
          >
            Next lesson
          </DSLinkButton>
        ) : (
          !passed && (
            <DSButton
              variant="primary"
              size="lg"
              onClick={() => restartQuiz(lesson.id, true)}
              className="sm:col-span-2"
              leadingIcon={<RefreshIcon />}
            >
              Retry quiz
            </DSButton>
          )
        )}
        {passed && (
          <DSButton size="lg" leadingIcon={<RefreshIcon />} onClick={() => restartQuiz(lesson.id, true)}>
            Retry quiz
          </DSButton>
        )}
        <DSLinkButton href={practiceHref(lesson)} size="lg" leadingIcon={<CardsIcon />}>
          Practice this spot
        </DSLinkButton>
        <DSLinkButton href={href('/learn', { lesson: lesson.id })} size="lg" leadingIcon={<BookIcon />}>
          Read again
        </DSLinkButton>
        <DSLinkButton href={href('/learn')} variant="ghost" size="lg" className={cx(!passed && 'sm:col-span-2')} leadingIcon={<ListIcon />}>
          All lessons
        </DSLinkButton>
      </div>
    </div>
  );
}
