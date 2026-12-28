import { useMemo, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { FrequencyBar, RangeGrid, RangeLegend } from '../components/RangeGrid';
import { Card, Chip, HandChip, LinkButton, SectionHeader, BoltIcon } from '../design';
import { explain, handName } from '../poker/explain';
import { ALL_HANDS, type HandClass } from '../poker/cards';
import { getRange, rangeSummary } from '../poker/ranges';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPE_LABELS, getSpot, spotTypesAt, spotsAt, type Spot, type SpotType } from '../poker/spots';
import { updateSettings, useSettings } from '../state/store';
import { StackPicker } from '../components/StackPicker';
import { href, navigate, useRoute } from '../router';
import { ACTION_COLORS } from '../components/theme';
import type { Position } from '../poker/positions';

const heroesFor = (stack: Depth, type: SpotType): Position[] => [...new Set(spotsAt(stack).filter((s) => s.type === type).map((s) => s.hero))];
const scenariosFor = (stack: Depth, type: SpotType, hero: Position): Spot[] => spotsAt(stack).filter((s) => s.type === type && s.hero === hero);

/** Keep as much of the current selection as possible when switching depth, type or seat. */
function findSpot(stack: Depth, type: SpotType, hero?: Position, others: readonly Position[] = []): Spot {
  const ofType = spotsAt(stack).filter((s) => s.type === type);
  // Not every type exists at every depth.
  const candidates = ofType.length ? ofType : spotsAt(stack);
  const key = others.join('+');
  return (
    candidates.find((s) => s.hero === hero && s.others.join('+') === key) ??
    candidates.find((s) => s.hero === hero && s.others[0] === others[0]) ??
    candidates.find((s) => s.hero === hero) ??
    candidates[0]
  );
}

const SCENARIO_LABEL: Partial<Record<SpotType, string>> = {
  vsOpen: 'Opener',
  bbDefense: 'Opener',
  vs3bet: '3-bettor',
  vs4bet: '4-bettor',
  vsLimp: 'Limpers',
  bbVsLimp: 'Limpers',
  squeeze: 'Open + caller',
  cold4bet: 'Open + 3-bet',
  vsAllin: 'All-in from',
};

/** Chip text: just the villain's seat for heads-up spots, else the scenario ("UTG open + HJ call"). */
const HEADS_UP: SpotType[] = ['vsOpen', 'bbDefense', 'vs3bet', 'vs4bet'];
const scenarioText = (spot: Spot) =>
  spot.type === 'vsAllin' ? `${spot.villain}${spot.heroActed ? ' over your raise' : ''}` : (HEADS_UP.includes(spot.type) ? spot.villain : spot.scenario.replace(/^vs /, ''));

export function RangesScreen() {
  const { params } = useRoute();
  const { train } = useSettings();
  const spot = getSpot(params.get('spot') ?? '') ?? spotsAt(train.stack)[0];
  const { stack } = spot;
  const paramHand = params.get('hand');
  const [selected, setSelected] = useState<HandClass>(paramHand && ALL_HANDS.includes(paramHand) ? paramHand : 'AKo');
  const range = getRange(spot.id);
  const summary = useMemo(() => rangeSummary(spot.id), [spot.id]);

  const go = (s: Spot) => navigate('/ranges', { spot: s.id, hand: selected });
  const scenarios = scenariosFor(stack, spot.type, spot.hero);
  const pickStack = (next: Depth) => {
    updateSettings({ train: { ...train, stack: next } });
    go(findSpot(next, spot.type, spot.hero, spot.others));
  };
  const groups =
    stack === DEFAULT_DEPTH
      ? [
          { title: 'Core spots', types: CORE_SPOT_TYPES },
          { title: 'Advanced spots', types: ADVANCED_SPOT_TYPES },
        ]
      : [{ title: 'Spots', types: spotTypesAt(stack) }];

  return (
    <div>
      <PageHeader title="Range viewer" eyebrow="Study" subtitle="Tap any hand to see its strategy and why." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:order-2">
          <Card className="space-y-4">
            <div>
              <SectionHeader title="Stack" className="mb-2" as="h3" />
              <StackPicker value={stack} onChange={pickStack} />
            </div>
            {groups.map((group) => (
              <div key={group.title}>
                <SectionHeader title={group.title} className="mb-2" as="h3" />
                <div className="flex flex-wrap gap-2">
                  {group.types.map((t) => (
                    <Chip key={t} selected={t === spot.type} onClick={() => go(findSpot(stack, t, spot.hero, spot.others))}>
                      {SPOT_TYPE_LABELS[t]}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <SectionHeader title="Your position" className="mb-2" as="h3" />
              <div className="flex flex-wrap gap-2">
                {heroesFor(stack, spot.type).map((p) => (
                  <Chip key={p} selected={p === spot.hero} onClick={() => go(findSpot(stack, spot.type, p, spot.others))}>
                    {p}
                  </Chip>
                ))}
              </div>
            </div>
            {scenarios.length > 1 && (
              <div>
                <SectionHeader title={SCENARIO_LABEL[spot.type] ?? 'Scenario'} className="mb-2" as="h3" />
                <div className="flex flex-wrap gap-2">
                  {scenarios.map((s) => (
                    <Chip key={s.id} selected={s.id === spot.id} onClick={() => go(s)}>
                      {scenarioText(s)}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title={spot.title} subtitle="Share of all 1,326 combos" className="mb-2.5" as="h3" />
            <div className={spot.actions.length % 2 === 0 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-3 gap-2'}>
              {spot.actions.map((a) => (
                <div key={a.kind} className="rounded-tile border border-line bg-surface-2 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-caption text-muted">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{
                        background: a.kind === 'fold' ? '#5d6762' : ACTION_COLORS[a.kind],
                      }}
                    />
                    <span className="truncate">{a.label}</span>
                  </div>
                  <div className="num mt-0.5 text-lg font-bold">{summary[a.kind].toFixed(1)}%</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="animate-fade-in" key={`${spot.id}-${selected}`} aria-label={`${handName(selected)} strategy`}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-heading">{handName(selected)}</div>
                <div className="text-caption text-muted">{spot.title}</div>
              </div>
              <HandChip hand={selected} size="md" />
            </div>
            <div className="mt-4">
              <FrequencyBar spot={spot} freqs={range[selected]} />
            </div>
            <p className="mt-3 text-body text-ink/90">{explain(spot, selected, range[selected])}</p>
            <LinkButton href={href('/train', { spot: spot.id })} variant="primary" fullWidth className="mt-4" leadingIcon={<BoltIcon />}>
              Drill this spot
            </LinkButton>
          </Card>
        </div>

        <Card className="lg:order-1">
          <RangeGrid range={range} selected={selected} onSelect={setSelected} />
          <RangeLegend spot={spot} className="mt-4" />
        </Card>
      </div>
    </div>
  );
}
