/**
 * Minimal hash router (#/path?query). Hash URLs work on GitHub Pages without server config.
 */
import { useSyncExternalStore } from 'react';

export type RoutePath =
  | '/'
  | '/train' // the picker (?section=&pick=), or a preflop drill (see screens/Trainer.tsx)
  | '/postflop' // a postflop drill: ?drills=&matchups=&roles=&groups=&facing=&label= (see postflop/drill.ts)
  | '/play' // ?game=cash|sng: the table against bots
  | '/hands' // hand review: ?game=, ?session=<id>, ?id=<hand>
  | '/learn'
  | '/glossary'
  | '/ranges'
  | '/stats'
  | '/settings'
  // v3 coach
  | '/checkup' // intro, the blind test, then the reveal
  | '/report' // ?id=<reportId> (default: the latest)
  | '/review' // due cards, then a session
  | '/daily' // today's Daily Drill + completion
  | '/progress' // charts, checkup history, badges
  | '/design'; // dev only: design-system showcase

export interface Route {
  path: RoutePath;
  params: URLSearchParams;
}

const PATHS: RoutePath[] = ['/', '/train', '/postflop', '/play', '/hands', '/learn', '/glossary', '/ranges', '/stats', '/settings', '/checkup', '/report', '/review', '/daily', '/progress', '/design'];

function readHash(): string {
  return window.location.hash.replace(/^#/, '') || '/';
}

let cachedHash = '';
let cachedRoute: Route = { path: '/', params: new URLSearchParams() };

function getRoute(): Route {
  const hash = readHash();
  if (hash !== cachedHash) {
    const [pathPart, query = ''] = hash.split('?');
    const path = (PATHS as string[]).includes(pathPart) ? (pathPart as RoutePath) : '/';
    cachedHash = hash;
    cachedRoute = { path, params: new URLSearchParams(query) };
  }
  return cachedRoute;
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute, getRoute);
}

export function href(path: RoutePath, params?: Record<string, string>): string {
  const query = params ? new URLSearchParams(params).toString() : '';
  return `#${path}${query ? `?${query}` : ''}`;
}

/** Follow a link made with `href`. */
export function openHref(target: string): void {
  window.location.hash = target.slice(1);
}

/** Go to a route. `replace` swaps the current history entry (Back skips it). */
export function navigate(path: RoutePath, params?: Record<string, string>, options: { replace?: boolean } = {}): void {
  const target = href(path, params);
  if (options.replace) window.location.replace(target);
  else window.location.hash = target.slice(1);
}
