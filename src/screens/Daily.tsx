/**
 * Daily Drill (#/daily): intro with the day streak and calendar → 10 hands with feedback →
 * completion with a small celebration. The run is built on open (ensureDailyRun) and when the
 * local day changes — but never swapped out while it's on screen: a drill started before
 * midnight still counts for the day it was built.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityCalendar } from '../components/daily/ActivityCalendar';
import { RunPartsList, RunRecap, originLabel, runComposition } from '../components/daily/DailyParts';
import type { AnswerInfo } from '../components/FeedbackPanel';
import { HandQuestion } from '../components/HandQuestion';
import { dailyStreak, isDailyStale } from '../coach/daily';
import { deckScore, isDeckAnswered, isLastDeckItem } from '../coach/deckRun';
import { deckStats } from '../coach/review';
import type { DeckRun, LocalDate } from '../coach/types';
import { useToday } from '../coach/useToday';
import {
  Badge,
  Button,
  Card,
  Celebration,
  ChartIcon,
  CheckIcon,
  EmptyState,
  HomeIcon,
  LinkButton,
  PageHeader,
  PlayTriangleIcon,
  ProgressBar,
  ProgressRing,
  ReviewIcon,
  SectionHeader,
  Skeleton,
  StatTile,
  StreakFlame,
  TrophyIcon,
  XIcon,
  accuracyTone,
  stagger,
} from '../design';
import { formatScore } from '../learn/progress';
import { getFrequencies } from '../poker/ranges';
import { getSpot, type ActionKind } from '../poker/spots';
import { href } from '../router';
import { advanceDeck, answerDeck, ensureDailyRun, finishDeck, useAppData } from '../state/store';
import type { AppData } from '../state/types';

const prettyDate = (d: LocalDate) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/** "8/10 — BB Defense improving" → "BB Defense improving". Spot labels like "vs 3-bet" keep their lower-case "vs". */
function summaryTail(summary: string | undefined): string | undefined {
  const tail = summary?.split(' — ').slice(1).join(' — ').trim();
  if (!tail) return undefined;
  return /^vs\b/.test(tail) ? tail : tail.charAt(0).toUpperCase() + tail.slice(1);
}

export function DailyScreen() {
  const data = useAppData();
  const today = useToday();
  const run = data.daily.run;
  // The run being played on this screen, and the one just finished here (for the celebration).
  const [sessionId, setSessionId] = useState<string | null>(() =>
    run && !run.finished && run.answers.length > 0 && !isDailyStale(run, today) ? run.id : null,
  );
  const [finishedId, setFinishedId] = useState<string | null>(null);

  const inSession = Boolean(run && sessionId === run.id && !run.finished);
  const pinned = inSession || Boolean(run && finishedId === run.id);

  useEffect(() => {
    if (!pinned) ensureDailyRun(today);
  }, [today, pinned]);

  const startNewDay = useCallback(() => {
    setFinishedId(null);
    setSessionId(null);
  }, []);

  if (!run || (!pinned && isDailyStale(run, today))) return <DailyLoading />;
  if (run.finished || run.date in data.daily.days) {
    return <DailyComplete run={run} data={data} today={today} celebrate={finishedId === run.id} onNewDay={startNewDay} />;
  }
  if (inSession) return <DailySession run={run} fourColor={data.settings.fourColorDeck} onFinish={() => setFinishedId(run.id)} />;
  return <DailyIntro run={run} data={data} today={today} onStart={() => setSessionId(run.id)} />;
}

