import { Logo } from '../components/AppShell';
import { TodayStatus } from '../components/home/StatusCards';
import { ModePicker } from '../components/ModePicker';
import { POSTFLOP_DRILL_INFO, postflopHref } from '../components/postflop/drills';
import { cx } from '../components/theme';
import { useToday } from '../coach/useToday';
import {
  ArrowRightIcon,
  BoltIcon,
  BookIcon,
  Card,
  ChartIcon,
  ChevronRightIcon,
  GridIcon,
  LinkButton,
  ListRow,
  SectionHeader,
  StatTile,
  TargetIcon,
  TrophyIcon,
  accuracyTone,
  stagger,
} from '../design';
import { LESSONS, LESSON_IDS } from '../learn/lessons';
import { completionPercent, continueIndex, isCompleted } from '../learn/progress';
import { latestUnfinished, questionNumber } from '../learn/quiz';
import { MODE_INFO } from '../poker/modes';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, getSpot, type SpotType } from '../poker/spots';
import { currentStreak, summarize, weakestSpots } from '../poker/stats';
import { POSTFLOP_DRILLS } from '../postflop/types';
import { href } from '../router';
import { useAppData } from '../state/store';

interface QuickDrill {
  link: string;
  label: string;
  desc: string;
}

const drillsFor = (types: SpotType[]): QuickDrill[] =>
  types.map((t) => ({ link: href('/train', { type: t }), label: SPOT_TYPE_LABELS[t], desc: SPOT_TYPE_DESCRIPTIONS[t] }));

const DRILL_GROUPS: { title: string; columns: string; drills: QuickDrill[] }[] = [
  { title: 'Core spots', columns: 'lg:grid-cols-6', drills: drillsFor(CORE_SPOT_TYPES) },
  {
    title: 'Advanced spots',
    columns: 'lg:grid-cols-6',
    drills: [...drillsFor(ADVANCED_SPOT_TYPES), { link: href('/train', { type: 'mixed' }), label: 'Mixed', desc: 'Every spot, shuffled' }],
  },
  {
    title: 'Postflop',
    columns: 'lg:grid-cols-5',
    drills: [
      ...POSTFLOP_DRILLS.map((d) => ({
        link: postflopHref({ drills: [d], matchups: [] }),
        label: POSTFLOP_DRILL_INFO[d].label,
        desc: POSTFLOP_DRILL_INFO[d].description,
      })),
      { link: postflopHref({ drills: [], matchups: [] }), label: 'Mixed postflop', desc: 'Flop, turn and river, shuffled' },
    ],
  },
];

