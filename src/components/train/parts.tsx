/** Shared pieces of the Train pickers: the sessions in progress, and the Start bar. */
import { useState } from 'react';
import { Button, Card, ChevronDownIcon, IconBadge, LinkButton, PlayTriangleIcon, RefreshIcon, XIcon, cx } from '../../design';

/** A drill in progress (OpenSession), or a table against bots, which says itself how it's going. */
interface Session {
  snapshot: { key: string };
  label: string;
  hands: number;
  accuracy?: number | null;
  detail?: string;
}

const plural = (n: number) => `${n} ${n === 1 ? 'hand' : 'hands'}`;

/** "12 hands · 83%", or that the first hand is waiting. */
const tally = ({ hands, accuracy, detail }: Session) => detail ?? (accuracy == null ? 'Your first hand is waiting' : `${plural(hands)} · ${accuracy}%`);

interface ResumeListProps {
  sessions: Session[];
  hrefFor: (key: string) => string;
  /** Without it a session can't be ended from here. */
  onEnd?: (key: string) => void;
  label?: string;
}

/** The drills in progress: the last one, and the others behind "2 more in progress". */
export function ResumeList({ sessions, hrefFor, onEnd, label = 'Drills in progress' }: ResumeListProps) {
  const [expanded, setExpanded] = useState(false);
  if (sessions.length === 0) return null;
  const others = sessions.length - 1;
  return (
    <Card tone="accent" aria-label={label} className="animate-slide-up">
      <ul className="space-y-3">
        {(expanded ? sessions : sessions.slice(0, 1)).map((s) => (
          <li key={s.snapshot.key} className="flex items-center gap-3">
            <IconBadge icon={PlayTriangleIcon} className="max-[359px]:hidden" />
            <div className="min-w-0 flex-1">
              <div className="text-caption font-semibold text-mint">In progress</div>
              <div className="text-[15px] leading-snug font-semibold text-ink">{s.label}</div>
              <div className="text-caption tabular text-muted">{tally(s)}</div>
            </div>
            <LinkButton href={hrefFor(s.snapshot.key)} size="md" aria-label={`Resume ${s.label}`} className="shrink-0 border-mint/40 bg-mint/15 text-mint can-hover:hover:bg-mint/25">
              Resume
            </LinkButton>
            {onEnd && (
              <Button variant="ghost" size="sm" iconOnly aria-label={`End the ${s.label} session. Your answers are kept.`} onClick={() => onEnd(s.snapshot.key)} className="-mr-2 shrink-0">
                <XIcon width={18} height={18} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others > 0 && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-2 -mb-1.5 -ml-3"
          trailingIcon={<ChevronDownIcon className={cx('transition-transform duration-200', expanded && 'rotate-180')} />}
        >
          {expanded ? 'Show less' : `${others} more in progress`}
        </Button>
      )}
    </Card>
  );
}

/**
 * What's picked, and Start. Stays in view above the tab bar on phones.
 * When the picked drill is in progress, Resume is the big button, so a session isn't replaced by accident.
 */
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
          <div className="truncate text-caption text-muted short:hidden">{resume ? tally(resume.session) : detail}</div>
        </div>
        {resume ? (
          <>
            <Button size="lg" onClick={onStart} className="shrink-0 px-4 short:h-11" aria-label={`Start a new ${title} session`} leadingIcon={<RefreshIcon />}>
              <span className="max-sm:hidden">Start over</span>
            </Button>
            <LinkButton href={resume.href} variant="primary" size="lg" className="shrink-0 px-5 sm:px-10 short:h-11" leadingIcon={<PlayTriangleIcon />}>
              Resume
            </LinkButton>
          </>
        ) : (
          <Button variant="primary" size="lg" onClick={onStart} className="shrink-0 px-7 sm:px-10 short:h-11" leadingIcon={<PlayTriangleIcon />}>
            Start
          </Button>
        )}
      </div>
    </div>
  );
}
