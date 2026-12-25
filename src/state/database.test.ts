import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryRecord } from '../poker/history';
import { openDatabase } from './database';
import { DATABASE_MARKER, STORAGE_KEY, defaultData } from './persistence';

const hand = (i: number): HistoryRecord => ({ id: `h${i}`, ts: 1_700_000_000_000 + i, spotId: 'RFI:CO', spotType: 'RFI', hero: 'CO', hand: 'A5s', action: 'raise', result: 'correct', ratingDelta: 1 });
const v4 = (hands: number) => {
  const { postflop: _p, ...old } = { ...defaultData(), version: 4, rating: 1234, history: Array.from({ length: hands }, (_, i) => hand(i)) };
  return JSON.stringify(old);
};

let factory: IDBFactory;
let items: Map<string, string>;

/** Open the app (a new tab or a reload) in the same fake browser. */
async function openApp() {
  vi.stubGlobal('indexedDB', factory);
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) },
    addEventListener: () => {},
  });
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.resetModules();
  const store = await import('./store');
  await store.initStore();
  return store;
}
const savedData = async () => JSON.parse((await (await openDatabase(factory)).read())!.text);

beforeEach(() => {
  factory = new IDBFactory();
  items = new Map();
});
afterEach(() => vi.unstubAllGlobals());

describe('progress in IndexedDB', () => {
  it('moves a full version 4 save over once and keeps the old copy untouched', async () => {
    const old = v4(20_000);
    items.set(STORAGE_KEY, old);
    let app = await openApp();
    expect(app.getAppData()).toMatchObject({ version: 5, rating: 1234 });
    expect((await savedData()).history).toHaveLength(20_000);
    app.updateSettings({ fourColorDeck: true });
    await app.savesSettled();
    expect(items.get(STORAGE_KEY) === old).toBe(true);

    // An old tab keeps writing to the old place: the new save wins.
    items.set(STORAGE_KEY, v4(1));
    app = await openApp();
    expect(app.getAppData().history).toHaveLength(20_000);
    expect(app.getAppData().settings.fourColorDeck).toBe(true);
  });

  it('saves the latest state when answers come faster than writes', async () => {
    const app = await openApp();
    for (let i = 0; i < 25; i++) app.recordAnswer(hand(i));
    await app.savesSettled();
    expect((await openApp()).getAppData().history).toHaveLength(25);
  });

  it('never overwrites a newer save written by another tab', async () => {
    const app = await openApp();
    app.recordAnswer(hand(1));
    await app.savesSettled();
    const newer = JSON.stringify({ version: 6, future: true });
    const other = await openDatabase(factory);
    await other.write(newer, 6, (await other.read())!.rev);
    app.recordAnswer(hand(2));
    await app.savesSettled();
    expect(app.getStorageProblem()).toBe('newer');
    app.resetProgress();
    await app.savesSettled();
    expect((await other.read())!.text).toBe(newer);
    expect((await openApp()).getStorageProblem()).toBe('newer');
  });

  it('does not migrate progress it can’t read', async () => {
    items.set(STORAGE_KEY, '{"version":4,"history":[{');
    const app = await openApp();
    app.recordAnswer(hand(1));
    await app.savesSettled();
    expect(app.getStorageProblem()).toBe('unreadable');
    expect(app.getUnreadableSave()).toBe('{"version":4,"history":[{');
    expect(await (await openDatabase(factory)).read()).toBeNull();
  });

  it('does not fall back to the outdated old copy when the database fails later', async () => {
    items.set(STORAGE_KEY, v4(3));
    await openApp();
    expect(items.has(DATABASE_MARKER)).toBe(true);
    const working = factory;
    factory = { open: () => { throw new Error('blocked'); } } as unknown as IDBFactory;
    const app = await openApp();
    expect(app.getStorageProblem()).toBe('unavailable');
    app.recordAnswer(hand(9));
    app.resetProgress();
    expect(items.get(STORAGE_KEY)).toBe(v4(3));
    factory = working;
    expect((await openApp()).getAppData().history).toHaveLength(3);
  });

  it('uses localStorage when the browser never had a database', async () => {
    items.set(STORAGE_KEY, v4(2));
    factory = { open: () => { throw new Error('blocked'); } } as unknown as IDBFactory;
    const app = await openApp();
    app.recordAnswer(hand(5));
    expect(app.getStorageProblem()).toBeNull();
    expect(JSON.parse(items.get(STORAGE_KEY)!)).toMatchObject({ version: 5, history: { length: 3 } });
  });
});
