import { Logo } from '../components/AppShell';
import { ArrowRightIcon, ChartIcon, FlameIcon, GridIcon, TargetIcon } from '../components/icons';
import { LinkButton, Panel, SectionTitle, StatTile } from '../components/ui';
import { summarize, currentStreak, weakestSpots } from '../poker/stats';
import { SPOT_TYPE_DESCRIPTIONS, SPOT_TYPE_LABELS, SPOT_TYPES, getSpot } from '../poker/spots';
import { href } from '../router';
import { useAppData } from '../state/store';

const QUICK_DRILLS = [
  ...SPOT_TYPES.map((t) => ({ type: t as string, label: SPOT_TYPE_LABELS[t], desc: SPOT_TYPE_DESCRIPTIONS[t] })),
  { type: 'mixed', label: 'Mixed', desc: 'Every spot, shuffled' },
];

export function HomeScreen() {
  const data = useAppData();
  const summary = summarize(data.history);
  const streak = currentStreak(data.history);
  const weak = weakestSpots(data.history, 10, 1)[0];
  const weakSpot = weak ? getSpot(weak.spotId) : undefined;

  return (
    <div className="space-y-5 pb-4">
      <div className="flex items-center justify-between pt-5 topnav:hidden">
        <Logo />
        <span className="text-xs font-medium text-faint">6-max · 100bb · Cash</span>
      </div>

      <section className="relative overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(120%_120%_at_100%_0%,rgba(62,230,168,0.16),transparent_55%),var(--color-surface)] p-5 sm:p-7 topnav:mt-6">
        <div className="pointer-events-none absolute -right-6 -bottom-10 select-none text-[180px] leading-none text-white/[0.03] sm:text-[240px]">♠</div>
        <p className="text-sm font-semibold text-mint">Preflop Trainer</p>
        <h1 className="mt-1 max-w-md text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
          Sharpen your preflop game, one hand at a time.
        </h1>
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:max-w-lg sm:gap-3">
          <StatTile label="Rating" value={Math.round(data.rating)} accent />
          <StatTile
            label="Streak"
            value={
              <span className="inline-flex items-center gap-1">
                {streak}
                {streak >= 5 && <FlameIcon width={20} height={20} className="text-warn" />}
              </span>
            }
            hint={`Best ${data.bestStreak}`}
          />
          <StatTile label="Accuracy" value={summary.total ? `${Math.round(summary.accuracy)}%` : '—'} hint={`${summary.total} hands`} />
        </div>
        <LinkButton href={href('/train')} variant="primary" className="mt-6 h-14 w-full text-[17px] sm:w-auto sm:px-10">
          Start training <ArrowRightIcon width={20} height={20} strokeWidth={2.4} />
        </LinkButton>
      </section>

      {weak && weakSpot && (
        <a
          href={href('/train', { spot: weak.spotId })}
          className="flex items-center gap-4 rounded-3xl border border-warn/25 bg-warn/[0.06] p-4 transition hover:bg-warn/10"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warn/15 text-warn">
            <TargetIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-warn">Fix your weakest spot</span>
            <span className="block truncate text-[15px] font-semibold">
              {weakSpot.title} · {Math.round(weak.accuracy)}%
            </span>
          </span>
          <ArrowRightIcon className="shrink-0 text-muted" />
        </a>
      )}

      <Panel>
        <SectionTitle>Quick drills</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK_DRILLS.map((d) => (
            <a
              key={d.type}
              href={href('/train', { type: d.type })}
              className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-line bg-surface-2 p-3.5 transition hover:border-mint/40 hover:bg-surface-3 active:scale-[0.98]"
            >
              <span className="text-[16px] font-bold">{d.label}</span>
              <span className="mt-1 text-xs leading-snug text-muted">{d.desc}</span>
            </a>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-2.5">
        <LinkButton href={href('/ranges')} className="h-14">
          <GridIcon width={19} height={19} /> Range viewer
        </LinkButton>
        <LinkButton href={href('/stats')} className="h-14">
          <ChartIcon width={19} height={19} /> Stats
        </LinkButton>
      </div>
    </div>
  );
}
