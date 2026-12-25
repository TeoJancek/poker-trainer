/**
 * Dev-only gallery of the design system. Open /src/design/showcase.html in `npm run dev`,
 * or mount <DesignShowcase /> on a dev-only route (e.g. #/design).
 */
import { useState } from 'react';
import {
  BarChart,
  Badge,
  Button,
  Card,
  Celebration,
  Chip,
  Divider,
  EmptyState,
  HandChip,
  IconBadge,
  LineChart,
  LinkButton,
  ListRow,
  MiniHandGrid,
  MonthHeatmap,
  PageTitle,
  ProgressBar,
  ProgressRing,
  ResultFeedback,
  ResultPill,
  SectionHeader,
  SegmentedControl,
  SeverityPill,
  Sheet,
  Skeleton,
  SkeletonText,
  Sparkline,
  StatTile,
  StreakFlame,
  Switch,
  ICONS,
  BoltIcon,
  RepeatIcon,
  TargetIcon,
  TrophyIcon,
  ArrowRightIcon,
  ClipboardIcon,
  CalendarIcon,
  LockIcon,
  StarIcon,
} from './index';
import type { Result } from '../poker/grading';
import { TableShowcase } from './TableShowcase';

const RATING = [1000, 1008, 1003, 1021, 1034, 1029, 1047, 1062, 1058, 1071, 1090, 1084, 1102, 1118].map((y, i) => ({ x: i, y }));
const SPOTS = [
  { label: 'RFI', values: [86, 81] },
  { label: 'vs Open', short: 'Open', values: [72, 64] },
  { label: 'BB Defense', short: 'BB', values: [78, 54] },
  { label: 'vs 3-bet', short: '3bet', values: [61, 66] },
  { label: 'Squeeze', short: 'Sqz', values: [null, 58] },
];

