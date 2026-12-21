/** Progress: the badge cabinet — earned ones lit, locked ones greyed with how to earn them. */
import { BADGES, badgeProgress, type BadgeInput } from '../../coach/badges';
import type { BadgeId, EarnedBadges } from '../../coach/types';
import { LockIcon, ProgressBar, SectionHeader, cx, getIcon, stagger, type Tone } from '../../design';

const TONE: Partial<Record<string, Tone>> = { flame: 'warning', check: 'success', star: 'warning', cards: 'info', target: 'mint' };

const ICON_BG: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-muted',
  mint: 'bg-mint-soft text-mint ring-1 ring-inset ring-mint/30 shadow-glow-sm',
  success: 'bg-success-soft text-success ring-1 ring-inset ring-success-line',
  warning: 'bg-warning-soft text-warning ring-1 ring-inset ring-warning-line',
  danger: 'bg-danger-soft text-danger ring-1 ring-inset ring-danger-line',
  info: 'bg-info-soft text-info ring-1 ring-inset ring-info-line',
};

const fmt = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function BadgeGrid({ earned, input }: { earned: EarnedBadges; input: BadgeInput }) {
  const count = BADGES.filter((b) => earned[b.id] !== undefined).length;
  return (
    <section aria-labelledby="badges-title">
      <SectionHeader id="badges-title" title="Badges" subtitle={`${count} of ${BADGES.length} earned`} />
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {BADGES.map((b, i) => (
          <BadgeTile key={b.id} id={b.id} title={b.title} hint={b.hint} icon={b.icon} at={earned[b.id]} input={input} index={i} />
        ))}
      </ul>
    </section>
  );
}

function BadgeTile({ id, title, hint, icon, at, input, index }: { id: BadgeId; title: string; hint: string; icon: string; at?: number; input: BadgeInput; index: number }) {
  const Icon = getIcon(icon);
  const isEarned = at !== undefined;
  const progress = isEarned ? undefined : badgeProgress(id, input);
  const tone = TONE[icon] ?? 'mint';
  return (
    <li
      className={cx(
        'flex min-w-0 animate-fade-in flex-col items-center rounded-tile border p-3.5 text-center',
        isEarned ? 'border-line bg-surface' : 'border-dashed border-line bg-surface/50',
      )}
      style={stagger(index, 30)}
    >
      <span className={cx('relative flex size-12 items-center justify-center rounded-full', isEarned ? ICON_BG[tone] : 'bg-surface-2 text-faint')}>
        <Icon width={22} height={22} aria-hidden="true" />
        {!isEarned && (
          <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-line bg-surface-3 text-muted">
            <LockIcon width={11} height={11} aria-hidden="true" />
          </span>
        )}
      </span>
      <p className={cx('mt-2.5 text-[14px] font-semibold', isEarned ? 'text-ink' : 'text-muted')}>{title}</p>
      <p className="sr-only">{isEarned ? 'Earned' : 'Locked'}</p>
      {isEarned ? (
        <p className="mt-0.5 text-caption text-faint">Earned {fmt(at)}</p>
      ) : (
        <>
          <p className="mt-0.5 text-caption text-faint">{hint}</p>
          {progress && (
            <div className="mt-2 w-full">
              <ProgressBar
                size="slim"
                tone="neutral"
                value={progress.current}
                max={progress.target}
                label={`${title} progress`}
                valueText={`${progress.current} of ${progress.target}`}
              />
              <p className="num mt-1 text-[11.5px] font-semibold text-muted">
                {progress.current.toLocaleString()}/{progress.target.toLocaleString()}
              </p>
            </div>
          )}
        </>
      )}
    </li>
  );
}
