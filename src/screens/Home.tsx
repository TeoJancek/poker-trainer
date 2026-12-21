import { Logo } from '../components/AppShell';
import { ArrowRightIcon, BookIcon, ChartIcon, FlameIcon, GridIcon, TargetIcon } from '../components/icons';
import { ModePicker } from '../components/ModePicker';
import { LinkButton, Panel, SectionTitle, StatTile } from '../components/ui';
import { LESSONS, LESSON_IDS } from '../learn/lessons';
import { completionPercent, continueIndex, isCompleted } from '../learn/progress';
import { latestUnfinished, questionNumber } from '../learn/quiz';
import { MODE_INFO } from '../poker/modes';
import { summarize, currentStreak, weakestSpots } from '../poker/stats';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, getSpot, type SpotType } from '../poker/spots';
import { href } from '../router';
import { useAppData } from '../state/store';

const drillsFor = (types: SpotType[]) =>
  types.map((t) => ({ type: t as string, label: SPOT_TYPE_LABELS[t], desc: SPOT_TYPE_DESCRIPTIONS[t] }));

const DRILL_GROUPS = [
  { title: 'Core spots', drills: drillsFor(CORE_SPOT_TYPES) },
  { title: 'Advanced spots', drills: [...drillsFor(ADVANCED_SPOT_TYPES), { type: 'mixed', label: 'Mixed', desc: 'Every spot, shuffled' }] },
];

function DrillCard({ type, label, desc }: { type: string; label: string; desc: string }) {
  return (
    <a
      href={href('/train', { type })}
      className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-line bg-surface-2 p-3.5 transition hover:border-mint/40 hover:bg-surface-3 active:scale-[0.98]"
    >
      <span className="text-[16px] font-bold">{label}</span>
      <span className="mt-1 text-xs leading-snug text-muted">{desc}</span>
    </a>
  );
}

export function HomeScreen() {
  const data = useAppData();
  const summary = summarize(data.history);
  const streak = currentStreak(data.history);
  const weak = weakestSpots(data.history, 10, 1)[0];
  const weakSpot = weak ? getSpot(weak.spotId) : undefined;
  const { mode } = data.settings;
  const lessonsDone = LESSON_IDS.filter((id) => isCompleted(data.lessons[id])).length;
  const nextLesson = LESSONS[continueIndex(LESSON_IDS, data.lessons)];
  const running = latestUnfinished(data.quizzes);
  const runningLesson = running ? LESSONS.find((l) => l.id === running.lessonId) : undefined;

  return (
    <div className="space-y-5 pb-4">
      <div className="flex items-center justify-between pt-5 topnav:hidden">
        <Logo />
        <span className="text-xs font-medium text-faint">6-max · 100bb · Cash</span>
      </div>

      <section className="relative overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(120%_120%_at_100%_0%,rgba(62,230,168,0.16),transparent_55%),var(--color-surface)] p-5 sm:p-7 topnav:mt-6">
        <div className="pointer-events-none absolute -right-6 -bottom-10 select-none text-[180px] leading-none text-white/[0.03] sm:text-[240px]">♠</div>
        <p className="text-sm font-semibold text-mint">Preflop Trainer</p>
        <h1 className="mt-1 max-w-md text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
          Sharpen your preflop game, one hand at a time.
        </h1>
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:max-w-lg sm:gap-3">
          <StatTile label="Rating" value={Math.round(data.rating)} accent />
          <StatTile
            label="Streak"
            value={
              <span className="inline-flex items-center gap-1">
                {streak}
                {streak >= 5 && <FlameIcon width={20} height={20} className="text-warn" />}
              </span>
            }
            hint={`Best ${data.bestStreak}`}
          />
          <StatTile label="Accuracy" value={summary.total ? `${Math.round(summary.accuracy)}%` : '—'} hint={`${summary.total} hands`} />
        </div>
        <div className="mt-6">
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Training mode</div>
          <ModePicker value={mode} />
        </div>
        <LinkButton href={href('/train')} variant="primary" className="mt-4 h-14 w-full text-[17px] sm:w-auto sm:px-10">
          Start training · {MODE_INFO[mode].label} <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
        </LinkButton>
      </section>

      {running && runningLesson ? (
        <a
          href={href('/learn', { lesson: runningLesson.id, step: 'quiz' })}
          className="flex items-center gap-4 rounded-3xl border border-mint/25 bg-mint/[0.06] p-4 transition hover:bg-mint/10"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mint/15 text-mint">
            <BookIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-mint">
              Resume quiz (question {questionNumber(running)}/{running.items.length})
            </span>
            <span className="block truncate text-[15px] font-semibold">
              Lesson {LESSONS.indexOf(runningLesson) + 1}: {runningLesson.title}
            </span>
          </span>
          <ArrowRightIcon className="shrink-0 text-muted" />
        </a>
      ) : (
        lessonsDone < LESSONS.length && (
          <a
            href={href('/learn', { lesson: nextLesson.id })}
            className="flex items-center gap-4 rounded-3xl border border-mint/25 bg-mint/[0.06] p-4 transition hover:bg-mint/10"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mint/15 text-mint">
              <BookIcon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-mint">
                {lessonsDone === 0 ? 'New to preflop? Start the course' : `Continue learning · ${completionPercent(LESSON_IDS, data.lessons)}%`}
              </span>
              <span className="block truncate text-[15px] font-semibold">
                Lesson {LESSONS.indexOf(nextLesson) + 1}: {nextLesson.title}
              </span>
            </span>
            <ArrowRightIcon className="shrink-0 text-muted" />
          </a>
        )
      )}

      {weak && weakSpot && (
        <a
          href={href('/train', { spot: weak.spotId })}
          className="flex items-center gap-4 rounded-3xl border border-warn/25 bg-warn/[0.06] p-4 transition hover:bg-warn/10"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warn/15 text-warn">
            <TargetIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-warn">Fix your weakest spot</span>
            <span className="block truncate text-[15px] font-semibold">
              {weakSpot.title} · {Math.round(weak.accuracy)}%
            </span>
          </span>
          <ArrowRightIcon className="shrink-0 text-muted" />
        </a>
      )}

      <Panel className="space-y-5">
        {DRILL_GROUPS.map((group) => (
          <div key={group.title}>
            <SectionTitle>Quick drills · {group.title}</SectionTitle>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {group.drills.map((d) => (
                <DrillCard key={d.type} {...d} />
              ))}
            </div>
          </div>
        ))}
      </Panel>

      <div className="grid grid-cols-2 gap-2.5">
        <LinkButton href={href('/ranges')} className="h-14">
          <GridIcon width={19} height={19} /> Range viewer
        </LinkButton>
        <LinkButton href={href('/stats')} className="h-14">
          <ChartIcon width={19} height={19} /> Stats
        </LinkButton>
      </div>
    </div>
  );
}
