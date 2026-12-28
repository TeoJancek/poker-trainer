/** Leak report building blocks: hero summary, comparison with the last checkup, strengths, history. */
import { useState } from 'react';
import { TRAINING_WEIGHT } from '../../coach/config';
import { compareReports, fixedLeaks, previousReport } from '../../coach/leaks';
import { depthOf } from '../../poker/history';
import type { LeakReport } from '../../coach/types';
import {
  AlertCircleIcon,
  Badge,
  Button,
  Card,
  CheckCircleIcon,
  CheckIcon,
  Delta,
  IconBadge,
  ListRow,
  ProgressRing,
  SectionHeader,
  TrendUpIcon,
  cx,
  stagger,
} from '../../design';
import { href } from '../../router';
import { depthText, formatDate, KIND_LABEL, leakSummary, plural, SCOPE_LABEL } from './format';

const weightText = TRAINING_WEIGHT === 0.5 ? 'half weight' : `${TRAINING_WEIGHT}× weight`;

export function ReportHero({ report, today, className }: { report: LeakReport; today: string; className?: string }) {
  return (
    <Card tone="accent" padding="lg" className={cx('relative flex animate-slide-up flex-col justify-center overflow-hidden', className)} aria-label="Checkup summary">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:gap-7 sm:text-left md:flex-col md:gap-5 md:text-center lg:flex-row lg:gap-7 lg:text-left">
        <ProgressRing value={report.score} size={148} stroke={11} tone="auto" glow label="Checkup score" valueText={`${report.score}%`}>
          <span className="num text-display">{report.score}</span>
          <span className="-mt-0.5 text-caption font-semibold text-muted">score</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="eyebrow text-mint">{formatDate(report.date, today)} · {KIND_LABEL[report.kind]}{depthText(report)}</div>
          <p className="mt-2 text-[1.1875rem] leading-snug font-semibold text-ink sm:text-[1.3125rem]">{report.verdict}</p>
          <div className="mt-3.5 flex flex-wrap justify-center gap-1.5 sm:justify-start md:justify-center lg:justify-start">
            <Badge size="sm">{plural(report.checkupHands, 'hand')}</Badge>
            <Badge size="sm">{report.stack ? `Every ${report.stack}bb spot` : SCOPE_LABEL[report.scope]}</Badge>
            {report.trainingHands > 0 && <Badge size="sm" tone="info">+{report.trainingHands} training hands</Badge>}
          </div>
          {report.trainingHands > 0 && (
            <p className="num mt-2.5 text-caption text-muted">
              Your overall level (checkup + training): <b className="font-semibold text-ink">{Math.round(report.overallAccuracy)}%</b> — leaks are measured against it.
            </p>
          )}
        </div>
      </div>
      {(report.reliability === 'low' || report.trainingHands > 0) && (
        <div className="mt-5 space-y-2 border-t border-line pt-4 text-caption text-muted">
          {report.reliability === 'low' && (
            <p className="flex gap-2 text-warning">
              <AlertCircleIcon width={16} height={16} className="mt-px shrink-0" />
              <span>Quick checkup — less reliable. Take a full checkup for a firmer read.</span>
            </p>
          )}
          {report.trainingHands > 0 && (
            <p>
              Also counts {plural(report.trainingHands, 'training hand')} from the last 30 days as a second source — only your first answer to each spot type per
              session, at {weightText}.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

const MAX_LINES = 5;

export function ReportComparison({ prev, report, today, className }: { prev?: LeakReport; report: LeakReport; today: string; className?: string }) {
  const [all, setAll] = useState(false);
  if (!prev) {
    return (
      <Card className={cx('flex animate-slide-up flex-col justify-center', className)} style={stagger(1, 60)}>
        <IconBadge icon={TrendUpIcon} tone="mint" />
        <h2 className="mt-3 text-heading text-ink">Your baseline</h2>
        <p className="mt-1 text-body text-muted">
          This is your first checkup{report.stack ? ` with ${report.stack}bb` : ''}. Take another in 2–3 weeks to see what improved — e.g. “BB Defense 54% → 78%”.
        </p>
      </Card>
    );
  }
  const lines = compareReports(prev, report);
  const fixedIds = fixedLeaks(prev, report);
  const fixed = prev.leaks.filter((l) => fixedIds.includes(l.id));
  const shown = all ? lines : lines.slice(0, MAX_LINES);
  const scoreDelta = report.score - prev.score;

  return (
    <Card className={cx('animate-slide-up', className)} style={stagger(1, 60)} aria-labelledby="since-last">
      <SectionHeader id="since-last" title="Since last checkup" subtitle={formatDate(prev.date, today)} />
      <div className="flex items-baseline justify-between gap-3 rounded-tile bg-surface-2 px-3.5 py-3">
        <span className="text-[0.9375rem] font-semibold text-ink">Score</span>
        <span className="flex items-baseline gap-2.5">
          <span className="num text-[0.9375rem] text-muted">
            {prev.score}% <span aria-hidden="true">→</span>
            <span className="sr-only">to</span> <b className="text-ink">{report.score}%</b>
          </span>
          <Delta value={scoreDelta} suffix=" pts" label="since last checkup" />
        </span>
      </div>

      {lines.length > 0 && (
        <ul className="mt-2 divide-y divide-line/70">
          {shown.map((c) => (
            <li key={c.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1 py-2.5">
              <span className="min-w-0 text-[0.9375rem] text-ink">{c.label}</span>
              <span className="ml-auto flex shrink-0 items-baseline gap-2.5">
                <span className="num text-caption text-muted">
                  {c.before}% <span aria-hidden="true">→</span>
                  <span className="sr-only">to</span> <b className="text-ink">{c.after}%</b>
                </span>
                <Delta value={c.delta} suffix=" pts" className="w-16 justify-end" />
              </span>
            </li>
          ))}
        </ul>
      )}
      {lines.length > MAX_LINES && (
        <Button variant="ghost" size="sm" onClick={() => setAll(!all)} className="mt-1 -ml-2 text-mint">
          {all ? 'Show less' : `Show all ${lines.length}`}
        </Button>
      )}

      {fixed.length > 0 && (
        <div className="mt-4 rounded-tile border border-success/25 bg-success-soft px-3.5 py-3">
          <div className="eyebrow text-success">Fixed since last checkup</div>
          <ul className="mt-2 space-y-1.5">
            {fixed.map((l) => (
              <li key={l.id} className="flex gap-2 text-[0.9375rem] text-ink">
                <CheckCircleIcon width={18} height={18} className="mt-0.5 shrink-0 text-success" />
                <span className="min-w-0">{l.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function StrengthList({ report, className }: { report: LeakReport; className?: string }) {
  if (report.strengths.length === 0) return null;
  return (
    <section className={className} aria-labelledby="strengths">
      <SectionHeader id="strengths" title="What you do well" variant="heading" subtitle="Keep these — they’re already at a strong level." />
      <Card padding="sm">
        <ul className="divide-y divide-line/70">
          {report.strengths.map((s, i) => (
            <li key={s.id} className="flex animate-slide-up gap-3 px-1.5 py-3" style={stagger(i, 60)}>
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-success-soft text-success">
                <CheckIcon width={17} height={17} strokeWidth={2.4} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[0.9375rem] font-semibold text-ink">{s.title}</span>
                  <span className="num shrink-0 text-caption font-semibold text-success">{Math.round(s.accuracy)}%</span>
                </div>
                <p className="mt-0.5 text-caption text-muted">{s.sentence}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

const HISTORY_SHOWN = 5;

export function ReportHistory({ reports, currentId, today, className }: { reports: LeakReport[]; currentId: string; today: string; className?: string }) {
  const [all, setAll] = useState(false);
  const newestFirst = [...reports].reverse();
  const list = all ? newestFirst : newestFirst.slice(0, HISTORY_SHOWN);
  return (
    <section className={className} aria-labelledby="history">
      <SectionHeader id="history" title="Your checkups" variant="heading" subtitle={plural(reports.length, 'report')} />
      <Card padding="sm">
        <ul>
          {list.map((r) => {
            const i = reports.indexOf(r);
            const before = previousReport(reports, depthOf(r), i);
            const current = r.id === currentId;
            return (
              <li key={r.id}>
                <ListRow
                  href={current ? undefined : href('/report', { id: r.id })}
                  className={cx(current && 'bg-surface-2')}
                  leading={
                    <ProgressRing value={r.score} size={44} stroke={4} tone="auto" animate={false} label={`Score ${r.score}%`}>
                      <span className="num text-[0.8125rem] font-bold">{r.score}</span>
                    </ProgressRing>
                  }
                  title={formatDate(r.date, today)}
                  subtitle={`${KIND_LABEL[r.kind]}${depthText(r)} · ${leakSummary(r).toLowerCase()}`}
                  trailing={
                    current ? (
                      <Badge size="sm" tone="mint">
                        Viewing
                      </Badge>
                    ) : before ? (
                      <Delta value={r.score - before.score} suffix=" pts" label="vs the checkup before" />
                    ) : undefined
                  }
                />
              </li>
            );
          })}
        </ul>
        {reports.length > HISTORY_SHOWN && (
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)} className="mt-1 ml-1 text-mint">
            {all ? 'Show less' : `Show all ${reports.length}`}
          </Button>
        )}
      </Card>
    </section>
  );
}

/** Fills the empty grid cell next to an odd number of leak cards: what to do with the report. */
export function NextStepsCard({ index, reviewDue }: { index: number; reviewDue: number }) {
  const steps = [
    { title: 'Drill each leak', text: 'Tap “Fix it” — 20–30 hands of exactly that spot and hand group.', link: undefined },
    {
      title: 'Clear your review cards',
      text: reviewDue ? `${plural(reviewDue, 'card')} due today — the hands you missed come back until they stick.` : 'Hands you miss come back on a 1-3-7-14-30 day schedule.',
      link: { label: 'Open review', href: href('/review') },
    },
    { title: 'Do the Daily Drill', text: '10 hands a day, built from your top leaks and due cards.', link: { label: 'Daily drill', href: href('/daily') } },
    { title: 'Check again in 2–3 weeks', text: 'Your next report shows which leaks are fixed.', link: undefined },
  ];
  return (
    <Card tone="raised" className="animate-slide-up" style={stagger(index, 60)} aria-labelledby="next-steps">
      <SectionHeader id="next-steps" title="How to use this report" />
      <ol className="space-y-3.5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-3 text-caption font-bold text-ink">{i + 1}</span>
            <div className="min-w-0">
              <div className="text-[0.9375rem] font-semibold text-ink">{s.title}</div>
              <p className="mt-0.5 text-caption text-muted">
                {s.text}
                {s.link && (
                  <>
                    {' '}
                    <a href={s.link.href} className="relative hit-44 inline-flex font-semibold text-mint can-hover:hover:underline">
                      {s.link.label} →
                    </a>
                  </>
                )}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
