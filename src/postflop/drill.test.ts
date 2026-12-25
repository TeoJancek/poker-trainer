import { describe, expect, it } from 'vitest';
import { POSTFLOP_DRILL_DESCRIPTIONS, POSTFLOP_DRILL_LABELS, dealScenario, postflopDrillFromParams, postflopDrillLabel, postflopDrillToParams } from './drill';
import { seededRng } from './random';
import { readHand } from './reading';
import { isScenarioId, parseScenario, situationOf } from './scenario';
import { MATCHUPS, POSTFLOP_DRILLS, POSTFLOP_GROUPS, type PostflopDrillConfig } from './types';

const everything: PostflopDrillConfig = { drills: [], matchups: [] };
const deal = (config: PostflopDrillConfig, n: number, seed = 1) => {
  const random = seededRng(seed);
  return Array.from({ length: n }, () => dealScenario(config, random)).map((id) => {
    const scenario = parseScenario(id)!;
    return { id, scenario, situation: situationOf(scenario), hand: readHand(scenario.hole, scenario.board) };
  });
};

describe('dealScenario', () => {
  const dealt = deal(everything, 300);

  it('deals valid questions of every kind', () => {
    expect(dealt.every(({ id }) => isScenarioId(id))).toBe(true);
    expect(new Set(dealt.map(({ id }) => id)).size).toBeGreaterThan(295);
    const share = (test: (d: (typeof dealt)[number]) => boolean) => dealt.filter(test).length / dealt.length;
    for (const drill of POSTFLOP_DRILLS) expect(share((d) => d.scenario.drill === drill), drill).toBeGreaterThan(0.17);
    for (const matchup of MATCHUPS) expect(share((d) => d.scenario.matchup === matchup), matchup).toBeGreaterThan(0.25);
    expect(share((d) => d.scenario.role === 'pfr')).toBeGreaterThan(0.4);
    expect(share((d) => d.scenario.role === 'caller')).toBeGreaterThan(0.4);
    expect(share((d) => d.situation.toCall > 0)).toBeGreaterThan(0.4);
    expect(share((d) => d.situation.toCall === 0)).toBeGreaterThan(0.4);
    for (const group of POSTFLOP_GROUPS) expect(share((d) => d.hand.group === group), group).toBeGreaterThan(0.01);
    expect(share((d) => d.hand.group === 'air')).toBeLessThan(0.35);
  });

  it('deals lines that make sense', () => {
    for (const { id, scenario, situation } of dealt) {
      if (scenario.drill === 'cbet') expect(scenario.line, id).toEqual([situation.heroInPosition ? ['check'] : []]);
      if (scenario.drill === 'vsCbet') expect(['b33', 'b50', 'b75', 'b100'], id).toContain(scenario.line[0].at(-1));
    }
    const later = dealt.filter((d) => d.scenario.board.length > 3);
    const checked = later.filter((d) => d.scenario.line.slice(0, -1).some((l) => l.join() === 'check,check')).length / later.length;
    expect(checked).toBeGreaterThan(0.2);
    expect(checked).toBeLessThan(0.8);
  });

  it('honours the filters', () => {
    const filters: Partial<PostflopDrillConfig>[] = [
      { drills: ['river'], facingBet: true },
      { drills: ['turn'], roles: ['caller'], facingBet: false },
      { drills: ['turn', 'river'], roles: ['pfr'], facingBet: true, matchups: ['COvBTN'] },
      { roles: ['pfr'], groups: ['overpair'] },
      { facingBet: true, groups: ['strongDraw', 'weakDraw'] },
      { drills: ['vsCbet'], groups: ['overpair'], matchups: ['BTNvBB'] },
      { drills: ['river'], groups: ['monster'], facingBet: false },
      { drills: ['cbet'], groups: ['air'] },
    ];
    for (const filter of filters) {
      for (const { id, scenario, situation, hand } of deal({ ...everything, ...filter }, 12, 5)) {
        if (filter.drills) expect(filter.drills, id).toContain(scenario.drill);
        if (filter.matchups) expect(filter.matchups, id).toContain(scenario.matchup);
        if (filter.roles) expect(filter.roles, id).toContain(scenario.role);
        if (filter.groups) expect(filter.groups, id).toContain(hand.group);
        if (filter.facingBet !== undefined) expect(situation.toCall > 0, id).toBe(filter.facingBet);
      }
    }
  });

  it('still deals when filters contradict each other or the random source is broken', () => {
    for (const config of [
      { ...everything, drills: ['cbet'], facingBet: true },
      { ...everything, drills: ['vsCbet'], roles: ['pfr'] },
      { ...everything, drills: ['river'], groups: ['strongDraw'] },
    ] satisfies PostflopDrillConfig[]) {
      const [{ id, scenario }] = deal(config, 1);
      expect(isScenarioId(id)).toBe(true);
      expect(config.drills).toContain(scenario.drill);
    }
    for (const drill of POSTFLOP_DRILLS)
      for (const matchup of MATCHUPS)
        for (const value of [0, 0.5, 0.999999]) expect(isScenarioId(dealScenario({ drills: [drill], matchups: [matchup] }, () => value)), `${drill} ${matchup} ${value}`).toBe(true);
  });
});

describe('links', () => {
  it('round-trips', () => {
    const configs: PostflopDrillConfig[] = [
      everything,
      { drills: ['turn', 'river'], matchups: ['COvBTN'], roles: ['pfr'], groups: ['air', 'topPair'].sort() as PostflopDrillConfig['groups'], facingBet: false, label: 'Fix: River bets' },
      { drills: ['vsCbet'], matchups: [], facingBet: true },
    ];
    for (const config of configs) {
      const back = postflopDrillFromParams(new URLSearchParams(postflopDrillToParams(config)));
      expect({ ...back, groups: back.groups?.slice().sort() }).toEqual({ ...config, groups: config.groups?.slice().sort() });
    }
  });

  it('ignores junk in hand-typed links', () => {
    expect(postflopDrillFromParams(new URLSearchParams('drills=River, nope&matchups=UTGvBB&roles=dealer&groups=&facing=yes&label=%20'))).toEqual({ drills: ['river'], matchups: [] });
    expect(postflopDrillFromParams(new URLSearchParams(''))).toEqual(everything);
  });

  it('has labels', () => {
    expect(postflopDrillLabel(everything)).toBe('Mixed');
    expect(postflopDrillLabel({ ...everything, drills: ['cbet'] })).toBe('C-bet');
    expect(postflopDrillLabel({ ...everything, drills: ['turn', 'river'] })).toBe('Turn + River');
    expect(postflopDrillLabel({ ...everything, label: 'Fix: River bets' })).toBe('Fix: River bets');
    for (const drill of POSTFLOP_DRILLS) expect(POSTFLOP_DRILL_LABELS[drill] && POSTFLOP_DRILL_DESCRIPTIONS[drill]).toBeTruthy();
  });
});
