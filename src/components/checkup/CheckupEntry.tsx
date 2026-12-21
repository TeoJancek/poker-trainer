/** A slim Checkup entry for the plain Train tab: "Resume checkup 23/60" or "Checkup — find your leaks". */
import { CHECKUP_NUDGE_DAYS, CHECKUP_LENGTH } from '../../coach/types';
import { daysBetween } from '../../coach/dates';
import { useToday } from '../../coach/useToday';
import { ChevronRightIcon, ClipboardIcon, PlayTriangleIcon, cx } from '../../design';
import { href } from '../../router';
import { useAppData } from '../../state/store';

export function CheckupEntry({ className }: { className?: string }) {
  const { checkup, reports } = useAppData();
  const today = useToday();
  const last = reports[reports.length - 1];
  const due = !last || daysBetween(last.date, today) > CHECKUP_NUDGE_DAYS;

  let title: string;
  let detail: string;
  if (checkup) {
    title = 'Resume checkup';
    detail = `${Math.min(checkup.answers.length + 1, checkup.items.length)}/${checkup.items.length}`;
  } else if (due) {
    title = 'Checkup — find your leaks';
    detail = `${CHECKUP_LENGTH.full} hands`;
  } else {
    title = 'Checkup';
    detail = `Last ${last.score}%`;
  }
  const running = Boolean(checkup);

  return (
    <a
      href={href('/checkup')}
      className={cx(
        'group flex min-h-11 items-center gap-2.5 rounded-full border py-1.5 pr-3 pl-1.5 text-caption font-semibold transition-[background-color,border-color,scale] duration-150 ease-snappy active:scale-[0.99]',
        running || due ? 'border-mint/30 bg-mint-soft text-ink can-hover:hover:border-mint/50' : 'border-line bg-surface text-muted can-hover:hover:border-line-strong can-hover:hover:text-ink',
        className,
      )}
    >
      <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full', running || due ? 'bg-mint text-mint-ink' : 'bg-surface-3 text-muted')}>
        {running ? <PlayTriangleIcon width={15} height={15} /> : <ClipboardIcon width={16} height={16} />}
      </span>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className={cx('num shrink-0', running || due ? 'text-mint' : 'text-faint')}>{detail}</span>
      <ChevronRightIcon width={16} height={16} className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" />
    </a>
  );
}
