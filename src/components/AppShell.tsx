import type { ComponentType, ReactNode, SVGProps } from 'react';
import { href, useRoute, type RoutePath } from '../router';
import { BookIcon, ChartIcon, GearIcon, GridIcon, HomeIcon, PlayIcon } from './icons';
import { cx } from './theme';

const NAV: { path: RoutePath; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { path: '/', label: 'Home', Icon: HomeIcon },
  { path: '/train', label: 'Train', Icon: PlayIcon },
  { path: '/learn', label: 'Learn', Icon: BookIcon },
  { path: '/ranges', label: 'Ranges', Icon: GridIcon },
  { path: '/stats', label: 'Stats', Icon: ChartIcon },
  { path: '/settings', label: 'Settings', Icon: GearIcon },
];

export function Logo() {
  return (
    <a href={href('/')} className="flex items-center gap-2.5 font-bold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-xl bg-mint text-lg leading-none text-mint-ink">♠</span>
      <span className="text-[17px]">
        Preflop<span className="text-mint">.</span>
      </span>
    </a>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const route = useRoute();
  // The glossary lives under the Learn tab.
  const path: RoutePath = route.path === '/glossary' ? '/learn' : route.path;
  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top nav — tablets & desktop */}
      <header className="pt-safe sticky top-0 z-40 hidden border-b border-line/70 bg-bg/85 backdrop-blur-xl topnav:block">
        <div className="px-safe mx-auto flex h-14 max-w-6xl items-center justify-between short:h-12">
          <Logo />
          <nav className="flex items-center gap-1">
            {NAV.map(({ path: p, label, Icon }) => (
              <a
                key={p}
                href={href(p)}
                aria-current={path === p ? 'page' : undefined}
                className={cx(
                  'flex h-9 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition',
                  path === p ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink',
                )}
              >
                <Icon width={17} height={17} className={path === p ? 'text-mint' : undefined} />
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="px-safe pt-safe mx-auto w-full max-w-6xl flex-1 pb-[calc(84px+env(safe-area-inset-bottom))] topnav:pt-0 topnav:pb-10">
        {children}
      </main>

      {/* Bottom tab bar — phones */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/90 backdrop-blur-xl topnav:hidden">
        <div className="mx-auto grid h-16 max-w-lg grid-cols-6">
          {NAV.map(({ path: p, label, Icon }) => (
            <a
              key={p}
              href={href(p)}
              aria-current={path === p ? 'page' : undefined}
              className={cx(
                'flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition',
                path === p ? 'text-mint' : 'text-faint',
              )}
            >
              <Icon />
              {label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 pt-5 pb-4 topnav:pt-8 topnav:pb-6 short:pt-4 short:pb-3">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
