/** The Learn overview: the recommended next lesson, quizzes in progress, and one card per track with its lessons. */
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  Badge,
  BoardIcon,
  BookIcon,
  Button,
  CardsIcon,
  Card,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChipsIcon,
  GridIcon,
  IconBadge,
  LinkButton,
  LockIcon,
  PageHeader,
  PlayTriangleIcon,
  ProgressRing,
  RefreshIcon,
  StarIcon,
  TrophyIcon,
  cx,
  stagger,
  type IconComponent,
} from '../../design';
import { getLesson, type Lesson } from '../../learn/lessons';
import { QUIZ_LENGTH, completionPercent, formatScore, isCompleted } from '../../learn/progress';
import { questionNumber, runScore, type QuizRun } from '../../learn/quiz';
import {
  COURSE,
  TRACKS,
  isLessonOpen,
  isTrackOpen,
  learnerOf,
  lessonPlace,
  recommendedLesson,
  trackOf,
  trackProgress,
  unlockHint,
  type Track,
  type TrackId,
} from '../../learn/tracks';
import { href, navigate, useRoute } from '../../router';
import { startQuiz, useAppData } from '../../state/store';
import type { AppData } from '../../state/types';

const TRACK_ICONS: Record<TrackId, IconComponent> = { fundamentals: GridIcon, preflop: CardsIcon, postflop: BoardIcon, 'short-stacks': ChipsIcon };

/** Start a lesson's quiz from question 1 and open it. */
export function restartQuiz(lessonId: string, replace = false) {
  startQuiz(lessonId);
  navigate('/learn', { lesson: lessonId, step: 'quiz' }, { replace });
}

export const resumeHref = (lessonId: string) => href('/learn', { lesson: lessonId, step: 'quiz' });

const isRunning = (run: QuizRun | undefined): run is QuizRun => run !== undefined && !run.finished;

export function ResumeCard({ run }: { run: QuizRun }) {
  const lesson = getLesson(run.lessonId);
  if (!lesson) return null;
  return (
    <Card tone="accent" className="flex animate-slide-up flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <IconBadge icon={PlayTriangleIcon} tone="mint" />
        <div className="min-w-0">
          <div className="text-caption font-semibold text-mint">Quiz in progress</div>
          <div className="text-[15px] leading-snug font-semibold">{lesson.title}</div>
          <div className="text-caption text-muted tabular">
            Question {questionNumber(run)}/{run.items.length} · {formatScore(runScore(run))} points so far
          </div>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <LinkButton href={resumeHref(lesson.id)} variant="primary" size="md" className="h-11 flex-1 text-sm sm:flex-none" trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
          Resume ({questionNumber(run)}/{run.items.length})
        </LinkButton>
        <Button size="md" className="h-11 text-sm" leadingIcon={<RefreshIcon />} onClick={() => restartQuiz(lesson.id)}>
          Restart
        </Button>
      </div>
    </Card>
  );
}

function RecommendedCard({ lesson, percent, done }: { lesson: Lesson | undefined; percent: number; done: number }) {
  return (
    <Card tone="accent" padding="lg" aria-label="Recommended next lesson" className="flex animate-slide-up flex-col gap-5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <ProgressRing value={percent} size={76} label="Course progress" valueText={`${done} of ${COURSE.length} lessons passed`} glow={percent > 0} className="shrink-0">
          {lesson ? <span className="num text-lg leading-none font-bold">{percent}%</span> : <TrophyIcon width={28} height={28} className="text-mint" />}
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="eyebrow text-mint">{lesson ? 'Recommended next lesson' : 'Course complete'}</div>
          <h2 className="mt-1 text-heading text-ink">{lesson ? lesson.title : 'You passed every lesson'}</h2>
          <p className="mt-0.5 text-caption text-muted">{lesson ? `${lessonPlace(lesson.id)} · ${lesson.summary}` : 'Open any track to read a lesson again, or keep your edge in Train.'}</p>
        </div>
      </div>
      <LinkButton
        href={lesson ? href('/learn', { lesson: lesson.id }) : href('/train')}
        variant="primary"
        size="lg"
        className="shrink-0 sm:px-7"
        trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
      >
        {lesson ? 'Open lesson' : 'Go to Train'}
      </LinkButton>
    </Card>
  );
}

function LessonRow({ lesson, number, data }: { lesson: Lesson; number: number; data: AppData }) {
  const learner = learnerOf(data);
  const progress = data.lessons[lesson.id];
  const run = data.quizzes[lesson.id];
  const completed = isCompleted(progress);
  const open = isLessonOpen(lesson.id, learner);
  const inner = (
    <>
      <span
        className={cx(
          'flex size-10 shrink-0 items-center justify-center rounded-[13px] text-[15px] font-bold tabular',
          completed ? 'bg-success-soft text-success' : open ? 'bg-mint-soft text-mint' : 'bg-surface-3 text-faint',
        )}
      >
        {completed ? <CheckIcon width={19} height={19} strokeWidth={2.6} /> : open ? number : <LockIcon width={17} height={17} />}
        <span className="sr-only">{completed ? ' (passed)' : open ? '' : ' (locked)'}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block text-[15px] leading-snug font-semibold', open ? 'text-ink' : 'text-muted')}>{lesson.title}</span>
        <span className="mt-0.5 block text-caption leading-snug text-muted">{open ? lesson.summary : unlockHint(lesson.id, learner)}</span>
      </span>
      {isRunning(run) ? (
        <Badge tone="mint" icon={PlayTriangleIcon} size="sm">
          Quiz {questionNumber(run)}/{run.items.length}
        </Badge>
      ) : (
        progress && (
          <Badge tone={completed ? 'success' : 'neutral'} icon={completed ? StarIcon : undefined} size="sm">
            Best {formatScore(progress.bestScore)}/{QUIZ_LENGTH}
          </Badge>
        )
      )}
      {open && <ChevronRightIcon width={18} height={18} className="hidden shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 sm:block" />}
    </>
  );
  const row = 'flex h-full min-h-16 items-center gap-3 rounded-tile border px-3 py-2.5';
  return open ? (
    <a
      href={href('/learn', { lesson: lesson.id })}
      className={cx(row, 'group border-line bg-surface-2 transition-[background-color,border-color,scale] duration-150 ease-snappy active:scale-[0.99] can-hover:hover:border-line-strong can-hover:hover:bg-surface-3')}
    >
      {inner}
    </a>
  ) : (
    <div aria-disabled="true" className={cx(row, 'border-line/60 bg-surface-2/40')}>
      {inner}
    </div>
  );
}

