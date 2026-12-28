import { Logo } from '../components/AppShell';
import { TodayStatus } from '../components/home/StatusCards';
import { openPlaySessions } from '../components/play/sessions';
import { SECTION_INFO } from '../components/train/sections';
import { POSTFLOP_DRILL_INFO } from '../components/postflop/drills';
import { cx } from '../components/theme';
import { useToday } from '../coach/useToday';
import {
  BoltIcon,
  BookIcon,
  Card,
  ChartIcon,
  ChevronRightIcon,
  GridIcon,
  IconBadge,
  ListRow,
  SectionHeader,
  StatTile,
  TargetIcon,
  TrophyIcon,
  accuracyTone,
  stagger,
} from '../design';
import { getLesson } from '../learn/lessons';
import { completionPercent, isCompleted } from '../learn/progress';
import { latestUnfinished, questionNumber } from '../learn/quiz';
import { COURSE, learnerOf, lessonPlace, recommendedLesson } from '../learn/tracks';
import { getSpot } from '../poker/spots';
import { currentStreak, summarize, weakestSpots } from '../poker/stats';
import { POSTFLOP_DRILL_LABELS } from '../postflop/drill';
import { POSTFLOP_DRILLS } from '../postflop/types';
import { href } from '../router';
import { useAppData } from '../state/store';
import type { Depth } from '../poker/sizes';
import { QUICK_DRILLS, hubHref, openPostflopSessions, openPreflopSessions, quickDrillText, quickDrillsAt, type TrainSection } from '../train/train';

const drillGroups = (stack: Depth): { section: TrainSection; columns: string; drills: { link: string; label: string; desc: string }[] }[] => [
  {
    section: 'preflop',
    columns: 'lg:grid-cols-4',
    drills: quickDrillsAt(stack).map((id) => ({ link: hubHref('preflop', id), label: QUICK_DRILLS[id].label, desc: quickDrillText(id, stack) })),
  },
  {
    section: 'postflop',
    columns: 'lg:grid-cols-5',
    drills: [
      ...POSTFLOP_DRILLS.map((d) => ({ link: hubHref('postflop', d), label: POSTFLOP_DRILL_LABELS[d], desc: POSTFLOP_DRILL_INFO[d].description })),
      { link: hubHref('postflop', 'mixed'), label: 'Mixed', desc: 'Flop, turn and river, shuffled.' },
    ],
  },
];

/** Opens a Train section, and says what is still running there. */
function SectionLink({ section, session, idle = 'Pick a drill' }: { section: TrainSection; session: { label: string; hands: number } | null; idle?: string }) {
  const { icon, title } = SECTION_INFO[section];
  return (
    <a
      href={hubHref(section)}
      className="group flex items-center gap-3.5 rounded-tile border border-line bg-surface-2 p-3.5 transition-[background-color,border-color,scale] duration-150 ease-snappy can-hover:hover:border-mint/40 can-hover:hover:bg-surface-3 active:scale-[0.98]"
    >
      <IconBadge icon={icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-heading text-ink">{title}</span>
        <span className={cx('mt-0.5 block text-caption leading-snug', session ? 'text-mint' : 'text-muted')}>
          {session ? `In progress: ${session.label}${session.hands ? ` · ${session.hands} ${session.hands === 1 ? 'hand' : 'hands'}` : ''}` : idle}
        </span>
      </span>
      <ChevronRightIcon width={18} height={18} className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" />
    </a>
  );
}

function DrillCard({ link, label, desc, index }: { link: string; label: string; desc: string; index: number }) {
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
  const lessonsDone = COURSE.filter((id) => isCompleted(data.lessons[id])).length;
  const nextLesson = recommendedLesson(learnerOf(data));
  const running = latestUnfinished(data.quizzes);
  const runningLesson = running ? getLesson(running.lessonId) : undefined;
  const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="space-y-6 pb-4 topnav:space-y-8">
      {/* Title row */}
      <header className="pt-5 topnav:pt-8">
        <div className="mb-5 flex items-center justify-between topnav:hidden">
          <Logo />
          <span className="text-caption text-faint">6-max · 10–100bb</span>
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
            <SectionHeader id="home-training" title="Training" variant="heading" subtitle="Drills for one decision at a time, or whole hands against bots. A coach grades both." />
            {/* Three in a row; at large text sizes they wrap (2 + 1 full width) instead of truncating. */}
            <div className="flex flex-wrap gap-2.5 [&>*]:min-w-0 [&>*]:flex-[1_1_6rem]">
              <StatTile label="Rating" value={Math.round(data.rating)} icon={TrophyIcon} tone="mint" />
              <StatTile
                label="Accuracy"
                value={summary.total ? Math.round(summary.accuracy) : '—'}
                unit={summary.total ? '%' : undefined}
                tone={summary.total ? accuracyTone(summary.accuracy) : undefined}
                hint={`${summary.total.toLocaleString()} ${summary.total === 1 ? 'hand' : 'hands'}`}
              />
              <StatTile label="Streak" value={streak} icon={BoltIcon} hint={`Best ${data.bestStreak}`} />
            </div>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2 [&>:last-child]:sm:col-span-2">
              <SectionLink section="preflop" session={openPreflopSessions(data)[0] ?? null} />
              <SectionLink section="postflop" session={openPostflopSessions(data)[0] ?? null} />
              <SectionLink section="play" session={openPlaySessions(data)[0] ?? null} idle="Cash game or Sit & Go against bots" />
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 lg:grid-cols-1">
          {running && runningLesson ? (
            <Card padding="sm" className="animate-slide-up" style={stagger(4, 60)}>
              <ListRow
                icon={BookIcon}
                title={`Resume quiz · question ${questionNumber(running)}/${running.items.length}`}
                subtitle={`${lessonPlace(runningLesson.id)}: ${runningLesson.title}`}
                href={href('/learn', { lesson: runningLesson.id, step: 'quiz' })}
              />
            </Card>
          ) : (
            nextLesson && (
              <Card padding="sm" className="animate-slide-up" style={stagger(4, 60)}>
                <ListRow
                  icon={BookIcon}
                  title={lessonsDone === 0 ? 'Start the course' : `Continue learning · ${completionPercent(COURSE, data.lessons)}%`}
                  subtitle={`${lessonPlace(nextLesson.id)}: ${nextLesson.title}`}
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
        {drillGroups(data.settings.train.stack).map((group, g) => (
          <div key={group.section}>
            <SectionHeader title={`${SECTION_INFO[group.section].title} drills`} />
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
