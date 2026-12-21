/**
 * The moment the report is ready: "Analysing 60 hands…" (≈0.6 s), then the score ring fills and the
 * verdict appears, then the report opens. With reduced motion the result shows at once and stays
 * until "See your report" is pressed.
 */
import { useEffect, useRef, useState } from 'react';
import type { LeakReport } from '../../coach/types';
import {
  ArrowRightIcon,
  Badge,
  Button,
  Celebration,
  CheckCircleIcon,
  InfoIcon,
  ProgressBar,
  ProgressRing,
  SEVERITY_META,
  usePrefersReducedMotion,
} from '../../design';
import { leakState, plural } from '../report/format';

const ANALYSE_MS = 650;
/** How long the score stays before the report opens on its own. */
const DWELL_MS = 2200;

export function CheckupAnalysing({ hands }: { hands: number }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center" role="status">
      <p className="text-heading text-ink">Analysing {hands} hands…</p>
      <p className="mt-1 text-caption text-muted">Grouping spots and hands · comparing with your training</p>
      <ProgressBar value={100} size="slim" label="Analysing" valueText="Analysing" className="mt-6 max-w-56" />
    </div>
  );
}

export function CheckupReveal({ report, onDone }: { report: LeakReport; onDone: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<'analysing' | 'score'>(reduced ? 'score' : 'analysing');
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (phase !== 'analysing') return;
    const t = window.setTimeout(() => setPhase('score'), ANALYSE_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  // Reduced motion: no auto-advance — the result stays until "See your report" is pressed.
  useEffect(() => {
    if (phase !== 'score' || reduced) return;
    const t = window.setTimeout(() => doneRef.current(), DWELL_MS);
    return () => window.clearTimeout(t);
  }, [phase, reduced]);

  if (phase === 'analysing') return <CheckupAnalysing hands={report.checkupHands} />;

  const counts = (['big', 'medium', 'small'] as const).map((s) => ({ s, n: report.leaks.filter((l) => l.severity === s).length })).filter((c) => c.n > 0);

  return (
    <div className="relative flex min-h-[78dvh] flex-col items-center justify-center overflow-hidden px-2 text-center">
      <Celebration variant="glow" playKey={report.id} />
      <div className="relative flex flex-col items-center">
        <p className="eyebrow animate-fade text-mint">Checkup complete</p>
        <ProgressRing value={report.score} size={176} stroke={12} tone="auto" glow label="Checkup score" className="mt-5">
          <span className="num text-display">{report.score}</span>
          <span className="-mt-1 text-caption font-semibold text-muted">score</span>
        </ProgressRing>
        <p className="mt-6 max-w-md animate-reveal text-heading text-ink" style={{ animationDelay: '350ms' }}>
          {report.verdict}
        </p>
        <div className="mt-4 flex animate-reveal flex-wrap justify-center gap-1.5" style={{ animationDelay: '500ms' }}>
          {report.notEnoughData ? (
            <Badge tone="info">Not enough data yet</Badge>
          ) : counts.length ? (
            counts.map(({ s, n }) => (
              <Badge key={s} tone={SEVERITY_META[s].tone} icon={SEVERITY_META[s].icon}>
                {n} {SEVERITY_META[s].label.toLowerCase()}
                {n > 1 ? 's' : ''}
              </Badge>
            ))
          ) : leakState(report) === 'clean' ? (
            <Badge tone="success" icon={CheckCircleIcon}>
              No leaks found
            </Badge>
          ) : (
            <Badge icon={InfoIcon}>No single leak stands out</Badge>
          )}
          {report.strengths.length > 0 && <Badge tone="mint">{plural(report.strengths.length, 'strength')}</Badge>}
        </div>
        {leakState(report) === 'spread' && (
          <p className="mt-3 max-w-sm animate-reveal text-caption text-muted" style={{ animationDelay: '500ms' }}>
            Your misses are spread across spots rather than one pattern.
          </p>
        )}
        <Button variant="primary" size="lg" className="mt-8 animate-reveal px-8" style={{ animationDelay: '650ms' }} onClick={onDone} trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
          See your report
        </Button>
      </div>
    </div>
  );
}
