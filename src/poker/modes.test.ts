import { describe, expect, it } from 'vitest';
import { dealHand } from './dealer';
import { spotsForDrill } from './drill';
import { getRange } from './ranges';
import { dealingForMode, drillForMode, TRAINING_MODES, MODE_INFO } from './modes';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOTS } from './spots';
import { seededRandom } from './testUtils';

const custom = { spotTypes: ['squeeze' as const], positions: ['BTN' as const] };

describe('training modes', () => {
  it('Beginner: only RFI and BB defense, pure hands, simple explanations', () => {
    const drill = drillForMode('beginner', custom);
    const spots = spotsForDrill(drill);
    expect(new Set(spots.map((s) => s.type))).toEqual(new Set(['RFI', 'bbDefense']));
    expect(drill.pureOnly).toBe(true);
    expect(drill.simple).toBe(true);
    // every dealt hand has an action at ≥ 85%
    const random = seededRandom(9);
    for (let i = 0; i < 400; i++) {
      const spot = spots[i % spots.length];
      const { hand } = dealHand(spot, dealingForMode('beginner', 'realistic'), random, { pureOnly: true });
      const f = getRange(spot.id)[hand];
      expect(Math.max(...spot.actions.map((a) => f[a.kind])), `${spot.id} ${hand}`).toBeGreaterThanOrEqual(85);
    }
  });

  it('Standard: exactly the v1 spot types, mixed hands allowed', () => {
    const drill = drillForMode('standard', custom);
    expect(new Set(spotsForDrill(drill).map((s) => s.type))).toEqual(new Set(CORE_SPOT_TYPES));
    expect(drill.pureOnly).toBeFalsy();
    expect(dealingForMode('standard', 'realistic')).toBe('realistic');
  });

  it('Advanced: every spot, always weighted to close decisions', () => {
    const drill = drillForMode('advanced', custom);
    expect(spotsForDrill(drill)).toHaveLength(SPOTS.length);
    for (const t of ADVANCED_SPOT_TYPES) expect(drill.spotTypes).toContain(t);
    expect(dealingForMode('advanced', 'realistic')).toBe('close');
  });

  it('Custom: uses the manual selection', () => {
    const spots = spotsForDrill(drillForMode('custom', custom));
    expect(spots.map((s) => s.id).sort()).toEqual(['squeeze:BTN:HJ+CO', 'squeeze:BTN:UTG+CO']);
  });

  it('every mode has a label and a one-line description', () => {
    for (const m of TRAINING_MODES) {
      expect(MODE_INFO[m].label.length).toBeGreaterThan(0);
      expect(MODE_INFO[m].description.length).toBeLessThan(90);
    }
  });
});
