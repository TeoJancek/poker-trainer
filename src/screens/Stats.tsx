import { PageHeader } from '../components/AppShell';
import { FlameIcon } from '../components/icons';
import { AccuracyBar, LinkButton, Panel, SectionTitle, StatTile } from '../components/ui';
import { LESSONS } from '../learn/lessons';
import { POSITIONS } from '../poker/positions';
import { SPOT_TYPES, SPOT_TYPE_LABELS, getSpot } from '../poker/spots';
import { currentStreak, groupBy, summarize, weakestSpots, type Summary } from '../poker/stats';
import { href } from '../router';
import { useAppData } from '../state/store';

function Row({ label, summary, wide }: { label: string; summary?: Summary; wide?: boolean }) {
  return (
    <div
      className={
        wide
          ? // long labels (lesson titles): full width on phones, a wide first column from sm up
            'grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 py-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] [&>span:first-child]:col-span-2 sm:[&>span:first-child]:col-span-1'
          : 'grid grid-cols-[104px_1fr_auto] items-center gap-3 py-2 sm:grid-cols-[120px_1fr_auto]'
      }
    >
      <span className="truncate text-sm font-semibold">{label}</span>
      {summary ? <AccuracyBar value={summary.accuracy} /> : <div className="h-2 rounded-full bg-surface-3" />}
      <span className="w-[84px] text-right text-sm tabular-nums">
        {summary ? (
          <>
            <b>{Math.round(summary.accuracy)}%</b> <span className="text-faint">· {summary.total}</span>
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
  const byPos = groupBy(history, (r) => r.hero);
  const lessonRecords = history.filter((r) => r.source === 'lesson');
  const byLesson = groupBy(lessonRecords, (r) => r.lessonId ?? '');
  const weak = weakestSpots(history, 10, 5);
  const streak = currentStreak(history);

  return (
    <div className="space-y-5">
      <PageHeader title="Stats" subtitle="Mixed answers count as half credit. Lesson quiz hands are included." />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatTile label="Rating" value={Math.round(data.rating)} accent />
        <StatTile label="Accuracy" value={all.total ? `${Math.round(all.accuracy)}%` : '—'} hint={all.total ? `Last 50: ${Math.round(last50.accuracy)}%` : undefined} />
        <StatTile label="Hands" value={all.total} hint={`${all.correct} ✓ · ${all.mixed} ½ · ${all.mistakes} ✗`} />
        <StatTile
          label="Current streak"
          value={
            <span className="inline-flex items-center gap-1">
              {streak}
              {streak >= 5 && <FlameIcon width={20} height={20} className="text-warn" />}
            </span>
          }
          hint={`Best streak: ${data.bestStreak}`}
        />
      </div>

      {all.total === 0 ? (
        <Panel className="py-10 text-center">
          <p className="text-lg font-semibold">No hands yet</p>
          <p className="mt-1 text-sm text-muted">Play a few hands and your stats will show up here.</p>
          <LinkButton href={href('/train')} variant="primary" className="mt-5 h-12 px-8">
            Start training
          </LinkButton>
        </Panel>
      ) : (
        <>
          <Panel>
            <SectionTitle>Your weakest spots</SectionTitle>
            {weak.length === 0 ? (
              <p className="text-sm text-muted">Play at least 10 hands in a spot to see it ranked here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {weak.map((w) => (
                  <li key={w.spotId} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{getSpot(w.spotId)?.title ?? w.spotId}</div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="w-28 sm:w-40">
                          <AccuracyBar value={w.accuracy} />
                        </div>
                        <span className="text-sm tabular-nums text-muted">
                          <b className="text-ink">{Math.round(w.accuracy)}%</b> · {w.total} hands
                        </span>
                      </div>
                    </div>
                    <LinkButton href={href('/train', { spot: w.spotId })} variant="primary" className="h-10 shrink-0 px-4 text-sm">
                      Drill
                    </LinkButton>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="grid gap-5 md:grid-cols-2">
            <Panel>
              <SectionTitle>By spot type</SectionTitle>
              {SPOT_TYPES.map((t) => (
                <Row key={t} label={SPOT_TYPE_LABELS[t]} summary={byType.get(t)} />
              ))}
            </Panel>
            <Panel>
              <SectionTitle>By your position</SectionTitle>
              {POSITIONS.map((p) => (
                <Row key={p} label={p} summary={byPos.get(p)} />
              ))}
            </Panel>
          </div>

          {lessonRecords.length > 0 && (
            <Panel>
              <SectionTitle>Lesson quizzes · {lessonRecords.length} hands</SectionTitle>
              {LESSONS.filter((l) => byLesson.has(l.id)).map((l) => (
                <Row key={l.id} label={l.title} summary={byLesson.get(l.id)} wide />
              ))}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
