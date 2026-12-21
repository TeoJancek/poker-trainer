/** Motion helpers. Every animation in the app must look complete with prefers-reduced-motion. */
import { useSyncExternalStore, type CSSProperties } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(listener: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', listener);
  return () => mq.removeEventListener('change', listener);
}

const getSnapshot = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches;

/** True when the user asked the OS for reduced motion. Updates live. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** Durations in ms (mirror --dur-* in index.css). */
export const DURATION = { fast: 150, base: 200, slow: 250 } as const;

/**
 * Stagger list items: `<li className="animate-slide-up" style={stagger(i)}>`.
 * Capped so long lists don't take long to appear. (Reduced motion: delays are removed by CSS.)
 */
export function stagger(index: number, step = 40, max = 320): CSSProperties {
  return { animationDelay: `${Math.min(index * step, max)}ms` };
}