function DrillCard({ link, label, desc, index }: QuickDrill & { index: number }) {
  return (
    <a
      href={link}
      style={stagger(index, 25)}
      className="group flex min-h-[88px] max-sm:last:odd:col-span-2 animate-fade-in flex-col justify-between rounded-tile border border-line bg-surface-2 p-3.5 transition-[background-color,border-color,scale] duration-150 ease-snappy can-hover:hover:border-mint/40 can-hover:hover:bg-surface-3 active:scale-[0.98]"
    >
      <span className="flex items-center justify-between gap-2 text-[15px] font-bold text-ink">
        {label}
        <ChevronRightIcon width={16} height={16} className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" />
      </span>
      <span className="mt-1 text-caption leading-snug text-muted">{desc}</span>
    </a>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Late session?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomeScreen() {
  const data = useAppData();
  const today = useToday();
  const summary = summarize(data.history);
  const streak = currentStreak(data.history);
  const weak = weakestSpots(data.history, 10, 1)[0];
  const weakSpot = weak ? getSpot(weak.spotId) : undefined;
  const { mode } = data.settings;
  const lessonsDone = LESSON_IDS.filter((id) => isCompleted(data.lessons[id])).length;
  const nextLesson = LESSONS[continueIndex(LESSON_IDS, data.lessons)];
  const running = latestUnfinished(data.quizzes);
  const runningLesson = running ? LESSONS.find((l) => l.id === running.lessonId) : undefined;
  const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="space-y-6 pb-4 topnav:space-y-8">
      {/* Title row */}
      <header className="pt-5 topnav:pt-8">
        <div className="mb-5 flex items-center justify-between topnav:hidden">
          <Logo />
          <span className="text-caption text-faint">6-max · 100bb · Cash</span>
        </div>
        <p className="eyebrow text-mint">{dateLabel}</p>
        <h1 className="mt-1 text-title text-ink">{greeting()}</h1>
      </header>

      <TodayStatus data={data} today={today} />

      {/* Training */}
      <section aria-labelledby="home-training" className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-5">
        <Card padding="lg" className="relative overflow-hidden animate-slide-up" style={stagger(3, 60)}>
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-[radial-gradient(circle,rgb(62_230_168/0.14),transparent_65%)]" />
          <div className="relative">
            <SectionHeader id="home-training" title="Training" variant="heading" subtitle="Endless preflop hands with instant feedback, or postflop drills with a coach." />
            {/* Three in a row; at large text sizes they wrap (2 + 1 full width) instead of truncating. */}
            <div className="flex flex-wrap gap-2.5 [&>*]:min-w-0 [&>*]:flex-[1_1_6rem]">
              <StatTile label="Rating" value={Math.round(data.rating)} icon={TrophyIcon} tone="mint" />
              <StatTile
                label="Accuracy"
                value={summary.total ? Math.round(summary.accuracy) : '—'}
                unit={summary.total ? '%' : undefined}
                tone={summary.total ? accuracyTone(summary.accuracy) : undefined}
                hint={`${summary.total.toLocaleString()} hands`}
              />
              <StatTile label="Streak" value={streak} icon={BoltIcon} hint={`Best ${data.bestStreak}`} />
            </div>
            <div className="mt-5">
              <div className="eyebrow mb-2 text-muted">Training mode</div>
              <ModePicker value={mode} />
            </div>
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <LinkButton href={href('/train')} variant="primary" size="lg" className="sm:px-10" trailingIcon={<ArrowRightIcon />}>
                Start training · {MODE_INFO[mode].label}
              </LinkButton>
              <LinkButton href={href('/postflop')} size="lg">
                Postflop drills
              </LinkButton>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 lg:grid-cols-1">
          {running && runningLesson ? (
            <Card padding="sm" className="animate-slide-up" style={stagger(4, 60)}>
              <ListRow
                icon={BookIcon}
                title={`Resume quiz · question ${questionNumber(running)}/${running.items.length}`}
                subtitle={`Lesson ${LESSONS.indexOf(runningLesson) + 1}: ${runningLesson.title}`}
                href={href('/learn', { lesson: runningLesson.id, step: 'quiz' })}
              />
            </Card>
          ) : (
            lessonsDone < LESSONS.length && (
              <Card padding="sm" className="animate-slide-up" style={stagger(4, 60)}>
                <ListRow
                  icon={BookIcon}
                  title={lessonsDone === 0 ? 'Start the course' : `Continue learning · ${completionPercent(LESSON_IDS, data.lessons)}%`}
                  subtitle={`Lesson ${LESSONS.indexOf(nextLesson) + 1}: ${nextLesson.title}`}
                  href={href('/learn', { lesson: nextLesson.id })}
                />
              </Card>
            )
          )}
          {weak && weakSpot && (
            <Card padding="sm" className="animate-slide-up" style={stagger(5, 60)}>
              <ListRow
                icon={TargetIcon}
                iconTone="warning"
                title="Fix your weakest spot"
                subtitle={`${weakSpot.title} · ${Math.round(weak.accuracy)}%`}
                href={href('/train', { spot: weak.spotId })}
              />
            </Card>
          )}
          <Card padding="sm" className="animate-slide-up md:col-span-2 lg:col-span-1" style={stagger(6, 60)}>
            <ListRow icon={GridIcon} iconTone="neutral" title="Range viewer" subtitle="Every spot’s chart, hand by hand" href={href('/ranges')} />
            <ListRow icon={ChartIcon} iconTone="neutral" title="Progress" subtitle="Rating, checkups, badges" href={href('/progress')} />
          </Card>
        </div>
      </section>

      {/* Quick drills */}
      <section aria-label="Quick drills" className="space-y-5">
        {DRILL_GROUPS.map((group, g) => (
          <div key={group.title}>
            <SectionHeader title={`Quick drills · ${group.title}`} />
            <div className={cx('grid grid-cols-2 gap-2.5 sm:grid-cols-3', group.columns)}>
              {group.drills.map((d, i) => (
                <DrillCard key={d.link} {...d} index={g * 6 + i} />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
