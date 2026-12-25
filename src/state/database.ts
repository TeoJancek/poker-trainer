/**
 * Saved progress in IndexedDB (localStorage's ~5 MB is nearly used up by a full history).
 *
 * The progress is one JSON text plus a small `meta` row (revision + save version), so a save can tell
 * whether another tab wrote in between without reading the whole text back.
 */
export interface SavedText {
  text: string;
  rev: number;
}

export interface Database {
  read(): Promise<SavedText | null>;
  /**
   * Replace the saved text. If it was changed by someone else since `lastRev` and is from a newer save
   * version than `version`, nothing is written and the newer text comes back as `newer`.
   */
  write(text: string, version: number, lastRev: number | null): Promise<{ rev: number; newer?: undefined } | { newer: SavedText }>;
}

const DB_NAME = 'streetwise';
const STORE = 'progress';
/** Safari sometimes never answers an open request. */
const OPEN_TIMEOUT_MS = 4000;

interface Meta {
  rev: number;
  version: number;
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB did not open')), OPEN_TIMEOUT_MS);
    const request = factory.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      resolve(request.result);
    };
  });
}

/** Rejects when the browser has no usable IndexedDB. */
export async function openDatabase(factory: IDBFactory = indexedDB): Promise<Database> {
  let db = await open(factory);

  function read(): Promise<SavedText | null> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const text = tx.objectStore(STORE).get('text');
      const meta = tx.objectStore(STORE).get('meta');
      tx.oncomplete = () => resolve(typeof text.result === 'string' ? { text: text.result, rev: (meta.result as Meta | undefined)?.rev ?? 0 } : null);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }

  function write(text: string, version: number, lastRev: number | null): ReturnType<Database['write']> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      let result: Awaited<ReturnType<Database['write']>> | undefined;
      const metaRequest = store.get('meta');
      metaRequest.onsuccess = () => {
        const meta = metaRequest.result as Meta | undefined;
        if (meta && meta.rev !== lastRev && meta.version > version) {
          const current = store.get('text');
          current.onsuccess = () => (result = { newer: { text: current.result as string, rev: meta.rev } });
          return;
        }
        const rev = (meta?.rev ?? 0) + 1;
        store.put(text, 'text');
        store.put({ rev, version } satisfies Meta, 'meta');
        result = { rev };
      };
      tx.oncomplete = () => resolve(result!);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }

  /** iOS drops the connection when the app was in the background: reopen once and try again. */
  async function withReconnect<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') throw error;
      db = await open(factory);
      return run();
    }
  }

  return {
    read: () => withReconnect(read),
    write: (text, version, lastRev) => withReconnect(() => write(text, version, lastRev)),
  };
}
