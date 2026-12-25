import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryRecord } from '../poker/history';
import { openDatabase } from './database';
import { JOURNAL_KEY } from './journal';
import { DATABASE_MARKER, STORAGE_KEY, defaultData } from './persistence';

const hand = (i: number): HistoryRecord => ({ id: `h${i}`, ts: 1_700_000_000_000 + i, spotId: 'RFI:CO', spotType: 'RFI', hero: 'CO', hand: 'A5s', action: 'raise', result: 'correct', ratingDelta: 1 });
const v4 = (hands: number) => {
  const { postflop: _p, ...old } = { ...defaultData(), version: 4, rating: 1234, history: Array.from({ length: hands }, (_, i) => hand(i)) };
  return JSON.stringify(old);
};

let factory: IDBFactory;
let items: Map<string, string>;

/** Makes IndexedDB hang ('hang') or refuse writes ('fail') until it's set back to 'work'. */
let mode: 'work' | 'hang' | 'fail' = 'work';
let onVisible: () => void = () => {};

/** The fake database, obeying `mode`. */
const flaky = (real: IDBFactory): IDBFactory =>
  ({
    open: (name: string, version: number) => {
      if (mode === 'hang') return {};
      if (mode === 'fail') throw new DOMException('no', 'UnknownError');
      const request = real.open(name, version);
      request.addEventListener('success', () => {
        const db = request.result;
        const transaction = db.transaction.bind(db);
        db.transaction = ((...args: Parameters<IDBDatabase['transaction']>) => {
          if (mode === 'fail') throw new DOMException('no', 'UnknownError');
          if (mode === 'hang') return { objectStore: () => ({ get: () => ({}) }) };
          return transaction(...args);
        }) as IDBDatabase['transaction'];
      });
      return request;
    },
  }) as unknown as IDBFactory;

/** Open the app (a new tab or a reload) in the same fake browser. */
async function openApp({ wrap = false } = {}) {
  vi.stubGlobal('indexedDB', wrap ? flaky(factory) : factory);
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) },
    addEventListener: () => {},
  });
  vi.stubGlobal('document', { addEventListener: (_: string, l: () => void) => (onVisible = l) });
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
  mode = 'work';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('progress in IndexedDB', () => {
  it('moves a full version 4 save over once and keeps the old copy untouched', async () => {
    const old = v4(20_000);
    items.set(STORAGE_KEY, old);
    let app = await openApp();
    expect(app.getAppData()).toMatchObject({ version: 7, rating: 1234 });
    await app.savesSettled();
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
    const newer = JSON.stringify({ version: 8, future: true });
    const other = await openDatabase(factory);
    await other.write(newer, 7, (await other.read())!.rev);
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
    await (await openApp()).savesSettled();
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
    expect(JSON.parse(items.get(STORAGE_KEY)!)).toMatchObject({ version: 7, history: { length: 3 } });
  });
});

