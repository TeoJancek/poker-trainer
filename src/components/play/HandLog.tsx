/** What has happened in this hand, street by street. Only beside the table on big screens; the table itself shows the current street. */
import type { GameState, HandEvent, Street } from '../../engine/types';
import { HERO_SEAT, type HandRecord } from '../../play/types';
import { cx } from '../theme';
import { actionSentence } from './text';

const TITLES: Record<Street, string> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };

export function HandLog({ hand, state, shown }: { hand: HandRecord; state: GameState; shown: number }) {
  const streets: { street: Street; actions: Extract<HandEvent, { type: 'action' }>[] }[] = [{ street: 'preflop', actions: [] }];
  for (const event of state.events.slice(0, shown)) {
    if (event.type === 'street') streets.push({ street: event.street, actions: [] });
    else if (event.type === 'action') streets[streets.length - 1].actions.push(event);
  }
  return (
    <section aria-label={`Hand ${hand.number} so far`} className="rounded-tile border border-line bg-surface/70 px-3.5 py-3">
      <h2 className="eyebrow mb-2 text-faint">Hand {hand.number}</h2>
      <dl className="space-y-1.5 text-caption leading-snug">
        {streets.map(({ street, actions }) => (
          <div key={street} className="flex gap-3">
            <dt className="w-14 shrink-0 font-semibold text-ink">{TITLES[street]}</dt>
            <dd className="min-w-0 text-muted">
              {actions.length === 0 && '…'}
              {actions.map((a, i) => (
                <span key={i} className={cx(a.seat === HERO_SEAT && 'font-semibold text-mint')}>
                  {actionSentence(hand.seats[a.seat].name, a, hand)}
                  {i < actions.length - 1 && ', '}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
