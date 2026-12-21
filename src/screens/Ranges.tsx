import { useMemo, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { FrequencyBar, RangeGrid, RangeLegend } from '../components/RangeGrid';
import { Chip, LinkButton, Panel, Segmented } from '../components/ui';
import { explain, handName } from '../poker/explain';
import { ALL_HANDS, type HandClass } from '../poker/cards';
import { getRange, rangeSummary } from '../poker/ranges';
import { SPOTS, SPOT_TYPES, SPOT_TYPE_LABELS, getSpot, type Spot, type SpotType } from '../poker/spots';
import { href, navigate, useRoute } from '../router';
import type { Position } from '../poker/positions';

const heroesFor = (type: SpotType): Position[] => [...new Set(SPOTS.filter((s) => s.type === type).map((s) => s.hero))];
const villainsFor = (type: SpotType, hero: Position): Position[] =>
  SPOTS.filter((s) => s.type === type && s.hero === hero && s.villain).map((s) => s.villain!);

function findSpot(type: SpotType, hero?: Position, villain?: Position): Spot {
  const candidates = SPOTS.filter((s) => s.type === type);
  return (
    candidates.find((s) => s.hero === hero && s.villain === villain) ??
    candidates.find((s) => s.hero === hero) ??
    candidates[0]
  );
}

export function RangesScreen() {
  const { params } = useRoute();
  const spot = getSpot(params.get('spot') ?? '') ?? SPOTS[0];
  const paramHand = params.get('hand');
  const [selected, setSelected] = useState<HandClass>(
    paramHand && ALL_HANDS.includes(paramHand) ? paramHand : 'AKo',
  );
  const range = getRange(spot.id);
  const summary = useMemo(() => rangeSummary(spot.id), [spot.id]);

  const go = (s: Spot) => navigate('/ranges', { spot: s.id, hand: selected });
  const villainLabel = spot.type === 'vs3bet' ? '3-bettor' : 'Opener';

  return (
    <div>
      <PageHeader title="Range viewer" subtitle="Study mode — tap any hand to see its strategy." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:order-2">
          <Panel className="space-y-4">
            <Segmented
              value={spot.type}
              options={SPOT_TYPES.map((t) => ({ value: t, label: SPOT_TYPE_LABELS[t] }))}
              onChange={(t) => go(findSpot(t, spot.hero, spot.villain))}
            />
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Your position</div>
              <div className="flex flex-wrap gap-2">
                {heroesFor(spot.type).map((p) => (
                  <Chip key={p} active={p === spot.hero} onClick={() => go(findSpot(spot.type, p, spot.villain))}>
                    {p}
                  </Chip>
                ))}
              </div>
            </div>
            {spot.villain && (
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{villainLabel}</div>
                <div className="flex flex-wrap gap-2">
                  {villainsFor(spot.type, spot.hero).map((p) => (
                    <Chip key={p} active={p === spot.villain} onClick={() => go(findSpot(spot.type, spot.hero, p))}>
                      {p}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel>
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{spot.title}</div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {spot.actions.map((a) => (
                <span key={a.kind}>
                  <span className="text-muted">{a.label}</span>{' '}
                  <span className="font-bold tabular-nums">{summary[a.kind].toFixed(1)}%</span>
                </span>
              ))}
              <span className="text-faint">of all hands</span>
            </div>
          </Panel>

          <Panel className="animate-fade" key={`${spot.id}-${selected}`}>
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-lg font-bold">{handName(selected)}</div>
              <div className="text-sm font-semibold text-muted">{selected}</div>
            </div>
            <div className="mt-3">
              <FrequencyBar spot={spot} freqs={range[selected]} />
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-ink/90">{explain(spot, selected, range[selected])}</p>
            <LinkButton href={href('/train', { spot: spot.id })} variant="primary" className="mt-4 h-12 w-full">
              Drill this spot
            </LinkButton>
          </Panel>
        </div>

        <Panel className="lg:order-1">
          <RangeGrid range={range} selected={selected} onSelect={setSelected} />
          <RangeLegend spot={spot} className="mt-4" />
        </Panel>
      </div>
    </div>
  );
}