describe('closing the app right after an answer', () => {
  it('counts nothing twice when the save did go through', async () => {
    items.set(STORAGE_KEY, v4(2));
    let app = await openApp();
    await app.savesSettled();
    app.startCheckup('quick');
    await app.savesSettled();
    app.abandonCheckup();
    app.recordAnswer({ ...hand(7), result: 'mistake' });
    const journal = items.get(JOURNAL_KEY)!;
    await app.savesSettled();
    expect(items.has(JOURNAL_KEY)).toBe(false);

    // The page closed after the save but before the journal was cleared.
    items.set(JOURNAL_KEY, journal);
    app = await openApp();
    expect(app.getAppData().history.map((h) => h.id)).toEqual(['h0', 'h1', 'h7']);
    expect(app.getAppData().rating).toBe(1235);
    expect(Object.keys(app.getAppData().review.cards)).toHaveLength(1);
    expect(app.getAppData().checkup).toBeUndefined();
    await app.savesSettled();
    expect(items.has(JOURNAL_KEY)).toBe(false);
  });

  it('restores answers whose write never happened', async () => {
    items.set(STORAGE_KEY, v4(2));
    let app = await openApp({ wrap: true });
    await app.savesSettled();
    mode = 'fail';
    app.recordAnswer({ ...hand(7), result: 'mistake' });
    app.updateSettings({ fourColorDeck: true });
    await app.savesSettled();
    expect(app.getStorageProblem()).toBe('save-failed');
    expect((await savedData()).history).toHaveLength(2);

    app = await openApp();
    expect(app.getAppData()).toMatchObject({ rating: 1235, history: { length: 3 }, settings: { fourColorDeck: true } });
    await app.savesSettled();
    expect((await savedData()).history).toHaveLength(3);
  });

  it('opens the next lesson when a quiz from before the tracks was only in the journal', async () => {
    items.set(STORAGE_KEY, v4(2));
    let app = await openApp();
    await app.savesSettled();
    const lesson = { bestScore: 4, attempts: 1, lastPlayed: 1 };
    items.set(JOURNAL_KEY, JSON.stringify({ version: 5, tab: 'old', rev: 1, parts: [], removed: {}, data: { ...JSON.parse(v4(0)), version: 5, lessons: { 'positions-grid': lesson, rfi: lesson } } }));
    app = await openApp();
    expect(app.getAppData().lessons).toMatchObject({ rfi: lesson });
    expect(app.getAppData().openLessons).toEqual(['positions-grid', 'rfi', 'sizing']);
  });

  it('doesn’t bring answers back after a reset, and ignores a damaged journal', async () => {
    let app = await openApp();
    app.recordAnswer(hand(1));
    app.resetProgress();
    expect(items.has(JOURNAL_KEY)).toBe(false);
    await app.savesSettled();
    items.set(JOURNAL_KEY, '{"version":5,"rev":1,"data":{"hist');
    app = await openApp();
    expect(app.getAppData().history).toHaveLength(0);
    expect(app.getStorageProblem()).toBeNull();
  });
});

describe('two tabs', () => {
  it('keep each other’s answers', async () => {
    items.set(STORAGE_KEY, v4(1));
    const a = await openApp();
    await a.savesSettled();
    const b = await openApp();
    a.recordAnswer({ ...hand(10), result: 'mistake' });
    b.recordAnswer({ ...hand(11), result: 'mistake', hand: 'K9s' });
    await Promise.all([a.savesSettled(), b.savesSettled()]);
    const data = await savedData();
    expect(data.history.map((h: HistoryRecord) => h.id).sort()).toEqual(['h0', 'h10', 'h11']);
    expect(data.rating).toBe(1236);
    expect(Object.keys(data.review.cards)).toHaveLength(2);
  });

  it('a reset in one tab is not undone by an answer in the other', async () => {
    items.set(STORAGE_KEY, v4(5));
    const a = await openApp();
    await a.savesSettled();
    const b = await openApp();
    a.resetProgress();
    await a.savesSettled();
    b.recordAnswer(hand(20));
    await b.savesSettled();
    expect((await savedData()).history.map((h: HistoryRecord) => h.id)).toEqual(['h20']);
  });
});

describe('a database that stops working', () => {
  it('is tried again by itself and when you come back to the app', async () => {
    const app = await openApp({ wrap: true });
    app.recordAnswer(hand(1));
    await app.savesSettled();
    mode = 'fail';
    app.recordAnswer(hand(2));
    await app.savesSettled();
    expect(app.getStorageProblem()).toBe('save-failed');
    mode = 'work';
    onVisible();
    await app.savesSettled();
    expect(app.getStorageProblem()).toBeNull();
    expect((await savedData()).history).toHaveLength(2);

    mode = 'fail';
    app.recordAnswer(hand(3));
    await app.savesSettled();
    mode = 'work';
    await vi.waitFor(() => expect(app.getStorageProblem()).toBeNull(), 4000);
    expect((await savedData()).history).toHaveLength(3);
  });

  it('is reported when it never answers', async () => {
    const app = await openApp({ wrap: true });
    app.recordAnswer(hand(1));
    await app.savesSettled();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    mode = 'hang';
    app.recordAnswer(hand(2));
    await vi.advanceTimersByTimeAsync(9000);
    expect(app.getStorageProblem()).toBe('save-failed');
    // Opening the app again: the saved progress can't be seen, so it isn't replaced either.
    const opening = openApp({ wrap: true });
    await vi.advanceTimersByTimeAsync(9000);
    expect((await opening).getStorageProblem()).toBe('unavailable');
    vi.useRealTimers();
    mode = 'work';
    expect((await openApp()).getAppData().history).toHaveLength(2);
  });
});
