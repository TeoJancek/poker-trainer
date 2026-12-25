import { exportFileName, exportPayload } from '../state/persistence';
import { getAppData, getUnreadableSave } from '../state/store';

/** Download progress as a file: the untouched saved copy if this version can't read it, otherwise a normal export. */
export function downloadProgress(): void {
  const blob = new Blob([getUnreadableSave() ?? exportPayload(getAppData())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = exportFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
