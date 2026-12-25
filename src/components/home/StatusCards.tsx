/**
 * Home: today's status — Daily Drill (+ day streak), Reviews due, Checkup (resume / nudge / last score).
 * Phone: the Daily card spans the row, Review + Checkup sit side by side. md+: three equal columns.
 */
import type { CSSProperties, ReactNode } from 'react';
import { DAILY_WEAK_MIN_HANDS, dailyStreak, isDailyStale } from '../../coach/daily';
import { weakestSpots } from '../../poker/stats';
import { daysBetween } from '../../coach/dates';
import { deckStats } from '../../coach/review';
import { CHECKUP_NUDGE_DAYS, DAILY_LENGTH, DAILY_MAX_REVIEW, type LocalDate } from '../../coach/types';
import { formatScore } from '../../learn/progress';
import { href } from '../../router';
import { leakState, SPREAD_TEXT } from '../report/format';
import type { AppData } from '../../state/types';
import {
  ArrowRightIcon,
  Badge,
  Card,
  CheckCircleIcon,
  CheckIcon,
  IconBadge,
  LinkButton,
  PlayTriangleIcon,
  ProgressBar,
  ProgressRing,
  ReviewIcon,
  SeverityPill,
  StreakFlame,
  TargetIcon,
  accuracyTone,
  cx,
  stagger,
  type IconComponent,
  type Tone,
} from '../../design';

/** "today", "yesterday", "6 days ago". */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  const n = daysBetween(date, today);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  return `${n} days ago`;
}

/** Status-card CTAs: one shape for all three cards; labels may wrap on narrow cards / large text. */
const CTA = 'h-auto min-h-12 whitespace-normal px-3 py-2 text-center leading-tight';

function StatusCard({
  title,
  icon,
  tone = 'mint',
  trailing,
  children,
  action,
  className,
  style,
  cardTone,
}: {
  title: string;
  icon?: IconComponent;
  tone?: Tone;
  trailing?: ReactNode;
  children: ReactNode;
  action: ReactNode;
  className?: string;
  style?: CSSProperties;
  cardTone?: 'default' | 'accent';
}) {
  return (
    <Card tone={cardTone} className={cx('flex h-full min-w-0 flex-col animate-slide-up', className)} style={style} aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {icon && <IconBadge icon={icon} tone={tone} size="sm" />}
          <h2 className="eyebrow truncate max-[359px]:tracking-normal max-[359px]:text-[11px] text-muted">{title}</h2>
        </div>
        {trailing}
      </div>
      <div className="mt-3 min-w-0 flex-1">{children}</div>
      <div className="mt-4">{action}</div>
    </Card>
  );
}