function DailyLoading() {
  return (
    <div className="space-y-4 pt-8" aria-busy="true" aria-label="Loading today’s drill">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
}

// ───────────────────────────── Intro ─────────────────────────────

function DailyIntro({ run, data, today, onStart }: { run: DeckRun; data: AppData; today: LocalDate; onStart: () => void }) {
  const streak = dailyStreak(data.daily.days, today);
  const state = streak.current > 0 ? 'pending' : 'off';
  const totalDrills = Object.keys(data.daily.days).length;
  const resumed = run.answers.length;

  return (
    <div className="pb-4">
      <PageHeader eyebrow={prettyDate(today)} title="Daily Drill" subtitle="Ten hands a day, aimed at your mistakes and leaks." backHref={href('/')} backLabel="Home" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
        <Card tone="accent" padding="lg" className="relative overflow-hidden animate-slide-up">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 left-1/2 size-72 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(255_159_46/0.16),transparent_65%)]"
          />
          <div className="relative flex flex-col items-center text-center">
            <StreakFlame count={streak.current} state={state} size="xl" vertical label="day streak" />
            <p className="mt-3 text-heading text-ink">
              {streak.current > 0 ? `Finish today to make it ${streak.current + 1}` : 'Start your streak today'}
            </p>
            <p className="mt-1 max-w-sm text-caption text-muted">
              {streak.current > 0 ? 'Your streak is alive — today’s drill keeps it going.' : 'Complete a Daily Drill on consecutive days to build a streak.'}
            </p>
          </div>

          <div className="relative mt-6">
            <SectionHeader title="Today’s hands" subtitle={runComposition(run)} />
            <RunPartsList run={run} />
          </div>

          <Button variant="primary" size="lg" fullWidth className="relative mt-6" leadingIcon={<PlayTriangleIcon />} onClick={onStart} autoFocus>
            {resumed ? `Continue · hand ${Math.min(run.position + 1, run.items.length)} of ${run.items.length}` : 'Start drill'}
          </Button>
        </Card>

        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 lg:grid-cols-1">
          <div className="grid grid-cols-3 gap-2.5 animate-slide-up md:col-span-2 lg:col-span-1" style={stagger(1, 60)}>
            <StatTile label="Streak" value={streak.current} size="sm" hint="days" />
            <StatTile label="Best" value={streak.best} size="sm" icon={TrophyIcon} tone="mint" hint="days" />
            <StatTile label="Drills" value={totalDrills} size="sm" hint="completed" />
          </div>
          <Card className="animate-slide-up md:col-span-2 lg:col-span-1" style={stagger(2, 60)}>
            <ActivityCalendar history={data.history} days={data.daily.days} today={today} />
          </Card>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Session ─────────────────────────────

function DailySession({ run, fourColor, onFinish }: { run: DeckRun; fourColor: boolean; onFinish: () => void }) {
  const item = run.items[run.position];
  const spot = item ? getSpot(item.spotId) : undefined;
  const current = run.answers[run.position];
  const last = isLastDeckItem(run);
  const answered = isDeckAnswered(run);

  const onAnswer = useCallback((action: ActionKind) => answerDeck('daily', action), []);
  const onNext = useCallback(() => {
    if (!answered) return;
    if (last) {
      onFinish(); // pin the run first, so the day can't be rebuilt underneath the result
      finishDeck('daily');
    } else advanceDeck('daily');
    window.scrollTo(0, 0);
  }, [answered, last, onFinish]);

  const answer = useMemo<AnswerInfo | null>(
    () => (current && item ? { action: current.action, result: current.result, freqs: getFrequencies(item.spotId, item.hand), ratingDelta: current.ratingDelta } : null),
    [current, item],
  );

  const done = run.answers.length;
  const score = deckScore(run);

  if (!item || !spot) {
    return (
      <Card className="mt-8">
        <EmptyState icon={XIcon} tone="danger" title="This hand couldn’t be loaded" text="Skip it and carry on with the drill." action={<Button variant="primary" onClick={() => (last ? finishDeck('daily') : advanceDeck('daily'))}>Skip</Button>} />
      </Card>
    );
  }

  return (
    <div>
      {/* Slim top bar: exit, title, progress */}
      <div className="flex items-center gap-3 pt-3 topnav:pt-5">
        <a
          href={href('/')}
          aria-label="Leave the drill (progress is saved)"
          className="relative hit-44 -ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 can-hover:hover:bg-surface-2 can-hover:hover:text-ink"
        >
          <XIcon width={20} height={20} />
        </a>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="eyebrow text-muted">Daily Drill</span>
            <span className="num text-caption text-faint">
              Score {formatScore(score)}/{done}
            </span>
          </div>
          <ProgressBar size="slim" value={done} max={run.items.length} label="Daily Drill progress" valueText={`${done} of ${run.items.length} hands answered`} />
        </div>
      </div>

      <HandQuestion
        spot={spot}
        hand={item.hand}
        cards={item.cards}
        dealKey={`${run.id}-${run.position}`}
        answer={answer}
        onAnswer={onAnswer}
        onNext={onNext}
        nextLabel={last ? 'See results' : 'Next hand'}
        label={originLabel(item)}
        headerRight={
          <div className="text-right">
            <div className="eyebrow text-faint">Hand</div>
            <div className="num text-heading text-ink">
              {run.position + 1}
              <span className="text-faint">/{run.items.length}</span>
            </div>
          </div>
        }
        fourColor={fourColor}
      />
    </div>
  );
}

// ───────────────────────────── Completion ─────────────────────────────

function DailyComplete({ run, data, today, celebrate, onNewDay }: { run: DeckRun; data: AppData; today: LocalDate; celebrate: boolean; onNewDay: () => void }) {
  const result = data.daily.days[run.date];
  const score = result?.score ?? deckScore(run);
  const total = result?.total ?? run.items.length;
  const pct = total ? (score / total) * 100 : 0;
  const streak = dailyStreak(data.daily.days, today);
  const tail = summaryTail(result?.summary);
  const due = deckStats(data.review, today).due;
  const newDay = run.date !== today;
  const headline = score >= total ? 'Perfect run!' : pct >= 80 ? 'Great work' : pct >= 60 ? 'Solid session' : 'Drill complete';

  return (
    <div className="pb-4">
      <PageHeader eyebrow={prettyDate(run.date)} title="Daily Drill" backHref={href('/')} backLabel="Home" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
        <div className="min-w-0 space-y-4">
          <Card tone="accent" padding="lg" className="relative overflow-hidden text-center animate-scale-in" aria-labelledby="daily-done-title">
            {celebrate && <Celebration playKey={run.id} variant="confetti" />}
            <div className="relative flex flex-col items-center">
              <Badge tone="success" icon={CheckIcon}>
                {newDay ? 'Completed' : 'Done for today'}
              </Badge>
              <h2 id="daily-done-title" className="mt-3 text-title text-ink">
                {headline}
              </h2>
              <ProgressRing value={pct} size={148} glow={celebrate} tone={accuracyTone(pct)} className="mt-5" label="Daily Drill score" valueText={`${formatScore(score)} of ${total}`}>
                <span className="num text-[2.5rem] leading-none font-bold text-ink">
                  {formatScore(score)}
                  <span className="text-xl text-faint">/{total}</span>
                </span>
              </ProgressRing>
              {tail && <p className="mt-4 text-heading text-ink">{tail}</p>}
              <p className="mt-1 text-caption text-muted">
                Mixed answers count ½.{run.answers.some((a) => a.result === 'mistake') ? ' Mistakes go into your review deck.' : ' No mistakes — nothing new to review.'}
              </p>

              <div className="mt-6 flex items-center gap-3 rounded-tile border border-line bg-surface-2/70 px-4 py-3">
                <StreakFlame count={streak.current} state={streak.current > 0 ? 'active' : 'off'} size="lg" label="day streak" />
                {celebrate && streak.current > 0 && (
                  <Badge tone="warning" size="sm" className="animate-pop">
                    +1
                  </Badge>
                )}
              </div>

              {newDay ? (
                <div className="mt-6 w-full">
                  <p className="text-caption text-muted">It’s a new day — today’s drill is ready.</p>
                  <Button variant="primary" size="lg" fullWidth className="mt-3" leadingIcon={<PlayTriangleIcon />} onClick={onNewDay}>
                    Start today’s drill
                  </Button>
                </div>
              ) : (
                <p className="mt-5 text-[15px] font-semibold text-muted">Come back tomorrow to keep your streak going.</p>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <LinkButton href={href('/review')} variant={due > 0 && !newDay ? 'primary' : 'secondary'} leadingIcon={<ReviewIcon />}>
              {due > 0 ? `Review ${due} due` : 'Review deck'}
            </LinkButton>
            <LinkButton href={href('/progress')} variant="secondary" leadingIcon={<ChartIcon />}>
              Progress
            </LinkButton>
            <LinkButton href={href('/')} variant="ghost" leadingIcon={<HomeIcon />}>
              Home
            </LinkButton>
          </div>
          {run.answers.length > 0 && (
            <Card className="animate-slide-up" style={stagger(2, 60)}>
              <SectionHeader title="Your hands" action={<span className="num text-caption text-faint">{formatScore(score)}/{total}</span>} />
              <RunRecap run={run} fourColor={data.settings.fourColorDeck} />
            </Card>
          )}
        </div>

        <div className="min-w-0">
          <Card className="animate-slide-up" style={stagger(1, 60)}>
            <ActivityCalendar history={data.history} days={data.daily.days} today={today} />
          </Card>
        </div>
      </div>
    </div>
  );
}
