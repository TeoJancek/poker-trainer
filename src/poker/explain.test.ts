import { describe, expect, it } from 'vitest';
import { ALL_HANDS } from './cards';
import { categorize, explain } from './explain';
import { getRange } from './ranges';
import { SPOTS, getSpot } from './spots';

describe('explanations', () => {
  it('categorizes hands', () => {
    expect(categorize('AA')).toBe('premiumPair');
    expect(categorize('A5s')).toBe('suitedWheelAce');
    expect(categorize('76s')).toBe('suitedConnector');
    expect(categorize('KQo')).toBe('offsuitBroadway');
    expect(categorize('72o')).toBe('offsuitOther');
  });

  it('produces a short explanation for every spot and hand', () => {
    for (const spot of SPOTS) {
      const range = getRange(spot.id);
      for (const hand of ALL_HANDS) {
        const text = explain(spot, hand, range[hand]);
        expect(text.length).toBeGreaterThan(40);
        expect(text.split('. ').length).toBeLessThanOrEqual(3);
      }
    }
  });

  it('describes the main action', () => {
    const spot = getSpot('RFI:UTG')!;
    expect(explain(spot, 'AA', getRange(spot.id)['AA'])).toMatch(/clear raise/);
    expect(explain(spot, '72o', getRange(spot.id)['72o'])).toMatch(/clear fold/);
  });
});
