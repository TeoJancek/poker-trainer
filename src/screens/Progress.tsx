/**
 * Progress (#/progress): headline stats, the rating curve, this week vs last week, the training
 * calendar, checkup history and badges. Detailed tables live on #/stats.
 */
import { useMemo } from 'react';
import { ActivityCalendar } from '../components/daily/ActivityCalendar';
import { postflopAccuracy } from '../components/postflop/drills';
import { BadgeGrid } from '../components/progress/BadgeGrid';
import { RatingCard, WeekSummary, WeeklyCard } from '../components/progress/Charts';
import { CheckupHistory } from '../components/progress/CheckupHistory';
import { dailyStreak } from '../coach/daily';
import { addDays } from '../coach/dates';
import { ratingSeries, weeklyTotals } from '../coach/progress';
import { useToday } from '../coach/useToday';
import { CardsIcon, Card, FlameIcon, ListIcon, ListRow, PageHeader, StatTile, TargetIcon, TrophyIcon, accuracyTone, stagger } from '../design';
import { summarize } from '../poker/stats';
import { hubHref } from '../train/train';
import { href } from '../router';
import { useAppData } from '../state/store';

export function ProgressScreen() {
  const data = useAppData();
  const today = useToday();
  const { history } = data;
  const all = useMemo(() => summarize(history), [history]);
  const week = useMemo(() => weeklyTotals(history, today), [history, today]);
  const streak = dailyStreak(data.daily.days, today);
  const weekAgo = useMemo(() => {
    const cutoff = addDays(today, -7);
    return [...ratingSeries(history, data.rating)].reverse().find((p) => p.date <= cutoff)?.rating;
  }, [history, data.rating, today]);
  const ratingDelta = weekAgo !== undefined ? Math.round(data.rating - weekAgo) : null;
  const accDelta = week.thisWeek.total && week.lastWeek.total ? Math.round(week.thisWeek.accuracy) - Math.round(week.lastWeek.accuracy) : null;
  const badgeInput = { totalHands: history.length + data.postflop.records.length, reports: data.reports, lessons: data.lessons, dailyDays: data.daily.days, today };

  return (
    <div className="space-y-6 pb-4 topnav:space-y-8">
      <PageHeader eyebrow="Coach" title="Progress" subtitle="Your rating, checkups and habits over time." />

      <section aria-label="Overview" className="-mt-2 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
        {[
          <StatTile key="r" label="Rating" value={Math.round(data.rating)} icon={TrophyIcon} tone="mint" delta={ratingDelta} deltaLabel="this week" hint={ratingDelta !== null ? 'vs 7 days ago' : history.length ? 'Elo-style' : 'Starting rating'} />,
          <StatTile key="h" label="Hands" value={all.total.toLocaleString()} icon={CardsIcon} hint={`${week.thisWeek.total.toLocaleString()} this week`} />,
          <StatTile
            key="a"
            label="Accuracy"
            value={all.total ? Math.round(all.accuracy) : '—'}
            unit={all.total ? '%' : undefined}
            icon={TargetIcon}
            tone={all.total ? accuracyTone(all.accuracy) : undefined}
            delta={accDelta}
            deltaSuffix=" pts"
            deltaLabel="this week vs last week"
            hint="Mixed counts ½"
          />,
          <StatTile key="s" label="Day streak" value={streak.current} unit={streak.current === 1 ? 'day' : 'days'} icon={FlameIcon} tone={streak.current ? 'warning' : undefined} hint={`Best ${streak.best}`} />,
        ].map((tile, i) => (
          <div key={i} className="animate-slide-up" style={stagger(i, 40)}>
            {tile}
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        <div className="space-y-4 lg:col-span-2 lg:space-y-5">
          <RatingCard history={history} rating={data.rating} today={today} className="animate-slide-up" />
          <WeeklyCard history={history} today={today} className="animate-slide-up" />
        </div>
        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 lg:grid-cols-1 lg:gap-5">
          <WeekSummary history={history} today={today} className="animate-slide-up" />
          <Card className="animate-slide-up">
            <ActivityCalendar history={[...history, ...data.postflop.records]} days={data.daily.days} today={today} />
          </Card>
        </div>
      </div>

      <CheckupHistory reports={data.reports} today={today} inProgress={Boolean(data.checkup)} />

      <BadgeGrid earned={data.badges} input={badgeInput} />

      <Card padding="sm">
        <ListRow
          icon={TargetIcon}
          title="Postflop"
          subtitle={
            data.postflop.records.length
              ? `${postflopAccuracy(data.postflop.records)}% over ${data.postflop.records.length.toLocaleString()} hands · see your leaks`
              : 'Flop, turn and river drills, scored separately'
          }
          href={data.postflop.records.length ? href('/report') : hubHref('postflop')}
        />
        <ListRow
          icon={ListIcon}
          iconTone="neutral"
          title="Detailed stats"
          subtitle="By spot type and position, weakest spots, lesson quizzes"
          href={href('/stats')}
        />
      </Card>
    </div>
  );
}
