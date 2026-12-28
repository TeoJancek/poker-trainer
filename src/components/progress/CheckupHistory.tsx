/** Progress: every saved checkup with its score, top leaks and what changed since the one before. */
import { useState } from 'react';
import { compareReports, fixedLeaks, previousReport } from '../../coach/leaks';
import { depthOf } from '../../poker/history';
import type { LeakReport, LocalDate } from '../../coach/types';
import { href } from '../../router';
import {
  ArrowRightIcon,
  Badge,
  Button,
  Card,
  CheckIcon,
  ClipboardIcon,
  Delta,
  EmptyState,
  LinkButton,
  ProgressRing,
  SectionHeader,
  SeverityPill,
  accuracyTone,
  stagger,
} from '../../design';
import { relativeDay } from '../home/StatusCards';
import { depthText, leakState, SPREAD_TEXT } from '../report/format';

const SHOWN = 4;

const fmtDate = (d: LocalDate) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function ReportCard({ report, prev, today, index }: { report: LeakReport; prev?: LeakReport; today: LocalDate; index: number }) {
  const score = Math.round(report.score);
  const delta = prev ? score - Math.round(prev.score) : null;
  const changes = prev ? compareReports(prev, report).filter((c) => c.delta !== 0).slice(0, 2) : [];
  const fixed = prev ? fixedLeaks(prev, report).length : 0;
  return (
    <Card as="li" padding="none" className="animate-slide-up" style={stagger(index, 50)}>
      <a
        href={href('/report', { id: report.id })}
        className="group flex h-full flex-col rounded-[inherit] p-4 transition-[background-color] duration-150 can-hover:hover:bg-surface-2/60 sm:p-5"
        aria-label={`Checkup of ${fmtDate(report.date)}, score ${score}%. Open the report.`}
      >
        <div className="flex items-center gap-3.5">
          <ProgressRing value={score} size={60} tone={accuracyTone(score)} label="Score" valueText={`${score}%`}>
            <span className="num text-[17px] font-bold text-ink">{score}</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-ink">{fmtDate(report.date)}</p>
            <p className="truncate text-caption text-faint">
              {report.kind === 'quick' ? 'Quick' : 'Full'}{depthText(report)} · {report.checkupHands} hands · {relativeDay(report.date, today)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {delta !== null && <Delta value={delta} suffix=" pts" label="vs previous checkup" />}
              {report.reliability === 'low' && (
                <Badge size="sm" tone="neutral">
                  Less reliable
                </Badge>
              )}
              {fixed > 0 && (
                <Badge size="sm" tone="success" icon={CheckIcon}>
                  {fixed} fixed
                </Badge>
              )}
            </div>
          </div>
          <ArrowRightIcon width={18} height={18} className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
        </div>

        <div className="mt-4 flex-1 border-t border-line pt-3">
          {report.leaks.length ? (
            <ul className="space-y-2" aria-label="Top leaks">
              {report.leaks.slice(0, 3).map((leak) => (
                <li key={leak.id} className="flex min-w-0 items-center gap-2">
                  <SeverityPill severity={leak.severity} size="sm" />
                  <span className="min-w-0 truncate text-[14px] font-medium text-ink">{leak.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-caption text-muted">
              {report.notEnoughData ? 'Not enough data for leaks.' : leakState(report) === 'spread' ? SPREAD_TEXT : 'No leaks flagged.'}
            </p>
          )}
          {changes.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1" aria-label="Changes since the previous checkup">
              {changes.map((c) => (
                <li key={c.key} className="num inline-flex items-center gap-1.5 text-caption text-muted">
                  <span className="font-semibold text-ink">{c.label}</span>
                  {c.before}% → {c.after}%
                  <Delta value={c.delta} suffix=" pts" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </a>
    </Card>
  );
}

export function CheckupHistory({ reports, today, inProgress }: { reports: readonly LeakReport[]; today: LocalDate; inProgress?: boolean }) {
  const [all, setAll] = useState(false);
  const newestFirst = reports.map((r, i) => ({ report: r, prev: previousReport(reports, depthOf(r), i) })).reverse();
  const shown = all ? newestFirst : newestFirst.slice(0, SHOWN);

  return (
    <section aria-labelledby="checkups-title">
      <SectionHeader
        id="checkups-title"
        title="Checkup history"
        subtitle={reports.length ? `${reports.length} ${reports.length === 1 ? 'checkup' : 'checkups'} · newest first` : undefined}
        action={reports.length ? { label: inProgress ? 'Resume checkup' : 'New checkup', href: href('/checkup') } : undefined}
      />
      {reports.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardIcon}
            title="No checkups yet"
            text="Take your first checkup to see your leaks — 60 hands, no feedback, then a coach’s report."
            action={
              <LinkButton href={href('/checkup')} variant="primary" trailingIcon={<ArrowRightIcon />}>
                {inProgress ? 'Resume checkup' : 'Take a checkup'}
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2 md:gap-4">
            {shown.map(({ report, prev }, i) => (
              <ReportCard key={report.id} report={report} prev={prev} today={today} index={i} />
            ))}
          </ul>
          {newestFirst.length > SHOWN && (
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? 'Show fewer' : `Show all ${newestFirst.length}`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
