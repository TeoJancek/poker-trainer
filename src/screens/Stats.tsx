/** Detailed stats (#/stats): by spot type, by position, weakest spots with Drill, lesson quizzes. */
import {
  BoltIcon,
  CardsIcon,
  Card,
  ChartIcon,
  EmptyState,
  LinkButton,
  PageHeader,
  ProgressBar,
  SectionHeader,
  StatTile,
  TargetIcon,
  TrophyIcon,
  accuracyTone,
  cx,
  stagger,
} from '../design';
import { LESSONS } from '../learn/lessons';
import { depthOf } from '../poker/history';
import { POSITIONS } from '../poker/positions';
import { DEFAULT_DEPTH, DEPTHS } from '../poker/sizes';
import { ALL_SPOT_TYPES, SPOT_TYPE_LABELS, getSpot } from '../poker/spots';
import { currentStreak, groupBy, summarize, weakestSpots, type Summary } from '../poker/stats';
import { href } from '../router';
import { useAppData } from '../state/store';

function Row({ label, summary, wide }: { label: string; summary?: Summary; wide?: boolean }) {
  return (
    <div
      className={cx(
        'grid min-h-11 items-center gap-x-3 py-1.5',
        wide
          ? // long labels (lesson titles): full width on phones, a wide first column from sm up
            'grid-cols-[1fr_auto] gap-y-1.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] [&>span:first-child]:col-span-2 sm:[&>span:first-child]:col-span-1'
          : 'grid-cols-[minmax(84px,104px)_1fr_auto] sm:grid-cols-[120px_1fr_auto]',
      )}
    >
      <span className="truncate text-[14px] font-semibold text-ink">{label}</span>
      {summary ? (
        <ProgressBar value={summary.accuracy} tone="auto" label={`${label} accuracy`} valueText={`${Math.round(summary.accuracy)}% over ${summary.total} hands`} />
      ) : (
        <div className="h-2 rounded-full bg-surface-3" aria-hidden="true" />
      )}
      <span className="num w-[88px] text-right text-[14px]">
        {summary ? (
          <>
            <b className="text-ink">{Math.round(summary.accuracy)}%</b> <span className="text-faint">· {summary.total}</span>
          </>
        ) : (
          <span className="text-faint">—</span>
        )}
      </span>
    </div>
  );
}

export function StatsScreen() {
  const data = useAppData();
  const { history } = data;
  const all = summarize(history);
  const last50 = summarize(history.slice(-50));
  const byType = groupBy(history, (r) => r.spotType);
  const byStack = groupBy(history, (r) => String(depthOf(r)));
  const byPos = groupBy(history, (r) => r.hero);
  const lessonRecords = history.filter((r) => r.source === 'lesson');
  const byLesson = groupBy(lessonRecords, (r) => r.lessonId ?? '');
  const weak = weakestSpots(history, 10, 5);
  const streak = currentStreak(history);

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        backHref={href('/progress')}
        backLabel="Progress"
        title="Detailed stats"
        subtitle="Mixed answers count as half credit. Lesson, checkup and drill hands are all included."
      />

      <div className="-mt-2 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
        {[
          <StatTile key="r" label="Rating" value={Math.round(data.rating)} icon={TrophyIcon} tone="mint" hint="Starts at 1000" />,
          <StatTile
            key="a"
            label="Accuracy"
            value={all.total ? Math.round(all.accuracy) : '—'}
            unit={all.total ? '%' : undefined}
            icon={TargetIcon}
            tone={all.total ? accuracyTone(all.accuracy) : undefined}
            hint={all.total ? `Last 50: ${Math.round(last50.accuracy)}%` : undefined}
          />,
          <StatTile key="h" label="Hands" value={all.total.toLocaleString()} icon={CardsIcon} hint={`${all.correct} ✓ · ${all.mixed} ½ · ${all.mistakes} ✕`} />,
          <StatTile key="s" label="Correct in a row" value={streak} icon={BoltIcon} hint={`Best ${data.bestStreak}`} />,
        ].map((tile, i) => (
          <div key={i} className="animate-slide-up" style={stagger(i, 40)}>
            {tile}
          </div>
        ))}
      </div>

      {all.total === 0 ? (
        <Card>
          <EmptyState
            icon={ChartIcon}
            title="No hands yet"
            text="Play a few hands and your stats will show up here."
            action={
              <LinkButton href={href('/train')} variant="primary">
                Start training
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <Card className="animate-slide-up" aria-labelledby="weak-title">
            <SectionHeader id="weak-title" title="Your weakest spots" subtitle="At least 10 hands each, lowest accuracy first" />
            {weak.length === 0 ? (
              <p className="text-caption text-muted">Play at least 10 hands in a spot to see it ranked here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {weak.map((w) => (
                  <li key={w.spotId} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold text-ink">{getSpot(w.spotId)?.title ?? w.spotId}</div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <ProgressBar className="w-28 sm:w-40" value={w.accuracy} tone="auto" label="Accuracy" valueText={`${Math.round(w.accuracy)}%`} />
                        <span className="num text-caption text-muted">
                          <b className="text-ink">{Math.round(w.accuracy)}%</b> · {w.total} hands
                        </span>
                      </div>
                    </div>
                    <LinkButton href={href('/train', { spot: w.spotId })} variant="secondary" size="sm" className="shrink-0">
                      Drill
                    </LinkButton>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
            <Card className="animate-slide-up" aria-labelledby="type-title">
              <SectionHeader id="type-title" title="By spot type" />
              {ALL_SPOT_TYPES.filter((t) => t !== 'vsAllin' || byType.has(t)).map((t) => (
                <Row key={t} label={SPOT_TYPE_LABELS[t]} summary={byType.get(t)} />
              ))}
            </Card>
            <Card className="animate-slide-up" aria-labelledby="pos-title">
              <SectionHeader id="pos-title" title="By your position" />
              {POSITIONS.map((p) => (
                <Row key={p} label={p} summary={byPos.get(p)} />
              ))}
            </Card>
          </div>

          {[...byStack.keys()].some((k) => k !== String(DEFAULT_DEPTH)) && (
            <Card className="animate-slide-up" aria-labelledby="stack-title">
              <SectionHeader id="stack-title" title="By stack" />
              {DEPTHS.filter((d) => byStack.has(String(d))).map((d) => (
                <Row key={d} label={`${d}bb`} summary={byStack.get(String(d))} />
              ))}
            </Card>
          )}

          {lessonRecords.length > 0 && (
            <Card className="animate-slide-up" aria-labelledby="lesson-title">
              <SectionHeader id="lesson-title" title={`Lesson quizzes · ${lessonRecords.length} hands`} />
              {LESSONS.filter((l) => byLesson.has(l.id)).map((l) => (
                <Row key={l.id} label={l.title} summary={byLesson.get(l.id)} wide />
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
