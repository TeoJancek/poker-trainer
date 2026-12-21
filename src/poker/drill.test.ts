import { describe, expect, it } from 'vitest';
import { deal } from './dealer';
import { drillFromParams, drillToParams, spotsForDrill } from './drill';
import { SPOTS, SPOT_TYPES } from './spots';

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

describe('drill URL params', () => {
  it('round-trips spots, positions, hands and label', () => {
    const drill = { spotTypes: ['bbDefense' as const], positions: ['BB' as const], hands: ['K5s', 'K4s'], label: 'Fix: suited kings' };
    expect(drillFromParams(new URLSearchParams(drillToParams(drill)))).toEqual(drill);
    const spots = { spotTypes: [...SPOT_TYPES], positions: [], spotIds: ['vsOpen:BTN:CO', 'squeeze:BTN:HJ+CO'] };
    expect(drillFromParams(new URLSearchParams(drillToParams(spots)))).toEqual(spots);
  });

  it('keeps the old ?type= and ?spot= links working', () => {
    expect(drillFromParams(new URLSearchParams('type=RFI'))).toEqual({ spotTypes: ['RFI'], positions: [] });
    expect(drillFromParams(new URLSearchParams('spot=squeeze:BTN:HJ CO'))?.spotIds).toEqual(['squeeze:BTN:HJ+CO']);
    expect(drillFromParams(new URLSearchParams('hands=AA'))).toBeUndefined();
  });

  it('deals only the requested hands (and skips spots that cannot deal them)', () => {
    const spots = spotsForDrill({ spotTypes: ['vs3bet', 'RFI'], positions: [] });
    for (let i = 0; i < 40; i++) expect(['72o', 'K5s']).toContain(deal(spots, 'realistic', Math.random, { hands: ['72o', 'K5s'] }).hand);
  });
});
