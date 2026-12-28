/**
 * #/report?id=… — the leak report as a coach's report: hero (score ring + verdict), comparison with
 * the previous checkup, leaks worst first (Fix it / lesson), strengths, and older reports.
 * No id → the latest report; no report at all → an empty state with a Start button.
 */
import { useState } from 'react';
import { previousReport } from '../coach/leaks';
import type { LeakExample } from '../coach/types';
import { useToday } from '../coach/useToday';
import { HandSpotSheet } from '../components/report/HandSpotSheet';
import { LeakCard } from '../components/report/LeakCard';
import { PostflopLeaks } from '../components/report/PostflopLeaks';
import { NextStepsCard, ReportComparison, ReportHero, ReportHistory, StrengthList } from '../components/report/ReportParts';
import { deckStats } from '../coach/review';
import { depthOf } from '../poker/history';
import { ArrowRightIcon, Card, CheckCircleIcon, ClipboardIcon, EmptyState, InfoIcon, LinkButton, PageHeader, PlayTriangleIcon, SectionHeader } from '../design';
import { href, useRoute } from '../router';
import { useAppData } from '../state/store';
import { leakState, plural } from '../components/report/format';

export function ReportScreen() {
  const { params } = useRoute();
  const data = useAppData();
  const today = useToday();
  const [example, setExample] = useState<LeakExample | null>(null);
  const { reports, checkup } = data;

  const id = params.get('id');
  const found = id ? reports.findIndex((r) => r.id === id) : -1;
  const index = found >= 0 ? found : reports.length - 1;
  const report = reports[index];
  const prev = report && previousReport(reports, depthOf(report), index);

  const cta = checkup ? (
    <LinkButton href={href('/checkup')} variant="primary" leadingIcon={<PlayTriangleIcon />}>
      Resume checkup · {checkup.answers.length}/{checkup.items.length}
    </LinkButton>
  ) : (
    <LinkButton href={href('/checkup')} variant="primary" trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
      Take another checkup
    </LinkButton>
  );

  if (!report) {
    return (
      <div className="pb-6">
        <PageHeader eyebrow="Coach" title="Leak report" backHref={href('/progress')} backLabel="Progress" />
        <Card padding="lg">
          <EmptyState
            icon={ClipboardIcon}
            title="Take your first checkup to see your leaks"
            text="60 hands with no answers until the end. Then you get your leaks ranked by cost, your strengths, and a drill to fix each leak."
            action={
              <LinkButton href={href('/checkup')} variant="primary" size="lg" trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
                {checkup ? 'Resume checkup' : 'Start a checkup'}
              </LinkButton>
            }
          />
        </Card>
        <PostflopLeaks records={data.postflop.records} />
      </div>
    );
  }

  const latest = index === reports.length - 1;

  return (
    <div key={report.id} className="pb-6">
      <PageHeader
        eyebrow="Coach"
        title="Leak report"
        subtitle={latest ? undefined : 'An earlier checkup — your latest report is at the top of “Your checkups”.'}
        backHref={href('/progress')}
        backLabel="Progress"
        action={<div className="hidden shrink-0 md:block">{cta}</div>}
      />

      <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-5">
        <ReportHero report={report} today={today} />
        <ReportComparison prev={prev} report={report} today={today} />
      </div>

      <section className="mt-8" aria-labelledby="leaks">
        <SectionHeader
          id="leaks"
          variant="heading"
          title={report.leaks.length ? `Leaks to fix · ${report.leaks.length}` : 'Leaks'}
          subtitle={report.leaks.length ? 'Worst first. Each “Fix it” drills exactly that spot and hand group.' : undefined}
        />
        {report.notEnoughData ? (
          <Card>
            <EmptyState
              compact
              icon={InfoIcon}
              tone="info"
              title="Not enough data yet"
              text="A pattern needs at least 8 hands before it can be called a leak. Take a full checkup, or train a little more and check again."
            />
          </Card>
        ) : report.leaks.length === 0 && leakState(report) === 'clean' ? (
          <Card>
            <EmptyState
              compact
              icon={CheckCircleIcon}
              tone="success"
              title="No leaks found"
              text={`No spot or hand group is clearly below your overall level (checkup + training: ${Math.round(report.overallAccuracy)}%). Keep training to stay sharp.`}
            />
          </Card>
        ) : report.leaks.length === 0 ? (
          <Card>
            <EmptyState
              compact
              icon={InfoIcon}
              tone="neutral"
              title="No single leak stands out"
              text={`Your misses are spread across spots rather than one pattern. At ${report.score}%, steady training across every spot is the fastest way up — the Daily Drill and your review cards target the hands you missed.`}
              action={
                <LinkButton href={href('/daily')} variant="secondary" trailingIcon={<ArrowRightIcon />}>
                  Daily Drill
                </LinkButton>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
            {report.leaks.map((leak, i) => (
              <LeakCard key={leak.id} leak={leak} overall={report.overallAccuracy} index={i} onExample={setExample} />
            ))}
            {report.leaks.length % 2 === 1 && <NextStepsCard index={report.leaks.length} reviewDue={deckStats(data.review, today).due} />}
          </div>
        )}
      </section>

      <PostflopLeaks records={data.postflop.records} />

      <div className="mt-8 grid grid-cols-1 items-start gap-8 md:grid-cols-2 md:gap-4 lg:gap-5">
        {report.strengths.length > 0 && <StrengthList report={report} />}
        <ReportHistory reports={reports} currentId={report.id} today={today} className={report.strengths.length ? undefined : 'md:col-span-2'} />
      </div>

      <Card tone="raised" className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-heading text-ink">{checkup ? 'You have a checkup in progress' : 'Ready for the next one?'}</h2>
          <p className="mt-0.5 text-caption text-muted">
            {checkup
              ? `${plural(checkup.answers.length, 'hand')} answered — pick up where you left off.`
              : 'Drill your leaks for a week or two, then take another checkup to see them shrink.'}
          </p>
        </div>
        <div className="w-full sm:w-auto [&>a]:w-full">{cta}</div>
      </Card>

      {example && <HandSpotSheet item={example} fourColor={data.settings.fourColorDeck} onClose={() => setExample(null)} />}
    </div>
  );
}
