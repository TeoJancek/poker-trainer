/**
 * Focus mode: while on (e.g. during a checkup) the app shell hides its navigation.
 * Screens call useFocusMode(true) while they need it; it switches off when they unmount.
 */
import { useEffect, useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function useFocusMode(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    count++;
    emit();
    return () => {
      count--;
      emit();
    };
  }, [active]);
}

/** True while any screen asked for focus mode (read by AppShell). */
export function useIsFocusMode(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => count > 0,
    () => false,
  );
}
