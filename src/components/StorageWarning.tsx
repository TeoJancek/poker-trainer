import { Button } from '../design/Button';
import type { StorageProblem } from '../state/persistence';
import { getUnreadableSave, useStorageProblem } from '../state/store';
import { downloadProgress } from './downloadProgress';
import { AlertCircleIcon } from './icons';

const TEXT: Record<StorageProblem, string> = {
  newer:
    'The progress on this device is from a newer version of the app. It’s safe and hasn’t been changed. Reload to get the latest version; until then, nothing you do here is saved.',
  unreadable:
    'The progress on this device can’t be read. It hasn’t been changed, but nothing you do here is saved. Download a copy, then import a backup or reset progress in Settings.',
<<<<<<< HEAD
  unavailable:
    'This browser can’t open your saved progress right now. It hasn’t been changed, but nothing you do here is saved. Close the app and open it again.',
=======
>>>>>>> origin/main
  'save-failed':
    'This browser’s storage is full or blocked. Export your progress before you close the app, or you’ll lose what’s new.',
};

/**
 * Shown on every screen, including during drills, for as long as progress isn't being saved.
 * The headline stays pinned while you scroll (answering a hand on a phone scrolls the page down).
 */
export function StorageWarning() {
  const problem = useStorageProblem();
  if (!problem) return null;
  const canDownload = problem === 'save-failed' || getUnreadableSave() !== null;
  return (
    <>
      <p
        role="alert"
        data-storage-warning
        className="sticky top-[max(0.25rem,env(safe-area-inset-top))] z-40 mt-3 flex items-center gap-2 rounded-xl border border-danger/40 bg-bg-deep px-3 py-2 text-sm font-semibold text-danger topnav:top-16"
      >
        <AlertCircleIcon width={18} height={18} className="shrink-0" /> Progress isn’t being saved
      </p>
      <div className="flex flex-wrap items-center gap-3 px-3 pt-2">
        <p className="min-w-52 flex-1 text-caption text-muted">{TEXT[problem]}</p>
        <div className="flex gap-2">
<<<<<<< HEAD
          {(problem === 'newer' || problem === 'unavailable') && (
=======
          {problem === 'newer' && (
>>>>>>> origin/main
            <Button size="sm" onClick={() => window.location.reload()}>
              Reload
            </Button>
          )}
          {canDownload && (
            <Button size="sm" onClick={downloadProgress}>
              {problem === 'save-failed' ? 'Export progress' : 'Download a copy'}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
