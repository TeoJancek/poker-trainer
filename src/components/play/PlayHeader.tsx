/** The line above the table: back, how the session is going, the hand review and the settings. */
import type { ReactNode } from 'react';
import { ChevronLeftIcon, GearIcon, LinkButton, ListIcon, Button, buttonClass, cx } from '../../design';
import { CASH_BIG_BLIND, SNG_PAYOUTS, TABLE_SIZE, blindLevel, cashNet, cashStats, sngPrize } from '../../play/session';
import { HERO_ID, type CashSession, type PlaySession, type SngSession } from '../../play/types';
import { href } from '../../router';
import { hubHref } from '../../train/train';
import { formatAmount } from '../table/describe';
import { ordinal, signed } from './text';

export const reviewHref = (session: Pick<PlaySession, 'id'>): string => href('/hands', { session: session.id });

const signedNumber = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatAmount(Math.abs(n))}`;
const toneOf = (n: number) => (n > 0 ? 'text-success' : n < 0 ? 'text-danger' : undefined);
/** "1.5k" from 1,000, so the late levels fit. */
const short = (chips: number) => (chips >= 1000 ? `${chips / 1000}k` : `${chips}`);

function Stat({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="shrink-0 text-center">
      <dt className="text-[10.5px] leading-tight font-semibold text-faint sm:text-caption short:text-[10.5px]!">{label}</dt>
      <dd className={cx('num text-[14px] leading-tight font-bold text-ink sm:text-base short:text-[13px]!', className)}>{value}</dd>
    </div>
  );
}

/** bb/100 is shown from here on: before this, one pot makes it thousands. */
export const MIN_HANDS_FOR_RATE = 20;

function CashStatsRow({ session }: { session: CashSession }) {
  const { hands, net, per100 } = cashStats([{ hands: session.hands, net: cashNet(session) }]);
  const rate = per100 !== null && hands >= MIN_HANDS_FOR_RATE ? Math.round(per100) : null;
  return (
    <>
      <Stat label="Hands" value={hands} />
      <Stat label="Won" value={signed(cashNet(session), { game: 'cash', bigBlind: CASH_BIG_BLIND })} className={toneOf(net)} />
      <Stat label="bb/100" value={rate === null ? <span aria-label={`Shown after ${MIN_HANDS_FOR_RATE} hands`}>—</span> : signedNumber(rate)} className={toneOf(rate ?? 0)} />
    </>
  );
}

/** Place by chips among those still in. */
export function placeByChips(session: SngSession): number {
  if (session.place) return session.place;
  const mine = session.seats[0].stack;
  return 1 + session.seats.filter((s) => s.id !== HERO_ID && s.stack > mine).length;
}

function SngStatsRow({ session }: { session: SngSession }) {
  const level = blindLevel(session.hands);
  const left = session.seats.filter((s) => s.stack > 0).length;
  return (
    <>
      <Stat label={`Level ${level.level}`} value={`${short(level.smallBlind)}/${short(level.bigBlind)}`} />
      <Stat label="Next in" value={level.handsLeft === null ? 'Last' : level.handsLeft} />
      <Stat label="Left" value={`${left}/${TABLE_SIZE}`} />
      <Stat label="You" value={ordinal(placeByChips(session))} className={placeByChips(session) <= SNG_PAYOUTS.length ? 'text-success' : undefined} />
    </>
  );
}

export function PlayHeader({ session, onMenu }: { session: PlaySession; onMenu: () => void }) {
  return (
    <header className="flex items-center gap-1.5 sm:gap-3 short:gap-1!">
      <a href={hubHref('play')} aria-label="Back to Play. The table waits for you." className={buttonClass({ variant: 'ghost', size: 'sm', iconOnly: true, className: 'size-11! shrink-0' })}>
        <ChevronLeftIcon width={22} height={22} />
      </a>
      <h1 className="sr-only">{session.game === 'cash' ? 'Cash game' : 'Sit & Go'}</h1>
      <dl className="flex min-w-0 flex-1 items-center justify-around gap-1.5 short:gap-1">{session.game === 'cash' ? <CashStatsRow session={session} /> : <SngStatsRow session={session} />}</dl>
      <LinkButton href={reviewHref(session)} variant="ghost" size="sm" iconOnly aria-label="Review the hands of this session" className="size-11! shrink-0 max-[359px]:hidden short:hidden">
        <ListIcon width={20} height={20} />
      </LinkButton>
      <Button variant="ghost" size="sm" iconOnly aria-label="Table settings" onClick={onMenu} className="size-11! shrink-0">
        <GearIcon width={20} height={20} />
      </Button>
    </header>
  );
}

/** "1st 390 · 2nd 210" */
export const payoutText = (): string => SNG_PAYOUTS.map((_, i) => `${ordinal(i + 1)} ${sngPrize(i + 1)}`).join(' · ');
