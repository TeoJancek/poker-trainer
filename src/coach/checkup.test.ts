import { describe, expect, it } from 'vitest';
import { classify } from '../poker/cards';
import { getRange } from '../poker/ranges';
import { SPOTS, getSpot, type SpotType } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import {
  answerCheckupRun,
  checkupCandidates,
  checkupSpotTypes,
  createCheckupRun,
  currentCheckupItem,
  isCheckupCandidate,
  isCheckupComplete,
} from './checkup';
import { handGroup } from './handGroups';
import { HAND_GROUPS, type CheckupKind, type CheckupRun, type CheckupScope } from './types';

const spot = (id: string) => {
  const s = getSpot(id);
  if (!s) throw new Error(`no spot ${id}`);
  return s;
};

const RUNS: [CheckupKind, CheckupScope][] = [
  ['full', 'core'],
  ['quick', 'core'],
  ['full', 'all'],
  ['quick', 'all'],
];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function countBy<T>(items: readonly T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return m;
}

const typeOf = (id: string): SpotType => spot(id).type;

describe('createCheckupRun', () => {
  it('deals 60 hands for a full checkup and 30 for a quick one', () => {
    for (const scope of ['core', 'all'] as const) {
      expect(createCheckupRun('full', scope, seededRandom(1), 0).items).toHaveLength(60);
      expect(createCheckupRun('quick', scope, seededRandom(1), 0).items).toHaveLength(30);
    }
  });

  it('starts empty with the given id and time', () => {
    const run = createCheckupRun('quick', 'core', seededRandom(3), 1234, 'abc');
    expect(run).toMatchObject({ id: 'abc', kind: 'quick', scope: 'core', answers: [], startedAt: 1234, updatedAt: 1234 });
  });

  it('splits the hands evenly across the scope’s spot types (±1)', () => {
    for (const [kind, scope] of RUNS) {
      for (const seed of SEEDS) {
        const run = createCheckupRun(kind, scope, seededRandom(seed), 0);
        const types = checkupSpotTypes(scope);
        const counts = countBy(run.items, (i) => typeOf(i.spotId));
        expect([...counts.keys()].sort()).toEqual([...types].sort());
        const n = run.items.length;
        for (const t of types) {
          const c = counts.get(t) ?? 0;
          expect(c).toBeGreaterThanOrEqual(Math.floor(n / types.length));
          expect(c).toBeLessThanOrEqual(Math.ceil(n / types.length));
        }
      }
    }
  });

  it('spreads each spot type evenly across hero positions and their spots', () => {
    for (const seed of SEEDS) {
      const run = createCheckupRun('full', 'core', seededRandom(seed), 0);
      // 15 hands per core type. RFI: 5 positions → 3 each. BB Defense: 5 spots → 3 each.
      const rfi = countBy(
        run.items.filter((i) => typeOf(i.spotId) === 'RFI'),
        (i) => spot(i.spotId).hero,
      );
      expect([...rfi.values()]).toEqual([3, 3, 3, 3, 3]);
      const bb = countBy(
        run.items.filter((i) => typeOf(i.spotId) === 'bbDefense'),
        (i) => i.spotId,
      );
      expect([...bb.values()].sort()).toEqual([3, 3, 3, 3, 3]);
      // vs Open: heroes HJ, CO, BTN, SB → 3 or 4 each.
      for (const type of ['vsOpen', 'vs3bet'] as const) {
        const ofType = run.items.filter((i) => typeOf(i.spotId) === type);
        const byHero = countBy(ofType, (i) => spot(i.spotId).hero);
        const heroes = new Set(SPOTS.filter((s) => s.type === type).map((s) => s.hero));
        expect(byHero.size).toBe(heroes.size);
        const values = [...byHero.values()];
        expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
        // Within a hero position, its spots differ by at most one hand.
        for (const hero of heroes) {
          const spots = SPOTS.filter((s) => s.type === type && s.hero === hero).map((s) => s.id);
          const per = spots.map((id) => ofType.filter((i) => i.spotId === id).length);
          expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('never deals trivial hands (AA or 72o UTG) and only deals candidates', () => {
    expect(isCheckupCandidate(spot('RFI:UTG'), 'AA')).toBe(false);
    expect(isCheckupCandidate(spot('RFI:UTG'), '72o')).toBe(false);
    for (const [kind, scope] of RUNS) {
      for (const seed of SEEDS) {
        const run = createCheckupRun(kind, scope, seededRandom(seed), 0);
        for (const item of run.items) {
          expect(isCheckupCandidate(spot(item.spotId), item.hand)).toBe(true);
          expect(`${item.spotId} ${item.hand}`).not.toBe('RFI:UTG AA');
          expect(`${item.spotId} ${item.hand}`).not.toBe('RFI:UTG 72o');
        }
      }
    }
  });

  it('treats mixed hands and range-edge hands as candidates', () => {
    // 44 is opened 75% UTG (mixed).
    expect(getRange('RFI:UTG')['44'].raise).toBe(75);
    expect(isCheckupCandidate(spot('RFI:UTG'), '44')).toBe(true);
    // 55 is a pure UTG open, but 44 (one cell away) is mixed → near the edge.
    expect(getRange('RFI:UTG')['55'].raise).toBe(100);
    expect(isCheckupCandidate(spot('RFI:UTG'), '55')).toBe(true);
    // Every spot has candidates to deal from.
    for (const s of SPOTS) expect(checkupCandidates(s).length).toBeGreaterThan(5);
  });

  it('has no duplicate spot + hand within a run', () => {
    for (const [kind, scope] of RUNS) {
      for (const seed of SEEDS) {
        const run = createCheckupRun(kind, scope, seededRandom(seed), 0);
        const keys = run.items.map((i) => `${i.spotId}|${i.hand}`);
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });

  it('only deals vs-3-bet hands hero opened and vs-4-bet hands hero 3-bet', () => {
    for (const seed of SEEDS) {
      const run = createCheckupRun('full', 'all', seededRandom(seed), 0);
      for (const item of run.items) {
        const s = spot(item.spotId);
        if (s.type === 'vs3bet') expect(getRange(`RFI:${s.hero}`)[item.hand].raise).toBeGreaterThan(0);
        if (s.type === 'vs4bet') {
          const entry = s.hero === 'BB' ? `bbDefense:BB:${s.villain}` : `vsOpen:${s.hero}:${s.villain}`;
          expect(getRange(entry)[item.hand].raise).toBeGreaterThan(0);
        }
      }
    }
  });

  it('is deterministic for a given random generator', () => {
    const a = createCheckupRun('full', 'all', seededRandom(42), 0, 'x');
    const b = createCheckupRun('full', 'all', seededRandom(42), 0, 'x');
    const c = createCheckupRun('full', 'all', seededRandom(43), 0, 'x');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('spreads hands across every hand group', () => {
    for (const seed of SEEDS) {
      const run = createCheckupRun('full', 'core', seededRandom(seed), 0);
      const groups = countBy(run.items, (i) => handGroup(i.hand));
      expect(groups.size).toBe(HAND_GROUPS.length);
      // Balanced: 60 hands / 9 groups → no group far above the rest.
      expect(Math.max(...groups.values())).toBeLessThanOrEqual(10);
    }
  });

  it('deals matching cards and avoids the same spot twice in a row', () => {
    for (const [kind, scope] of RUNS) {
      for (const seed of SEEDS) {
        const run = createCheckupRun(kind, scope, seededRandom(seed), 0);
        run.items.forEach((item, i) => {
          expect(classify(item.cards[0], item.cards[1])).toBe(item.hand);
          if (i > 0) expect(item.spotId).not.toBe(run.items[i - 1].spotId);
        });
      }
    }
  });
});

describe('checkup run state', () => {
  it('answers hand by hand until complete', () => {
    let run: CheckupRun = createCheckupRun('quick', 'core', seededRandom(9), 0);
    expect(currentCheckupItem(run)).toBe(run.items[0]);
    for (let i = 0; i < run.items.length; i++) {
      expect(isCheckupComplete(run)).toBe(false);
      run = answerCheckupRun(run, { action: 'fold', result: 'mistake', ratingDelta: 0, ts: i }, 100 + i);
    }
    expect(isCheckupComplete(run)).toBe(true);
    expect(currentCheckupItem(run)).toBeUndefined();
    expect(run.updatedAt).toBe(100 + run.items.length - 1);
    // Further answers are ignored.
    expect(answerCheckupRun(run, { action: 'fold', result: 'mistake', ratingDelta: 0, ts: 0 })).toBe(run);
  });
});
