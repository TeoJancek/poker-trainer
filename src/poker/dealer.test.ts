import { describe, expect, it } from 'vitest';
import { closeness, deal, dealHand, handWeights } from './dealer';
import { getRange } from './ranges';
import { SPOTS, getSpot } from './spots';
import { seededRandom } from './testUtils';

describe('dealer', () => {
  const utg = getSpot('RFI:UTG')!;

  it('realistic mode weights hands by combos', () => {
    const w = handWeights(utg, 'realistic');
    expect(w.get('AA')).toBe(6);
    expect(w.get('AKs')).toBe(4);
    expect(w.get('72o')).toBe(12);
  });

  it('marks mixed hands as close and obvious hands as not', () => {
    expect(closeness(utg, '44')).toBe(1); // 75% raise
    expect(closeness(utg, 'AA')).toBeLessThan(0.1);
    expect(closeness(utg, '72o')).toBeLessThan(0.1);
  });

  it('close mode deals borderline hands much more often', () => {
    const random = seededRandom(42);
    let close = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) if (closeness(utg, dealHand(utg, 'close', random).hand) >= 0.6) close++;
    expect(close / n).toBeGreaterThan(0.6);
  });

  it('only deals opened hands in vs-3-bet spots', () => {
    const spot = getSpot('vs3bet:UTG:BB')!;
    const open = getRange('RFI:UTG');
    const random = seededRandom(7);
    for (let i = 0; i < 500; i++) {
      const d = dealHand(spot, 'realistic', random);
      expect(open[d.hand].raise).toBeGreaterThan(0);
    }
  });

  it('only deals 3-bet hands vs a 4-bet', () => {
    const spot = getSpot('vs4bet:BTN:CO')!;
    const threeBets = getRange('vsOpen:BTN:CO');
    const random = seededRandom(11);
    for (let i = 0; i < 300; i++) expect(threeBets[dealHand(spot, 'close', random).hand].raise).toBeGreaterThan(0);
  });

  it('picks spot types evenly, not by how many spots each type has', () => {
    const random = seededRandom(5);
    const counts = new Map<string, number>();
    for (let i = 0; i < 4500; i++) {
      const t = deal(SPOTS, 'realistic', random).spot.type;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    for (const n of counts.values()) expect(n).toBeGreaterThan(350);
  });

  it('deals from the given spots only', () => {
    const subset = SPOTS.filter((s) => s.type === 'bbDefense');
    const random = seededRandom(3);
    for (let i = 0; i < 100; i++) expect(deal(subset, 'close', random).spot.type).toBe('bbDefense');
  });
});
