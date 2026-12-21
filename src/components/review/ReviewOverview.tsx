/** Mistake Review overview: cards due today, the deck, a 7-day forecast and how the schedule works. */
import { dueForecast, deckStats } from '../../coach/review';
import { addDays, weekdayIndex } from '../../coach/dates';
import { REVIEW_INTERVALS, type LocalDate, type ReviewDeck } from '../../coach/types';
import {
  ArrowRightIcon,
  Button,
  Card,
  CheckCircleIcon,
  EmptyState,
  RepeatIcon,
  SectionHeader,
  StatTile,
  TrophyIcon,
  CalendarIcon,
  ReviewIcon,
  LinkButton,
  cx,
  stagger,
} from '../../design';
import { href } from '../../router';
import { startReview } from '../../state/store';
import { formatDay, plural, untilText } from '../report/format';

const WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Forecast({ deck, today }: { deck: ReviewDeck; today: LocalDate }) {
  const days = dueForecast(deck, today, 7);
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div>
      <ol className="grid h-36 grid-cols-7 items-end gap-2" aria-label="Cards due over the next 7 days">
        {days.map((d, i) => (
          <li key={d.date} className="flex h-full flex-col items-center justify-end gap-1.5">
            <span className={cx('num text-caption font-semibold', d.count ? 'text-ink' : 'text-faint')}>{d.count}</span>
            <span
              aria-hidden="true"
              className={cx('w-full max-w-9 animate-fade rounded-t-[6px] rounded-b-[3px]', i === 0 ? 'bg-mint' : d.count ? 'bg-mint/35' : 'bg-surface-3')}
              style={{ height: `${d.count ? Math.max(8, (d.count / max) * 100) : 4}%`, ...stagger(i, 30) }}
            />
            <span className={cx('text-[0.6875rem] font-semibold', i === 0 ? 'text-mint' : 'text-faint')}>{i === 0 ? 'Today' : WEEKDAY[weekdayIndex(d.date)]}</span>
            <span className="sr-only">
              {i === 0 ? 'Today' : formatDay(d.date)}: {plural(d.count, 'card')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Schedule({ deck }: { deck: ReviewDeck }) {
  const atStep = REVIEW_INTERVALS.map((_, i) => Object.values(deck.cards).filter((c) => c.step === i).length);
  return (
    <div>
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-3 xl:grid-cols-6">
        {REVIEW_INTERVALS.map((days, i) => (
          <li key={days} className="rounded-tile border border-line bg-surface-2 px-2 py-2.5 text-center">
            <div className="num text-[1.0625rem] font-bold text-ink">{days}d</div>
            <div className="num mt-0.5 text-[0.6875rem] text-faint">{plural(atStep[i], 'card')}</div>
          </li>
        ))}
        <li className="flex flex-col items-center justify-center rounded-tile border border-success/30 bg-success-soft px-2 py-2.5 text-center text-success">
          <TrophyIcon width={18} height={18} />
          <div className="mt-0.5 text-[0.6875rem] font-semibold">Retired</div>
        </li>
      </ol>
      <ul className="mt-4 space-y-2 text-caption text-muted">
        <li className="flex gap-2">
          <CheckCircleIcon width={16} height={16} className="mt-px shrink-0 text-success" />
          <span>
            <b className="font-semibold text-ink">Right</b> (or mixed) → the next step: 1, 3, 7, 14, then 30 days. Pass the 30-day check and the card retires.
          </span>
        </li>
        <li className="flex gap-2">
          <RepeatIcon width={16} height={16} className="mt-px shrink-0 text-danger" />
          <span>
            <b className="font-semibold text-ink">Wrong</b> → back to 1 day.
          </span>
        </li>
        <li className="flex gap-2">
          <ReviewIcon width={16} height={16} className="mt-px shrink-0 text-faint" />
          <span>Every hand you get wrong in training, quizzes, the daily drill or a checkup is added — the same spot + hand only once.</span>
        </li>
      </ul>
    </div>
  );
}

export function ReviewOverview({ deck, today }: { deck: ReviewDeck; today: LocalDate }) {
  const stats = deckStats(deck, today);
  const empty = stats.total === 0;
  const tomorrow = addDays(today, 1);

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-5">
      <div className="space-y-4">
        <Card tone={stats.due ? 'accent' : 'default'} padding="lg" className="animate-slide-up">
          {stats.due > 0 ? (
            <>
              <div className="eyebrow text-mint">Due today</div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="num text-display text-ink">{stats.due}</span>
                <span className="text-heading text-muted">{stats.due === 1 ? 'card' : 'cards'}</span>
              </div>
              <p className="mt-2 text-body text-muted">Hands you got wrong before. About {Math.max(1, Math.round((stats.due * 12) / 60))} min.</p>
              <Button variant="primary" size="lg" fullWidth className="mt-5" onClick={() => startReview(today)} trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
                Start review · {plural(Math.min(stats.due, 30), 'card')}
              </Button>
              {stats.due > 30 && <p className="mt-2 text-center text-caption text-faint">30 per session — the rest stay due.</p>}
            </>
          ) : empty ? (
            <EmptyState
              icon={RepeatIcon}
              title="No mistakes to review yet"
              text="Every hand you get wrong lands here and comes back on a schedule until you get it right."
              action={
                <LinkButton href={href('/train')} variant="primary">
                  Start training
                </LinkButton>
              }
              className="py-4"
            />
          ) : (
            <EmptyState
              icon={CheckCircleIcon}
              tone="success"
              title={stats.nextDue ? `All caught up — next card due ${stats.nextDue === tomorrow ? 'tomorrow' : formatDay(stats.nextDue)}` : 'All caught up'}
              text="Nothing to review today. Keep training — new mistakes show up here tomorrow."
              className="py-4"
            />
          )}
        </Card>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))] gap-2.5">
          <StatTile label="In deck" value={stats.total} icon={ReviewIcon} size="sm" className="animate-slide-up" />
          <StatTile label="Retired" value={stats.retired} icon={TrophyIcon} tone={stats.retired ? 'success' : undefined} size="sm" className="animate-slide-up" />
          <StatTile
            label="Next due"
            value={stats.due ? 'Now' : stats.nextDue ? (stats.nextDue === tomorrow ? 'Tmrw' : WEEKDAY[weekdayIndex(stats.nextDue)]) : '—'}
            hint={stats.nextDue && !stats.due ? untilText(stats.nextDue, today) : undefined}
            icon={CalendarIcon}
            size="sm"
            className="animate-slide-up"
          />
        </div>
      </div>

      <div className="space-y-4">
        {!empty && (
          <Card className="animate-slide-up" style={stagger(1, 60)}>
            <SectionHeader title="Next 7 days" />
            <Forecast deck={deck} today={today} />
          </Card>
        )}
        <Card className="animate-slide-up" style={stagger(2, 60)}>
          <SectionHeader title="How the schedule works" />
          <Schedule deck={deck} />
        </Card>
      </div>
    </div>
  );
}
