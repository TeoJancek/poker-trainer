import { describe, expect, it } from 'vitest';
import { defaultData, exportPayload, loadFromStorage, parseAppData } from './persistence';
import type { AppData } from './types';

const sample = (): AppData => ({
  ...defaultData(),
  rating: 1042.5,
  bestStreak: 7,
  history: [
    {
      id: 'a',
      ts: 1,
      spotId: 'RFI:UTG',
      spotType: 'RFI',
      hero: 'UTG',
      hand: 'AA',
      action: 'raise',
      result: 'correct',
      ratingDelta: 3,
    },
  ],
});

describe('persistence', () => {
  it('round-trips through export/import', () => {
    const data = sample();
    expect(parseAppData(JSON.parse(exportPayload(data)))).toEqual(data);
  });

  it('accepts raw stored data too', () => {
    const data = sample();
    expect(parseAppData(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });

  it('drops invalid records and repairs settings', () => {
    const raw = { ...sample(), history: [...sample().history, { id: 1 }], settings: { spotTypes: ['nope'], dealing: 'x' } };
    const parsed = parseAppData(raw);
    expect(parsed.history).toHaveLength(1);
    expect(parsed.settings).toEqual(defaultData().settings);
  });

  it('rejects files that are not progress files', () => {
    expect(() => parseAppData([])).toThrow();
    expect(() => parseAppData({ version: 2, history: [] })).toThrow();
    expect(() => parseAppData({ version: 1 })).toThrow();
  });

  it('falls back to defaults on corrupt storage', () => {
    expect(loadFromStorage({ getItem: () => '{not json' })).toEqual(defaultData());
    expect(loadFromStorage(undefined)).toEqual(defaultData());
  });
});
