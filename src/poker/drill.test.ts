import { describe, expect, it } from 'vitest';
import { drillFromParams, spotsForDrill } from './drill';
import { SPOTS } from './spots';

describe('drills', () => {
  it('filters by type and hero position', () => {
    const spots = spotsForDrill({ spotTypes: ['vsOpen'], positions: ['BTN'] });
    expect(spots.map((s) => s.id).sort()).toEqual(['vsOpen:BTN:CO', 'vsOpen:BTN:HJ', 'vsOpen:BTN:UTG']);
  });

  it('falls back when the position filter leaves nothing', () => {
    expect(spotsForDrill({ spotTypes: ['RFI'], positions: ['BB'] })).toHaveLength(5);
  });

  it('parses URL params', () => {
    expect(drillFromParams(new URLSearchParams('spot=squeeze:BTN:HJ+CO'))?.spotIds).toEqual(['squeeze:BTN:HJ+CO']);
    expect(spotsForDrill(drillFromParams(new URLSearchParams('type=mixed'))!)).toHaveLength(SPOTS.length);
    expect(drillFromParams(new URLSearchParams('type=vsLimp'))?.spotTypes).toEqual(['vsLimp']);
    expect(drillFromParams(new URLSearchParams(''))).toBeUndefined();
    expect(drillFromParams(new URLSearchParams('type=nope'))).toBeUndefined();
  });
});