function TrackCard({ track, data, expanded, onToggle, index }: { track: Track; data: AppData; expanded: boolean; onToggle: () => void; index: number }) {
  const learner = learnerOf(data);
  const { done, total, percent, next } = trackProgress(track, learner);
  const open = isTrackOpen(track, learner) || next !== undefined;
  const finished = done === total;
  const listId = `track-${track.id}-lessons`;
  return (
    <Card padding="lg" aria-labelledby={`track-${track.id}`} className="animate-slide-up" style={stagger(index + 1, 50)}>
      <div className="flex items-start gap-3.5">
        <IconBadge icon={open ? TRACK_ICONS[track.id] : LockIcon} tone={open ? 'mint' : 'neutral'} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id={`track-${track.id}`} className="text-[1.2rem] leading-tight font-bold tracking-[-0.01em] text-ink">
            {track.name}
          </h2>
          <p className="mt-1 text-caption leading-snug text-muted">{track.description}</p>
        </div>
        <ProgressRing value={percent} size={54} label={`${track.name} progress`} valueText={`${done} of ${total} lessons passed`} className="shrink-0">
          <span className="num text-[13px] leading-none font-bold">{percent}%</span>
        </ProgressRing>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <Button variant="ghost" size="md" onClick={onToggle} aria-expanded={expanded} aria-controls={listId} className="mr-auto -ml-3 h-11 px-3 text-sm tabular" trailingIcon={<ChevronDownIcon className={cx('transition-transform duration-200', expanded && 'rotate-180')} />}>
          {done}/{total} lessons
        </Button>
        {!open && <span className="text-caption text-faint">{unlockHint(track.lessons[0], learner)}</span>}
        {finished ? (
          <Badge tone="success" icon={CheckIcon}>
            Completed
          </Badge>
        ) : (
          next && (
            <LinkButton
              href={isRunning(data.quizzes[next.id]) ? resumeHref(next.id) : href('/learn', { lesson: next.id })}
              variant="primary"
              size="md"
              className="h-11 text-sm"
              aria-label={`${done ? 'Continue' : 'Start'} ${track.name}: ${next.title}`}
              trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
            >
              {done ? 'Continue' : 'Start'}
            </LinkButton>
          )
        )}
      </div>

      {expanded && (
        <ol id={listId} className="mt-4 grid animate-fade-in gap-2.5 md:grid-cols-2">
          {track.lessons.map((id, i) => (
            <li key={id}>
              <LessonRow lesson={getLesson(id)!} number={i + 1} data={data} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function LearnHome() {
  const data = useAppData();
  const { params } = useRoute();
  const learner = learnerOf(data);
  const recommended = recommendedLesson(learner);
  // Coming back from a lesson shows its track.
  const asked = TRACKS.find((t) => t.id === params.get('track'))?.id;
  const [expanded, setExpanded] = useState<ReadonlySet<TrackId>>(() => new Set([asked ?? (recommended ? trackOf(recommended.id).id : 'fundamentals')]));
  const refs = useRef<Partial<Record<TrackId, HTMLDivElement | null>>>({});
  useEffect(() => {
    if (asked && asked !== TRACKS[0].id) refs.current[asked]?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [asked]);

  const toggle = (id: TrackId) =>
    setExpanded((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const running = Object.values(data.quizzes)
    .filter(isRunning)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title="Learn"
        subtitle="Short lessons in tracks. Read, then answer 5 questions."
        action={
          <LinkButton href={href('/glossary')} size="sm" leadingIcon={<BookIcon />} className="shrink-0">
            Glossary
          </LinkButton>
        }
      />

      <RecommendedCard lesson={recommended} percent={completionPercent(COURSE, data.lessons)} done={COURSE.filter((id) => isCompleted(data.lessons[id])).length} />

      {running.map((run) => (
        <ResumeCard key={run.lessonId} run={run} />
      ))}

      {TRACKS.map((track, i) => (
        <div
          key={track.id}
          ref={(el) => {
            refs.current[track.id] = el;
          }}
          className="scroll-mt-4 topnav:scroll-mt-20"
        >
          <TrackCard track={track} data={data} expanded={expanded.has(track.id)} onToggle={() => toggle(track.id)} index={i} />
        </div>
      ))}

      {!data.settings.unlockAllLessons && (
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
