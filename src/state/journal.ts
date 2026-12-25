/**
 * The latest changes, written to localStorage the moment they're made. Saving to IndexedDB takes a
 * moment, and closing the app in between would lose the last answer; the next start puts it back.
 */
import { lessonsOpenBeforeTracks } from '../learn/tracks';
import { applyChanges, changesBetween, parseChanges } from './changes';
import { DATA_VERSION, type AppData } from './types';

export const JOURNAL_KEY = 'streetwise:unsaved';

type JournalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Write down what changed since the save with revision `rev` (null: nothing saved yet). Best effort. */
export function writeJournal(storage: JournalStorage | undefined, tab: string, rev: number | null, saved: AppData, state: AppData): void {
  try {
    storage?.setItem(JOURNAL_KEY, JSON.stringify({ version: DATA_VERSION, tab, rev, ...changesBetween(saved, state) }));
  } catch {
    // Full or blocked: the normal save still runs.
  }
}

/** Forget the changes, because they're saved. With `tab`, only if that tab wrote them. */
export function clearJournal(storage: JournalStorage | undefined, tab?: string): void {
  try {
    if (tab !== undefined) {
      const text = storage?.getItem(JOURNAL_KEY);
      if (!text || (JSON.parse(text) as { tab?: unknown }).tab !== tab) return;
    }
    storage?.removeItem(JOURNAL_KEY);
  } catch {
    // Applying it again later does no harm.
  }
}

/** The saved progress with the journal's changes on top, or null when there's nothing to add. */
export function replayJournal(storage: JournalStorage | undefined, saved: AppData, savedRev: number | null): AppData | null {
  try {
    const text = storage?.getItem(JOURNAL_KEY);
    if (!text) return null;
    const journal = JSON.parse(text) as { version?: unknown; rev?: unknown; data?: unknown; parts?: unknown; removed?: unknown };
    if (typeof journal.version !== 'number' || journal.version > DATA_VERSION) return null;
    const behind = (savedRev ?? 0) - (typeof journal.rev === 'number' ? journal.rev : 0);
    if (behind < 0) return null; // belongs to progress that is gone
    // One behind: the save itself went through, but there may be changes after it.
    const data = applyChanges(saved, parseChanges(journal), { answersOnly: behind > 1 });
    if (journal.version >= 6) return data;
    // A lesson passed just before the update to tracks had opened the next one.
    return { ...data, openLessons: [...new Set([...data.openLessons, ...lessonsOpenBeforeTracks(data.lessons)])] };
  } catch {
    return null;
  }
}
