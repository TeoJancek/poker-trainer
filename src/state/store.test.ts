import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryRecord } from '../poker/history';
import { STORAGE_KEY, defaultData } from './persistence';
import { DATA_VERSION } from './types';

const hand = (i: number): HistoryRecord => ({
  id: `h${i}`,
  ts: 1_700_000_000_000 + i,
  spotId: 'RFI:CO',
  spotType: 'RFI',
  hero: 'CO',
  hand: 'A5s',
  action: 'raise',
  result: 'correct',
  ratingDelta: 1,
});
const save = (version: number, hands: number) =>
  JSON.stringify({ ...defaultData(), version, history: Array.from({ length: hands }, (_, i) => hand(i)) });

/** Start the app's store in a fake browser without IndexedDB, with `saved` in localStorage. */
async function openApp(saved?: string) {
  const items = new Map<string, string>(saved === undefined ? [] : [[STORAGE_KEY, saved]]);
  let full = false;
  let onStorage: (e: { key: string | null }) => void = () => {};
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new DOMException('full', 'QuotaExceededError');
        items.set(k, v);
      },
    },
    addEventListener: (_: string, l: typeof onStorage) => (onStorage = l),
  });
  vi.resetModules();
  const store = await import('./store');
  await store.initStore();
  return {
    store,
    stored: () => items.get(STORAGE_KEY),
    storedHands: () => JSON.parse(items.get(STORAGE_KEY)!).history.length as number,
    setFull: (v: boolean) => (full = v),
    /** Another tab writes; `notify: false` = this tab hasn't received the event yet. */
    otherTabSaves: (text: string, { notify = true, key = STORAGE_KEY } = {}) => {
      items.set(key, text);
      if (notify) onStorage({ key });
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('normal saving', () => {
  it('saves answers and picks up changes from other tabs', async () => {
    const app = await openApp(save(4, 2));
    app.store.recordAnswer(hand(2));
    expect(app.storedHands()).toBe(3);
    app.otherTabSaves(save(4, 10));
    app.store.recordAnswer(hand(10));
    expect(app.storedHands()).toBe(11);
    expect(app.store.getStorageProblem()).toBeNull();
  });
});

describe('progress from a newer version', () => {
  const newer = save(DATA_VERSION + 1, 20_000);

  it('is never overwritten by playing, importing or resetting', async () => {
    const app = await openApp(newer);
    expect(app.store.getStorageProblem()).toBe('newer');
    app.store.updateSettings({ fourColorDeck: true });
    app.store.recordAnswer(hand(1));
    app.store.replaceAll(defaultData());
    app.store.resetProgress();
    expect(app.stored() === newer).toBe(true);
    expect(app.store.getStorageProblem()).toBe('newer');
    expect(app.store.getUnreadableSave() === newer).toBe(true);
  });

  it.each([true, false])('is not overwritten when another tab saves it while this one is open (notified: %s)', async (notify) => {
    const app = await openApp(save(4, 2));
    app.otherTabSaves(newer, { notify });
    app.store.recordAnswer(hand(2));
    expect(app.stored() === newer).toBe(true);
    expect(app.store.getStorageProblem()).toBe('newer');
    expect(app.store.getAppData().history).toHaveLength(3); // still on screen
  });
});

describe('unreadable progress', () => {
  it('is kept while you play, and only replaced when you import or reset', async () => {
    const app = await openApp('{"version":4,"history":[{"id"');
    expect(app.store.getStorageProblem()).toBe('unreadable');
    app.store.recordAnswer(hand(1));
    expect(app.stored()).toBe('{"version":4,"history":[{"id"');
    expect(app.store.getUnreadableSave()).toBe('{"version":4,"history":[{"id"');

    app.store.replaceAll({ ...defaultData(), history: [hand(1), hand(2)] });
    expect(app.storedHands()).toBe(2);
    expect(app.store.getStorageProblem()).toBeNull();
    app.store.recordAnswer(hand(3));
    expect(app.storedHands()).toBe(3);
  });
});

describe('failed saves', () => {
  it('are reported, leave the last save alone, and clear once saving works again', async () => {
    const app = await openApp(save(4, 2));
    app.setFull(true);
    app.store.recordAnswer(hand(2));
    expect(app.store.getStorageProblem()).toBe('save-failed');
    expect(app.storedHands()).toBe(2);
    expect(app.store.getAppData().history).toHaveLength(3);

    // Another site page on the same origin must not make us reload and lose the unsaved hand.
    app.otherTabSaves('x', { key: 'something-else' });
    expect(app.store.getAppData().history).toHaveLength(3);

    app.setFull(false);
    app.store.recordAnswer(hand(3));
    expect(app.store.getStorageProblem()).toBeNull();
    expect(app.storedHands()).toBe(4);
  });

  it('are reported when the browser blocks storage completely', async () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError');
      },
      addEventListener: () => {},
    });
    vi.resetModules();
    const store = await import('./store');
    await store.initStore();
    store.recordAnswer(hand(1));
    expect(store.getStorageProblem()).toBe('save-failed');
  });
});