export function DesignShowcase() {
  const [seg, setSeg] = useState<'week' | 'month' | 'all'>('week');
  const [chips, setChips] = useState(['BTN']);
  const [on, setOn] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [tick, setTick] = useState(0);
  const [party, setParty] = useState(0);
  const toggle = (c: string) => setChips((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  return (
    <div className="space-y-6 pb-16">
      <PageTitle eyebrow="Design system" title="Components" subtitle="Tokens, components and charts shared by every screen." />

      <TableShowcase />

      <Card>
        <SectionHeader title="Type scale" />
        <div className="space-y-2">
          <div className="text-display num">78</div>
          <div className="text-title">Title — Leak report</div>
          <div className="text-heading">Heading — Suited kings · BB defense</div>
          <p className="text-body text-muted">Body — You fold suited kings in the BB vs late opens too often.</p>
          <p className="text-caption text-faint">Caption — 3 of 9 correct · last checkup 12 days ago</p>
          <p className="eyebrow text-muted">Eyebrow label</p>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionHeader title="Buttons" action={{ label: 'See all', href: '#' }} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" leadingIcon={<BoltIcon />}>
              Primary
            </Button>
            <Button>Secondary</Button>
            <Button variant="subtle">Subtle</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button size="sm">Small</Button>
            <Button loading variant="primary">
              Saving
            </Button>
            <Button disabled>Disabled</Button>
            <Button iconOnly aria-label="Next" trailingIcon={<ArrowRightIcon />} />
          </div>
          <LinkButton href="#" variant="primary" size="lg" fullWidth className="mt-3" trailingIcon={<ArrowRightIcon />}>
            Fix it
          </LinkButton>
        </Card>

        <Card>
          <SectionHeader title="Controls" />
          <SegmentedControl
            label="Range"
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'all', label: 'All time' },
            ]}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {['UTG', 'HJ', 'CO', 'BTN', 'SB'].map((p) => (
              <Chip key={p} selected={chips.includes(p)} onClick={() => toggle(p)}>
                {p}
              </Chip>
            ))}
            <Chip selected={false} onClick={() => {}} count={6} icon={RepeatIcon}>
              Due
            </Chip>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-body">4-colour deck</span>
            <Switch checked={on} onChange={setOn} label="4-colour deck" />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Rating" value={1118} delta={24} hint="Best 1120" icon={TrophyIcon} tone="mint" />
        <StatTile label="Accuracy" value="78" unit="%" delta={-3} deltaSuffix="%" hint="Last 50 hands" />
        <StatTile label="Hands" value="1,284" hint="All time" />
        <StatTile label="Reviews due" value={6} delta={0} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="accent" className="flex items-center gap-5">
          <ProgressRing value={78} size={116} glow label="Checkup score">
            <span className="text-[2rem] leading-none font-bold">78</span>
            <span className="text-caption text-muted">score</span>
          </ProgressRing>
          <div>
            <div className="text-heading">Solid — two leaks to fix</div>
            <p className="mt-1 text-caption text-muted">BB defense improved since last time.</p>
          </div>
        </Card>
        <Card className="space-y-3">
          <SectionHeader title="Progress" />
          <ProgressBar value={23} max={60} size="slim" label="Checkup progress" valueText="Hand 23 of 60" />
          <ProgressBar value={86} tone="auto" label="Accuracy" />
          <ProgressBar value={58} tone="auto" size="thick" label="Accuracy" />
          <Sparkline values={RATING.map((d) => d.y)} width={140} label="Rating trend" />
        </Card>
        <Card className="flex flex-col items-start gap-3">
          <SectionHeader title="Streak" />
          <div className="flex items-end gap-6">
            <StreakFlame count={12} size="lg" label="days" />
            <StreakFlame count={4} state="pending" />
            <StreakFlame count={0} />
          </div>
        </Card>
      </div>

      <Card>
        <SectionHeader title="Badges & pills" />
        <div className="flex flex-wrap items-center gap-2">
          <SeverityPill severity="big" />
          <SeverityPill severity="medium" />
          <SeverityPill severity="small" />
          <ResultPill result="correct" />
          <ResultPill result="mixed" />
          <ResultPill result="mistake" />
          <Badge tone="mint" icon={StarIcon}>
            New
          </Badge>
          <Badge variant="solid" tone="success">
            Done
          </Badge>
          <Badge variant="outline" tone="info">
            Info
          </Badge>
          <Badge size="sm">Neutral</Badge>
        </div>
        <Divider className="my-4" />
        <div className="flex flex-wrap gap-3">
          {(['mint', 'success', 'warning', 'danger', 'info', 'neutral'] as const).map((t) => (
            <IconBadge key={t} icon={TargetIcon} tone={t} />
          ))}
          <IconBadge icon={TrophyIcon} tone="mint" solid size="lg" />
          <IconBadge icon={LockIcon} tone="neutral" size="lg" />
        </div>
        <div className="mt-4 grid grid-cols-6 gap-3 sm:grid-cols-12">
          {Object.entries(ICONS).map(([name, Icon]) => (
            <div key={name} title={name} className="flex items-center justify-center rounded-lg bg-surface-2 py-2 text-muted">
              <Icon />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionHeader title="Leak card" />
          <div className="flex items-start gap-4">
            <MiniHandGrid
              className="w-28 shrink-0"
              highlight={['KQs', 'KJs', 'KTs', 'K9s', 'K8s', 'K7s', 'K6s', 'K5s', 'K4s', 'K3s', 'K2s']}
              emphasis={['K5s', 'K3s']}
              label="Suited kings"
            />
            <div className="min-w-0 space-y-2">
              <SeverityPill severity="big" />
              <div className="text-heading">Suited kings · BB defense vs late opens</div>
              <p className="text-caption text-muted">You fold suited kings too often — 3 of 9 correct.</p>
              <div className="flex flex-wrap gap-1.5">
                <HandChip hand="K5s" tone="danger" />
                <HandChip hand="K3s" tone="danger" />
                <HandChip hand="Q9o" showLabel />
                <HandChip hand="77" onClick={() => {}} />
              </div>
            </div>
          </div>
          <Button variant="primary" fullWidth className="mt-4" leadingIcon={<TargetIcon />}>
            Fix it
          </Button>
        </Card>
        <Card>
          <SectionHeader title="Mini grid (large, with labels)" />
          <MiniHandGrid highlight={['AA', 'KK', 'QQ', 'AKs', 'AKo']} tone="mint" label="Premiums" />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionHeader title="Rating" subtitle="Tap a point" />
          <LineChart data={RATING} ariaLabel="Rating over time" valueName="Rating" reference={{ y: 1000, label: 'Start 1000' }} formatX={(x) => `#${x + 1}`} />
        </Card>
        <Card>
          <SectionHeader title="Accuracy by spot" />
          <BarChart
            ariaLabel="Accuracy by spot type, this week vs last week"
            series={[{ label: 'This week' }, { label: 'Last week', tone: 'context' }]}
            data={SPOTS}
            max={100}
            format={(v) => `${Math.round(v)}%`}
          />
        </Card>
        <Card>
          <SectionHeader title="Bars, horizontal" />
          <BarChart
            orientation="horizontal"
            ariaLabel="Accuracy by spot type"
            series={[{ label: 'This week' }, { label: 'Last week', tone: 'context' }]}
            data={SPOTS}
            max={100}
            format={(v) => `${Math.round(v)}%`}
          />
        </Card>
        <Card>
          <SectionHeader title="Empty chart" />
          <LineChart data={[]} ariaLabel="Rating" empty={{ title: 'No checkups yet', text: 'Take your first checkup to see your leaks.', icon: ClipboardIcon }} height={180} />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionHeader title="December 2026" />
          <MonthHeatmap
            year={2026}
            month={11}
            today="2026-12-21"
            values={{ '2026-12-01': 10, '2026-12-02': 4, '2026-12-05': 22, '2026-12-08': 10, '2026-12-09': 30, '2026-12-14': 12, '2026-12-19': 10, '2026-12-20': 40, '2026-12-21': 10 }}
            completed={['2026-12-01', '2026-12-08', '2026-12-19', '2026-12-20', '2026-12-21']}
          />
        </Card>
        <Card padding="sm">
          <ListRow icon={BoltIcon} title="Daily Drill" subtitle="10 hands · 3 min" trailing={<Badge tone="warning">Not done</Badge>} href="#" />
          <ListRow icon={RepeatIcon} iconTone="info" title="Reviews due" subtitle="6 cards" trailing={<Badge>6</Badge>} onClick={() => {}} />
          <ListRow icon={CalendarIcon} iconTone="neutral" title="Last checkup" subtitle="24 days ago" />
          <Divider className="my-2" />
          <div className="space-y-2 p-2">
            <Skeleton className="h-16" />
            <SkeletonText />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="relative overflow-hidden">
          <Celebration playKey={party} />
          <EmptyState
            icon={TrophyIcon}
            title="Drill complete — 8/10"
            text="BB defense improving."
            action={
              <Button variant="primary" onClick={() => setParty((p) => p + 1)}>
                Celebrate again
              </Button>
            }
          />
        </Card>
        <Card className="space-y-3">
          <SectionHeader title="Answer feedback" />
          <ResultFeedback result={result} trigger={tick} className="rounded-tile">
            <div className="flex items-center justify-between rounded-tile border border-line bg-surface-2 p-4">
              <span className="text-heading">K5s · BB vs BTN</span>
              {result && <ResultPill result={result} />}
            </div>
          </ResultFeedback>
          <div className="flex gap-2">
            {(['correct', 'mixed', 'mistake'] as const).map((r) => (
              <Button
                key={r}
                size="sm"
                onClick={() => {
                  setResult(r);
                  setTick((t) => t + 1);
                }}
              >
                {r}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSheet(true)}>
              Open sheet
            </Button>
          </div>
        </Card>
      </div>

      {sheet && (
        <Sheet
          title="Suited kings"
          eyebrow="Leak"
          subtitle="BB defense vs late opens"
          onClose={() => setSheet(false)}
          footer={
            <Button variant="primary" fullWidth onClick={() => setSheet(false)}>
              Drill this leak
            </Button>
          }
        >
          <p className="text-body text-muted">Sheets now trap focus, lock page scroll and return focus to the opener when closed.</p>
        </Sheet>
      )}
    </div>
  );
}
