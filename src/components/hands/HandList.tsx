/** Up to 200 hands in groups per session. Rows out of view are skipped by the browser, so scrolling stays smooth. */
import { memo } from 'react';
import type { LocalDate } from '../../coach/types';
import { HERO_SEAT, type HandRecord } from '../../play/types';
import { ChevronRightIcon } from '../icons';
import { cx } from '../theme';
import { GradeMark } from './DecisionCard';
import { MiniCards } from './MiniCards';
import { GAME_LABELS, netOf, whenText, type SessionInfo } from './handStats';
import { amountText, bbText, outcomeText, replayOf, signedAmount } from './replay';
import { handHref } from './Replayer';

const Row = memo(function Row({ hand, params, fourColor }: { hand: HandRecord; params: Record<string, string>; fourColor: boolean }) {
  const replay = replayOf(hand);
  const net = netOf(hand);
  const board = replay?.final.board ?? [];
  return (
    <li className="[contain-intrinsic-size:auto_64px] [content-visibility:auto]">
      <a href={handHref(hand, params)} className="flex min-h-16 items-center gap-2.5 px-3.5 sm:gap-3 py-2 transition-colors duration-150 active:bg-surface-2 sm:px-4 can-hover:hover:bg-surface-2">
        <MiniCards cards={hand.cards.slice(0, 2)} fourColor={fourColor} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[0.9375rem] font-semibold text-ink">{replay ? outcomeText(replay) : 'Damaged hand'}</span>
            <span className="flex shrink-0 gap-0.5">
              {/* A row has room for the grades that matter: OK and Mistake. */}
              {hand.decisions.filter((d) => d.grade.result !== 'correct').map((d) => <GradeMark key={d.index} result={d.grade.result} size={16} />)}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-caption text-muted tabular">
            Hand {hand.number}
            {replay && ` · ${replay.positions[HERO_SEAT]} · Pot ${amountText(hand, replay.totalPot)}`}
          </span>
        </span>
        <span className="hidden sm:block">
          <MiniCards size="xs" cards={board} fourColor={fourColor} />
        </span>
        <span className="shrink-0 text-right sm:w-20">
          <span className={cx('num block text-[0.9375rem] font-bold', net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-muted')}>{signedAmount(hand, net)}</span>
          {hand.game === 'sng' && net !== 0 && <span className="num block text-[11.5px] text-faint">{bbText(hand, Math.abs(net))}</span>}
        </span>
        <ChevronRightIcon width={16} height={16} strokeWidth={2.2} className="-ml-1 hidden shrink-0 text-faint sm:block" />
      </a>
    </li>
  );
});

export function HandList({ hands, sessions, params, today, fourColor }: { hands: HandRecord[]; sessions: SessionInfo[]; params: Record<string, string>; today: LocalDate; fourColor: boolean }) {
  const groups = sessions.map((session) => ({ session, hands: hands.filter((h) => h.sessionId === session.id) })).filter((g) => g.hands.length > 0);
  return (
    <div className="space-y-4">
      {groups.map(({ session, hands: list }) => (
        <div key={session.id}>
          {groups.length > 1 && (
            <h3 className="mb-2 px-1 text-caption font-semibold text-muted">
              {GAME_LABELS[session.game]}, {whenText(session.ts, today)}
            </h3>
          )}
          <ul className="ds-card divide-y divide-line-subtle overflow-hidden">
            {list.map((hand) => (
              <Row key={hand.id} hand={hand} params={params} fourColor={fourColor} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
