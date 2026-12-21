/**
 * Minimal hash router (#/path?query). Hash URLs work on GitHub Pages without server config.
 */
import { useSyncExternalStore } from 'react';

export type RoutePath = '/' | '/train' | '/learn' | '/glossary' | '/ranges' | '/stats' | '/settings';

export interface Route {
  path: RoutePath;
  params: URLSearchParams;
}

const PATHS: RoutePath[] = ['/', '/train', '/learn', '/glossary', '/ranges', '/stats', '/settings'];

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

export function navigate(path: RoutePath, params?: Record<string, string>): void {
  window.location.hash = href(path, params).slice(1);
}
