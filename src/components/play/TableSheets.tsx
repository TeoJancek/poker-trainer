/** The settings sheet at the table, and the question before giving up a Sit & Go. */
import { Button, ListRow, ListIcon, PlusIcon, Sheet, XIcon } from '../../design';
import { CASH_BUY_IN, HANDS_PER_LEVEL, SNG_LEVELS, blindLevel, heroStack } from '../../play/session';
import type { PlaySession } from '../../play/types';
import { payoutText, reviewHref } from './PlayHeader';
import { PlayOptions } from './PlayOptions';

const KEYS: [string, string][] = [
  ['F', 'Fold'],
  ['C', 'Check or call'],
  ['R', 'Bet or raise'],
  ['A', 'Size all-in'],
  ['← →', 'Change size'],
  ['Space', 'Next hand'],
];

export function TableMenu({ session, toppingUp, onTopUp, onLeave, onClose }: { session: PlaySession; toppingUp: boolean; onTopUp: () => void; onLeave: () => void; onClose: () => void }) {
  const level = blindLevel(session.hands);
  const canTopUp = session.game === 'cash' && heroStack(session) < CASH_BUY_IN;
  return (
    <Sheet
      title={session.game === 'cash' ? 'Cash game' : 'Sit & Go'}
      eyebrow="Table"
      subtitle={session.game === 'cash' ? '6-max, 100bb. Play money.' : `Prizes: ${payoutText()}. Play money.`}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="danger" onClick={onLeave} leadingIcon={<XIcon />}>
            Leave table
          </Button>
          <Button variant="primary" onClick={onClose}>
            Keep playing
          </Button>
        </div>
      }
    >
      <PlayOptions />
      <div className="mt-4 -mb-1 border-t border-line pt-2">
        {canTopUp && (
          <ListRow
            icon={PlusIcon}
            title={toppingUp ? 'Topping up before the next hand' : 'Top up to 100bb'}
            subtitle={toppingUp ? 'Tap to cancel' : 'Free play money, between hands'}
            onClick={onTopUp}
            chevron={false}
            className="-mx-1 px-1"
          />
        )}
        <ListRow icon={ListIcon} title="Review this session" subtitle="Your hands, step by step, with grades" href={reviewHref(session)} className="-mx-1 px-1" />
      </div>
      {session.game === 'sng' && (
        <div className="mt-3">
          <h3 className="eyebrow mb-2 text-muted">Blinds</h3>
          <ol className="grid grid-cols-3 gap-1.5 text-caption tabular sm:grid-cols-4">
            {SNG_LEVELS.map(([small, big], i) => (
              <li key={big} aria-current={i + 1 === level.level || undefined} className={i + 1 === level.level ? 'rounded-lg bg-mint-soft px-2 py-1 font-semibold text-mint' : 'rounded-lg bg-surface-2 px-2 py-1 text-muted'}>
                {small}/{big}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-caption text-faint">A new level every {HANDS_PER_LEVEL} hands.</p>
        </div>
      )}
      <dl className="mt-4 hidden grid-cols-2 gap-x-4 gap-y-1.5 text-caption text-muted can-hover:grid">
        {KEYS.map(([key, what]) => (
          <div key={key} className="flex items-center gap-2">
            <dt>
              <kbd className="inline-block min-w-7 rounded-md border border-line-strong px-1.5 text-center font-sans font-semibold text-ink">{key}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

export function LeaveHandSheet({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet
      title="Leave during this hand?"
      eyebrow="Cash game"
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={onClose}>Finish the hand</Button>
          <Button variant="danger" onClick={onConfirm}>
            Leave now
          </Button>
        </div>
      }
    >
      <p className="text-body text-muted">This hand isn’t over: chips you already put in are lost, and the hand won’t be in your review.</p>
      <p className="mt-3 text-caption text-faint">Need a break? Just go back: the table waits for you.</p>
    </Sheet>
  );
}

/** Also used by the Play section, before a new Sit & Go replaces the running one. */
export function GiveUpSheet({ hands, confirm, onConfirm, onClose }: { hands: number; confirm: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet
      title="Give up this Sit & Go?"
      eyebrow="Sit & Go"
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button onClick={onClose}>Keep playing</Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirm}
          </Button>
        </div>
      }
    >
      <p className="text-body text-muted">
        You’re still in after <b className="tabular text-ink">{hands}</b> {hands === 1 ? 'hand' : 'hands'}. A tournament you give up can’t be resumed and doesn’t count in your results. The hands you
        played stay in the hand review.
      </p>
      <p className="mt-3 text-caption text-faint">Need a break? Just go back: the table waits for you.</p>
    </Sheet>
  );
}
