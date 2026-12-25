import { describe, expect, it } from 'vitest';
import type { CardId } from '../engine/types';
import { seededRng } from './random';
import { preflopRange } from './ranges';
import { readHand } from './reading';
import { parseScenario } from './scenario';
import type { RangeArrays } from './strength';
import type { PostflopGroup } from './types';
import { defenceFrequency, playLine } from './villain';

const play = (id: string) => {
  const s = parseScenario(`pf1:${id}`)!;
  return { ...playLine(s.matchup, s.role, s.board, s.line, s.hole, seededRng(1)), board: s.board, hole: s.hole };
};
const total = (r: RangeArrays) => r.weight.reduce((a, b) => a + b, 0);
/** Share of a range that is one of these hand groups. */
const share = (r: RangeArrays, board: CardId[], ...groups: PostflopGroup[]) => {
  let sum = 0;
  for (let i = 0; i < r.n; i++) if (r.weight[i] > 0 && groups.includes(readHand([r.a[i], r.b[i]], board).group)) sum += r.weight[i];
  return sum / total(r);
};

describe('narrowing ranges', () => {
  it('calls drop the hands that missed, checks to the raiser drop nothing', () => {
    const before = play('turn:BTNvBB:pfr:AhKd:Qs7h2c9d:x-x/x');
    const after = play('turn:BTNvBB:pfr:AhKd:Qs7h2c9d:x-b75-c/x');
    expect(share(after.villain, after.board, 'air')).toBeLessThan(share(before.villain, before.board, 'air') * 0.7);
    const checked = play('cbet:BTNvBB:pfr:AhKd:Qs7h2c:x').villain;
    const preflop = preflopRange('BTNvBB', 'caller', parseScenario('pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:x')!.board.concat(parseScenario('pf1:cbet:BTNvBB:pfr:AhKd:Qs7h2c:x')!.hole));
    expect(total(checked)).toBeCloseTo(preflop.reduce((sum, c) => sum + c.weight, 0), 8);
  });

  it('bigger bets mean stronger or weaker hands, fewer medium ones', () => {
    const small = play('river:BTNvBB:caller:9s8s:Qs9d4h2cKd:x-b33-c/x-x/x-b33');
    const big = play('river:BTNvBB:caller:9s8s:Qs9d4h2cKd:x-b33-c/x-x/x-b100');
    expect(share(big.villain, big.board, 'weakPair')).toBeLessThan(share(small.villain, small.board, 'weakPair'));
    expect(share(big.villain, big.board, 'monster')).toBeGreaterThan(share(small.villain, small.board, 'monster'));
    expect(share(big.villain, big.board, 'air')).toBeGreaterThan(0.08); // still some bluffs
  });

  it('three barrels leave a stronger range than one', () => {
    const one = play('river:BTNvBB:caller:QhTd:Qs8h4h2c9d:x-b50-c/x-x/x-b75');
    const three = play('river:BTNvBB:caller:QhTd:Qs8h4h2c9d:x-b50-c/x-b75-c/x-b75');
    expect(share(three.villain, three.board, 'monster', 'overpair')).toBeGreaterThan(share(one.villain, one.board, 'monster', 'overpair'));
  });

  it('never empties a range and never gives villain hero’s cards', () => {
    for (const id of ['river:COvBTN:caller:AhKd:Kh7h7c7sAd:b100-raise-c/b100-c/b100', 'river:BTNvBB:pfr:AhAd:AsAcKs2d3h:x-b100-c/x-b100-c/x', 'river:COvBB:caller:2s2d:2h2cAsKsQs:x-b33-c/x-x/']) {
      const { hero, villain, hole } = play(id);
      expect(total(hero), id).toBeGreaterThan(0);
      expect(total(villain), id).toBeGreaterThan(0);
      for (let i = 0; i < villain.n; i++) if (villain.weight[i] > 0) expect(hole.includes(villain.a[i]) || hole.includes(villain.b[i]), id).toBe(false);
    }
  });

  it('defends less against bigger bets and with a weaker range', () => {
    const place = { street: 'river', wetness: 'dry' } as const;
    expect(defenceFrequency(place, 1, 1, 0.5)).toBeLessThan(0.5);
    expect(defenceFrequency(place, 1, 1, 0.5)).toBeLessThan(defenceFrequency(place, 0.33, 1, 0.5));
    expect(defenceFrequency(place, 1, 1, 0.4)).toBeLessThan(defenceFrequency(place, 1, 1, 0.5));
  });
});
