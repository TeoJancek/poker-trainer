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
   * Replace the saved text. If someone else saved since `lastRev`, nothing is written and their save
   * comes back as `conflict`. With `replace` that only happens when theirs has a newer save version.
   */
  write(text: string, version: number, lastRev: number | null, replace?: boolean): Promise<{ rev: number; conflict?: undefined } | { conflict: SavedText }>;
}

const DB_NAME = 'streetwise';
const STORE = 'progress';
/** Safari sometimes never answers. */
const OPEN_TIMEOUT_MS = 4000;
const REQUEST_TIMEOUT_MS = 8000;

class TimeoutError extends Error {}

function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError('IndexedDB did not answer')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

interface Meta {
  rev: number;
  version: number;
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return inTime(opening, OPEN_TIMEOUT_MS).catch((error: unknown) => {
    void opening.then((db) => db.close(), () => {}); // it may still open later
    throw error;
  });
}

function read(db: IDBDatabase): Promise<SavedText | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const text = tx.objectStore(STORE).get('text');
    const meta = tx.objectStore(STORE).get('meta');
    tx.oncomplete = () => resolve(typeof text.result === 'string' ? { text: text.result, rev: (meta.result as Meta | undefined)?.rev ?? 0 } : null);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

function write(db: IDBDatabase, text: string, version: number, lastRev: number | null, replace: boolean): ReturnType<Database['write']> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let result: Awaited<ReturnType<Database['write']>> | undefined;
    const metaRequest = store.get('meta');
    metaRequest.onsuccess = () => {
      const meta = metaRequest.result as Meta | undefined;
      if (meta && meta.rev !== lastRev && (!replace || meta.version > version)) {
        const current = store.get('text');
        current.onsuccess = () => (result = { conflict: { text: current.result as string, rev: meta.rev } });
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

/** Rejects when the browser has no usable IndexedDB. */
export async function openDatabase(factory: IDBFactory = indexedDB): Promise<Database> {
  let connection: IDBDatabase | null = await open(factory);

  /** iOS drops the connection when the app was in the background: reopen once and try again. */
  async function run<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
    const attempt = async () => {
      connection ??= await open(factory);
      return inTime(work(connection), REQUEST_TIMEOUT_MS);
    };
    try {
      return await attempt();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') throw error;
      connection?.close();
      connection = null; // the next call opens a new one
      if (error instanceof TimeoutError) throw error; // waiting twice helps nobody
      return attempt();
    }
  }

  return {
    read: () => run(read),
    write: (text, version, lastRev, replace = false) => run((db) => write(db, text, version, lastRev, replace)),
  };
}
