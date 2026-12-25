/** After the last hand: the place in a Sit & Go, or how a cash session went. */
import { useEffect, useRef } from 'react';
import { Button, Celebration, ChipsIcon, IconBadge, LinkButton, StatTile, TrophyIcon, MedalIcon } from '../../design';
import { MIN_HANDS_FOR_RATE, cashStats, sngPrize, SNG_BUY_IN, TABLE_SIZE } from '../../play/session';
import type { CashResult, SngSession } from '../../play/types';
import { hubHref } from '../../train/train';
import { formatAmount } from '../table/describe';
import { reviewHref } from './PlayHeader';
import { ordinal, plural } from './text';

const HEADLINE: Record<number, string> = { 1: 'You won the Sit & Go!', 2: 'Second place, in the money' };

/** Covers the finished table. */
export function SngEnd({ session, place, onAgain }: { session: SngSession; place: number; onAgain: () => void }) {
  const prize = sngPrize(place);
  const cover = useRef<HTMLDivElement>(null);
  // Only this card can be reached while it covers the table.
  useEffect(() => {
    const behind = [...(cover.current?.parentElement?.children ?? [])].filter((el): el is HTMLElement => el !== cover.current && el instanceof HTMLElement && !el.inert);
    for (const el of behind) el.inert = true;
    cover.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => {
      for (const el of behind) el.inert = false;
    };
  }, []);
  return (
    <div ref={cover} className="absolute inset-0 z-40 grid animate-fade place-items-center overflow-y-auto bg-overlay p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="sng-end" className="ds-card ds-card-accent relative w-full max-w-sm animate-scale-in overflow-hidden p-6 text-center shadow-raised short:p-4">
        {prize > 0 && <Celebration playKey={session.id} variant="confetti" />}
        <IconBadge icon={place === 1 ? TrophyIcon : place === 2 ? MedalIcon : ChipsIcon} tone={prize > 0 ? 'warning' : 'neutral'} size="xl" className="short:hidden" />
        <p className="eyebrow mt-4 text-mint short:mt-0">
          {ordinal(place)} of {TABLE_SIZE}
        </p>
        <h2 id="sng-end" className="mt-1 text-title text-ink">
          {HEADLINE[place] ?? `Out in ${ordinal(place)} place`}
        </h2>
        <p className="mt-2 text-body text-muted">
          {prize > 0 ? (
            <>
              Prize: <b className="tabular text-ink">{prize}</b> in play money ({prize - SNG_BUY_IN > 0 && '+'}
              {prize - SNG_BUY_IN}).
            </>
          ) : (
            'The top 2 get paid.'
          )}{' '}
          {plural(session.hands, 'hand')} played.
        </p>
        <div className="mt-5 grid gap-2.5 short:mt-3 short:grid-cols-2">
          <Button variant="primary" size="lg" fullWidth onClick={onAgain} className="short:h-12">
            Play again
          </Button>
          <LinkButton href={reviewHref(session)} size="lg" fullWidth className="short:h-12">
            Review hands
          </LinkButton>
        </div>
        <LinkButton href={hubHref('play')} variant="ghost" size="sm" className="mt-2">
          Back to Play
        </LinkButton>
      </section>
    </div>
  );
}

export function CashEnd({ result, onAgain }: { result: CashResult; onAgain: () => void }) {
  const { hands, net, per100 } = cashStats([result]);
  const rate = per100 !== null && hands >= MIN_HANDS_FOR_RATE ? Math.round(per100) : null;
  const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatAmount(Math.abs(n))}`;
  const tone = net > 0 ? 'success' : net < 0 ? 'danger' : undefined;
  return (
    <div className="mx-auto max-w-md animate-slide-up pt-10 text-center topnav:pt-16 short:pt-4">
      <IconBadge icon={ChipsIcon} size="xl" className="short:hidden" />
      <p className="eyebrow mt-4 text-mint">Cash game</p>
      <h1 className="mt-1 text-title text-ink">{net > 0 ? 'You left with a profit' : net < 0 ? 'You left with a loss' : 'You broke even'}</h1>
      <p className="mt-2 text-body text-muted">{net < 0 ? 'One session says little. Your decisions say more: see how the coach graded them.' : 'See how the coach graded your decisions.'}</p>
      <div className="mt-6 flex gap-2.5 text-left [&>*]:min-w-0 [&>*]:flex-1">
        <StatTile label="Hands" value={hands} size="sm" />
        <StatTile label="Won" value={sign(net)} unit="bb" tone={tone} size="sm" />
        <StatTile label="bb/100" value={rate === null ? '—' : sign(rate)} tone={rate === null ? undefined : tone} size="sm" />
      </div>
      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        <LinkButton href={reviewHref(result)} variant="primary" size="lg">
          Review hands
        </LinkButton>
        <Button size="lg" onClick={onAgain}>
          New table
        </Button>
      </div>
      <LinkButton href={hubHref('play')} variant="ghost" size="sm" className="mt-3">
        Back to Play
      </LinkButton>
    </div>
  );
}