export function DailyStatusCard({ data, today, index = 0, className }: { data: AppData; today: LocalDate; index?: number; className?: string }) {
  const streak = dailyStreak(data.daily.days, today);
  const run = isDailyStale(data.daily.run, today) ? undefined : data.daily.run;
  const result = data.daily.days[today];
  const inProgress = !result && run && !run.finished && run.answers.length > 0;
  const flameState = streak.doneToday ? 'active' : streak.current > 0 ? 'pending' : 'off';

  let headline: string;
  let sub: string;
  if (result) {
    headline = `${formatScore(result.score)}/${result.total} today`;
    sub = result.summary.replace(/^[^—]*—\s*/, '') || 'Daily Drill complete';
  } else if (inProgress) {
    // The hand on screen (an answered hand that wasn't advanced yet is still the current one).
    headline = `Hand ${Math.min(run.position + 1, run.items.length)} of ${run.items.length}`;
    sub = 'Pick up where you left off.';
  } else {
    const review = Math.min(deckStats(data.review, today).due, DAILY_MAX_REVIEW);
    const rest = DAILY_LENGTH - review;
    const from = data.reports.length ? 'from your leaks' : weakestSpots(data.history, DAILY_WEAK_MIN_HANDS, 1).length ? 'from your weak spots' : 'warm-up';
    headline = streak.current > 0 ? 'Keep your streak alive' : 'Start a streak today';
    sub = review ? `${DAILY_LENGTH} hands · ${review} review · ${rest} ${from}` : `${DAILY_LENGTH} hands ${from} · about 5 min`;
  }

  return (
    <StatusCard
      title="Daily Drill"
      cardTone={result ? 'default' : 'accent'}
      className={className}
      style={stagger(index, 60)}
      trailing={
        result ? (
          <Badge tone="success" icon={CheckIcon} size="sm">
            Done
          </Badge>
        ) : undefined
      }
      action={
        result ? (
          <LinkButton href={href('/daily')} variant="secondary" size="md" fullWidth className={CTA} trailingIcon={<ArrowRightIcon />}>
            See today’s results
          </LinkButton>
        ) : (
          <LinkButton href={href('/daily')} variant="primary" size="md" fullWidth className={CTA} leadingIcon={<PlayTriangleIcon />}>
            {inProgress ? `Continue ${run.answers.length}/${run.items.length}` : 'Start Daily Drill'}
          </LinkButton>
        )
      }
    >
      <div className="flex items-center gap-4">
        <StreakFlame count={streak.current} state={flameState} size="lg" showCount={false} />
        <div className="min-w-0">
          <p className="num text-[1.6rem] leading-tight font-bold text-ink">
            {streak.current}
            <span className="ml-1.5 text-[15px] font-semibold text-muted">day streak</span>
          </p>
          <p className="truncate text-caption text-faint">Best {streak.best}</p>
        </div>
      </div>
      <p className="mt-3 text-[15px] font-semibold text-ink">{headline}</p>
      <p className="mt-0.5 text-caption text-muted">{sub}</p>
      {inProgress && (
        <ProgressBar
          className="mt-3"
          size="slim"
          value={run.answers.length}
          max={run.items.length}
          label="Daily Drill progress"
          valueText={`${run.answers.length} of ${run.items.length} hands`}
        />
      )}
    </StatusCard>
  );
}

export function ReviewStatusCard({ data, today, index = 1, className }: { data: AppData; today: LocalDate; index?: number; className?: string }) {
  const stats = deckStats(data.review, today);
  const due = stats.due;
  const next = stats.nextDue ? daysBetween(today, stats.nextDue) : undefined;
  return (
    <StatusCard
      title="Review"
      icon={ReviewIcon}
      tone="info"
      className={className}
      style={stagger(index, 60)}
      action={
        <LinkButton href={href('/review')} variant="secondary" size="md" fullWidth className={CTA} trailingIcon={<ArrowRightIcon />}>
          {due > 0 ? 'Review now' : 'Open deck'}
        </LinkButton>
      }
    >
      {due > 0 ? (
        <>
          <p className="num text-[2rem] leading-none font-bold text-ink">{due}</p>
          <p className="mt-1.5 text-[15px] font-semibold text-ink">{due === 1 ? 'card due' : 'cards due'}</p>
          <p className="mt-0.5 text-caption text-muted">Mistakes you made, back for another try.</p>
        </>
      ) : (
        <>
          <CheckCircleIcon width={30} height={30} className="text-success" aria-hidden="true" />
          <p className="mt-2 text-[15px] font-semibold text-ink">All caught up</p>
          <p className="mt-0.5 text-caption text-muted">
            {next !== undefined
              ? `Next card due ${next === 1 ? 'tomorrow' : `in ${next} days`}.`
              : stats.total
                ? 'Nothing due today.'
                : 'Hands you get wrong land here.'}
          </p>
        </>
      )}
    </StatusCard>
  );
}

