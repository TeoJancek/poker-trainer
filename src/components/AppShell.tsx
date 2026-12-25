import type { ReactNode } from 'react';
import { href, useRoute, type RoutePath } from '../router';
import { useIsFocusMode } from './focus';
import { BookIcon, ChartIcon, ChevronLeftIcon, GearIcon, GridIcon, HomeIcon, PlayIcon, type IconComponent } from './icons';
import { SUIT_PATH } from './PlayingCard';
import { StorageWarning } from './StorageWarning';
import { cx } from './theme';

const NAV: { path: RoutePath; label: string; Icon: IconComponent }[] = [
  { path: '/', label: 'Home', Icon: HomeIcon },
  { path: '/train', label: 'Train', Icon: PlayIcon },
  { path: '/learn', label: 'Learn', Icon: BookIcon },
  { path: '/ranges', label: 'Ranges', Icon: GridIcon },
  { path: '/progress', label: 'Progress', Icon: ChartIcon },
  { path: '/settings', label: 'Settings', Icon: GearIcon },
];

/** Which tab is highlighted for routes that aren't tabs themselves. */
const TAB_FOR: Partial<Record<RoutePath, RoutePath>> = {
  '/glossary': '/learn',
  '/stats': '/progress',
  '/report': '/progress',
  '/checkup': '/train',
  '/postflop': '/train',
  '/play': '/train',
  '/hands': '/train',
  '/review': '/train',
  '/daily': '/',
};

export function Logo() {
  return (
    <a href={href('/')} className="relative hit-44 flex items-center gap-2.5 rounded-xl font-bold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-[10px] bg-linear-to-b from-[#5cf0bb] to-mint-strong text-mint-ink shadow-glow-sm">
        <svg viewBox="0 0 100 100" className="size-[18px]" fill="currentColor" aria-hidden="true" focusable="false">
          <path d={SUIT_PATH.s} />
        </svg>
      </span>
      <span className="text-[17px]">
        Streetwise<span className="text-mint">.</span>
      </span>
    </a>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const route = useRoute();
  const focus = useIsFocusMode();
  const path: RoutePath = TAB_FOR[route.path] ?? route.path;

  return (
    <div className={cx('flex min-h-dvh flex-col', focus && 'bg-bg-deep')}>
      {/* Top nav — tablets & desktop */}
      {!focus && (
        <header className="pt-safe sticky top-0 z-40 hidden border-b border-line/70 bg-bg/80 backdrop-blur-xl backdrop-saturate-150 topnav:block">
          <div className="px-safe mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 short:h-12">
            <Logo />
            <nav aria-label="Main" className="flex items-center gap-0.5 lg:gap-1">
              {NAV.map(({ path: p, label, Icon }) => {
                const active = path === p;
                return (
                  <a
                    key={p}
                    href={href(p)}
                    aria-current={active ? 'page' : undefined}
                    className={cx(
                      'relative flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold transition-colors duration-150 lg:px-3 short:max-[739px]:w-11 short:max-[739px]:justify-center',
                      active ? 'bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : 'text-muted hover:bg-surface/80 hover:text-ink',
                    )}
                  >
                    <Icon width={17} height={17} className={active ? 'text-mint' : undefined} strokeWidth={active ? 2.1 : 1.8} />
                    <span className="short:max-[739px]:sr-only">{label}</span>
                    {active && <span aria-hidden="true" className="absolute inset-x-3 -bottom-[9px] h-0.5 rounded-full bg-mint short:-bottom-[5px]" />}
                  </a>
                );
              })}
            </nav>
          </div>
        </header>
      )}

      <main
        className={cx(
          'px-safe pt-safe mx-auto w-full max-w-6xl flex-1',
          focus ? 'pb-[max(1.5rem,env(safe-area-inset-bottom))]' : 'pb-[calc(88px+env(safe-area-inset-bottom))] topnav:pt-0 topnav:pb-12',
        )}
      >
        <StorageWarning />
        {children}
      </main>

      {/* Bottom tab bar — phones */}
      {!focus && (
        <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/85 backdrop-blur-xl backdrop-saturate-150 topnav:hidden">
          <div className="mx-auto grid h-[62px] max-w-lg grid-cols-6 px-1">
            {NAV.map(({ path: p, label, Icon }) => {
              const active = path === p;
              return (
                <a
                  key={p}
                  href={href(p)}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'group flex min-h-11 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold tracking-[-0.01em] transition-colors duration-150',
                    active ? 'text-ink' : 'text-faint',
                  )}
                >
                  {/* filled pill behind the active icon — the active state isn't colour-only */}
                  <span
                    className={cx(
                      'flex h-7 w-12 items-center justify-center rounded-full transition-[background-color,scale] duration-200 ease-snappy group-active:scale-90',
                      active ? 'bg-mint/16 text-mint' : 'text-faint',
                    )}
                  >
                    <Icon width={21} height={21} strokeWidth={active ? 2.1 : 1.8} />
                  </span>
                  {label}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

/**
 * Page title row. <PageHeader title="Progress" subtitle="…" action={<Button …/>} />
 * Optional `eyebrow` (small mint label) and `backHref` (a ← link above the title).
 */
export function PageHeader({
  title,
  subtitle,
  action,
  eyebrow,
  backHref,
  backLabel = 'Back',
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  eyebrow?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4 pt-5 pb-4 topnav:pt-8 topnav:pb-6 short:pt-4 short:pb-3">
      <div className="min-w-0">
        {backHref && (
          <a
            href={backHref}
            className="relative hit-44 -ml-1 mb-2 inline-flex items-center gap-0.5 rounded-lg pr-1 text-caption font-semibold text-muted transition-colors duration-150 hover:text-ink"
          >
            <ChevronLeftIcon width={17} height={17} /> {backLabel}
          </a>
        )}
        {eyebrow && <div className="eyebrow mb-1.5 text-mint">{eyebrow}</div>}
        <h1 className="text-title">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
