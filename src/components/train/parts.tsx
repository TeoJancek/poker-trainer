/** Shared pieces of the Train pickers: the session in progress, and the Start bar. */
import { Button, Card, IconBadge, LinkButton, PlayTriangleIcon, XIcon, cx } from '../../design';
import type { PostflopSnapshot } from '../../postflop/types';
import type { TrainerSnapshot } from '../../state/types';
import type { OpenSession } from '../../train/train';

type Session = OpenSession<TrainerSnapshot | PostflopSnapshot>;

const plural = (n: number) => `${n} ${n === 1 ? 'hand' : 'hands'}`;

/** "12 hands · 83%", or that the first hand is waiting. */
const tally = ({ hands, accuracy }: Session) => (accuracy === null ? 'Your first hand is waiting' : `${plural(hands)} · ${accuracy}%`);

export function ResumeCard({ session, href, onEnd }: { session: Session; href: string; onEnd: () => void }) {
  return (
    <Card tone="accent" aria-label="Drill in progress" className="flex animate-slide-up items-center gap-3">
      <IconBadge icon={PlayTriangleIcon} className="max-[359px]:hidden" />
      <div className="min-w-0 flex-1">
        <div className="text-caption font-semibold text-mint">In progress</div>
        <div className="text-[15px] leading-snug font-semibold text-ink">{session.label}</div>
        <div className="text-caption tabular text-muted">{tally(session)}</div>
      </div>
      <LinkButton href={href} size="md" className="shrink-0 border-mint/40 bg-mint/15 text-mint can-hover:hover:bg-mint/25">
        Resume
      </LinkButton>
      <Button variant="ghost" size="sm" iconOnly aria-label={`End the ${session.label} session. Your answers are kept.`} onClick={onEnd} className="-mr-2 shrink-0">
        <XIcon width={18} height={18} />
      </Button>
    </Card>
  );
}

/** What's picked, and Start. Stays in view above the tab bar on phones. */
export function StartBar({ title, detail, resume, onStart }: { title: string; detail: string; resume?: { href: string; session: Session }; onStart: () => void }) {
  return (
    <div
      className={cx(
        'sticky z-30 -mx-4 border-t border-line/60 bg-bg/90 px-4 pt-3 pb-3 backdrop-blur-xl backdrop-saturate-150',
        'bottom-[calc(62px+env(safe-area-inset-bottom))] topnav:mx-0 topnav:mb-4 topnav:rounded-card topnav:border topnav:border-line topnav:bg-surface-2 topnav:p-3.5 topnav:shadow-raised topnav:bottom-4 short:bottom-2 short:mb-2 short:p-1.5 short:pl-3.5',
      )}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          <div className="truncate text-heading text-ink">{title}</div>
          <div className="truncate text-caption text-muted short:hidden">{detail}</div>
        </div>
        {resume && (
          <LinkButton href={resume.href} size="lg" className="shrink-0 px-4 short:h-11" aria-label={`Resume ${title}, ${tally(resume.session)}`}>
            Resume
          </LinkButton>
        )}
        <Button variant="primary" size="lg" onClick={onStart} className="shrink-0 px-7 sm:px-10 short:h-11" leadingIcon={<PlayTriangleIcon />}>
          Start
        </Button>
      </div>
    </div>
  );
}