export function CheckupStatusCard({ data, today, index = 2, className }: { data: AppData; today: LocalDate; index?: number; className?: string }) {
  const run = data.checkup;
  const last = data.reports[data.reports.length - 1];
  const style = stagger(index, 60);

  if (run && run.answers.length < run.items.length) {
    const done = run.answers.length;
    return (
      <StatusCard
        title="Checkup"
        icon={TargetIcon}
        tone="warning"
        className={className}
        style={style}
        action={
          <LinkButton href={href('/checkup')} variant="secondary" size="md" fullWidth className={CTA} trailingIcon={<ArrowRightIcon />}>
            Resume {done}/{run.items.length}
          </LinkButton>
        }
      >
        <p className="text-[15px] font-semibold text-ink">Checkup in progress</p>
        <p className="mt-0.5 text-caption text-muted">
          Hand {done + 1} of {run.items.length}. Finish it to get your leak report.
        </p>
        <ProgressBar className="mt-3" size="slim" tone="warning" value={done} max={run.items.length} label="Checkup progress" valueText={`${done} of ${run.items.length} hands`} />
      </StatusCard>
    );
  }

  const age = last ? daysBetween(last.date, today) : Infinity;
  if (!last || age > CHECKUP_NUDGE_DAYS) {
    return (
      <StatusCard
        title="Checkup"
        icon={TargetIcon}
        tone="warning"
        className={className}
        style={style}
        trailing={last ? <Badge tone="warning" size="sm">Due</Badge> : undefined}
        action={
          <LinkButton href={href('/checkup')} variant="secondary" size="md" fullWidth className={CTA} trailingIcon={<ArrowRightIcon />}>
            Take a checkup
          </LinkButton>
        }
      >
        <p className="text-[15px] font-semibold text-ink">{last ? 'Time for a new checkup' : 'Find your leaks'}</p>
        <p className="mt-0.5 text-caption text-muted">
          {last
            ? `Your last one was ${age} days ago. See what improved.`
            : 'A no-feedback test of 60 hands, then a coach’s report on your leaks.'}
        </p>
      </StatusCard>
    );
  }

  const top = last.leaks[0];
  const score = Math.round(last.score);
  return (
    <StatusCard
      title="Checkup"
      icon={TargetIcon}
      tone="mint"
      className={className}
      style={style}
      action={
        <LinkButton href={href('/report', { id: last.id })} variant="secondary" size="md" fullWidth className={CTA} trailingIcon={<ArrowRightIcon />}>
          View report
        </LinkButton>
      }
    >
      <div className="flex items-center gap-3">
        <ProgressRing value={score} size={48} tone={accuracyTone(score)} label="Checkup score" valueText={`${score}%`}>
          <span className="num text-[15px] font-bold text-ink">{score}</span>
        </ProgressRing>
        <p className="min-w-0 text-[15px] leading-snug font-semibold text-ink first-letter:uppercase">{relativeDay(last.date, today)}</p>
      </div>
      {/* Own line, so it wraps under the ring instead of truncating ("Full ·…") on narrow cards. */}
      <p className="mt-1.5 text-caption text-muted">
        {last.kind === 'quick' ? 'Quick' : 'Full'} · {last.checkupHands} hands
      </p>
      {top ? (
        <div className="mt-3 min-w-0">
          <SeverityPill severity={top.severity} size="sm" />
          <p className="mt-1.5 line-clamp-2 text-caption font-semibold text-ink">{top.title}</p>
        </div>
      ) : (
        <p className="mt-3 text-caption text-muted">
          {{ notEnoughData: 'Not enough data for leaks yet.', clean: 'No leaks flagged — nice.', spread: SPREAD_TEXT, leaks: '' }[leakState(last)]}
        </p>
      )}
    </StatusCard>
  );
}

/** The three status cards in their responsive grid. */
export function TodayStatus({ data, today }: { data: AppData; today: LocalDate }) {
  return (
    <section aria-label="Today" className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      <DailyStatusCard data={data} today={today} index={0} className="col-span-2 md:col-span-1" />
      <ReviewStatusCard data={data} today={today} index={1} />
      <CheckupStatusCard data={data} today={today} index={2} />
    </section>
  );
}
