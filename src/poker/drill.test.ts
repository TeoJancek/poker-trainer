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
    const fallback = { spotTypes: ['RFI' as const], positions: [] };
    expect(drillFromParams(new URLSearchParams('spot=vsOpen:BTN:CO'), fallback).spotIds).toEqual(['vsOpen:BTN:CO']);
    expect(spotsForDrill(drillFromParams(new URLSearchParams('type=mixed'), fallback))).toHaveLength(SPOTS.length);
    expect(drillFromParams(new URLSearchParams('type=bbDefense'), fallback).spotTypes).toEqual(['bbDefense']);
    expect(drillFromParams(new URLSearchParams(''), fallback)).toBe(fallback);
  });
});
