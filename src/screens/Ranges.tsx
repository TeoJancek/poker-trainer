import { useMemo, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { FrequencyBar, RangeGrid, RangeLegend } from '../components/RangeGrid';
import { Chip, LinkButton, Panel } from '../components/ui';
import { explain, handName } from '../poker/explain';
import { ALL_HANDS, type HandClass } from '../poker/cards';
import { getRange, rangeSummary } from '../poker/ranges';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOTS, SPOT_TYPE_LABELS, getSpot, type Spot, type SpotType } from '../poker/spots';
import { href, navigate, useRoute } from '../router';
import type { Position } from '../poker/positions';

const heroesFor = (type: SpotType): Position[] => [...new Set(SPOTS.filter((s) => s.type === type).map((s) => s.hero))];
const scenariosFor = (type: SpotType, hero: Position): Spot[] => SPOTS.filter((s) => s.type === type && s.hero === hero);

/** Keep as much of the current selection as possible when switching type or seat. */
function findSpot(type: SpotType, hero?: Position, others: readonly Position[] = []): Spot {
  const candidates = SPOTS.filter((s) => s.type === type);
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
};

/** Chip text: just the villain's seat for heads-up spots, else the scenario ("UTG open + HJ call"). */
const HEADS_UP: SpotType[] = ['vsOpen', 'bbDefense', 'vs3bet', 'vs4bet'];
const scenarioText = (spot: Spot) => (HEADS_UP.includes(spot.type) ? spot.villain : spot.scenario.replace(/^vs /, ''));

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
  const scenarios = scenariosFor(spot.type, spot.hero);

  return (
    <div>
      <PageHeader title="Range viewer" subtitle="Study mode — tap any hand to see its strategy." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:order-2">
          <Panel className="space-y-4">
            {[
              { title: 'Core spots', types: CORE_SPOT_TYPES },
              { title: 'Advanced spots', types: ADVANCED_SPOT_TYPES },
            ].map((group) => (
              <div key={group.title}>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{group.title}</div>
                <div className="flex flex-wrap gap-2">
                  {group.types.map((t) => (
                    <Chip key={t} active={t === spot.type} onClick={() => go(findSpot(t, spot.hero, spot.others))}>
                      {SPOT_TYPE_LABELS[t]}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Your position</div>
              <div className="flex flex-wrap gap-2">
                {heroesFor(spot.type).map((p) => (
                  <Chip key={p} active={p === spot.hero} onClick={() => go(findSpot(spot.type, p, spot.others))}>
                    {p}
                  </Chip>
                ))}
              </div>
            </div>
            {scenarios.length > 1 && (
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{SCENARIO_LABEL[spot.type] ?? 'Scenario'}</div>
                <div className="flex flex-wrap gap-2">
                  {scenarios.map((s) => (
                    <Chip key={s.id} active={s.id === spot.id} onClick={() => go(s)}>
                      {scenarioText(s)}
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
