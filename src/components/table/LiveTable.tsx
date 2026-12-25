/**
 * The table of a hand that is being played: seats with faces and cards, bets that slide to the pot, and the
 * pot that slides to the winner. Fills its parent (which needs a size of its own). Sizes are in units of the
 * table's shorter side (`--u`), positions come from liveLayout. Styles: `.pt-live` in index.css.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cardToString } from '../../poker/cards';
import { PlayingCard } from '../PlayingCard';
import { cx } from '../theme';
import { Avatar, HeroAvatar } from './Avatar';
import { ChipStack } from './ChipStack';
import { cardName, describeTable, formatAmount } from './describe';
import type { Point, SlotLayout } from './layout';
import { distance, LIVE_ASPECT, liveLayout, liveSlots, type LiveLayout } from './liveLayout';
import type { LiveSeat, LiveTableModel } from './types';

const at = ({ x, y }: Point): CSSProperties => ({ left: `${x}%`, top: `${y}%` });
/** Where an element comes from or goes to, for the keyframes. */
const by = (from: Point, to: Point, layout: LiveLayout) => {
  const { x, y } = distance(from, to, layout);
  return { '--dx': `calc(var(--u) * ${x.toFixed(2)})`, '--dy': `calc(var(--u) * ${y.toFixed(2)})` };
};
const betSide = ({ x }: Point) => (x < 45 ? 'left' : x > 55 ? 'right' : undefined);

function Amount({ value, unit }: { value: number; unit: string }) {
  return (
    <>
      {formatAmount(value)}
      {unit && <span className="pt-unit">{unit}</span>}
    </>
  );
}

/** Fills while the seat is to act. With reduced motion it's simply full. */
function Ring({ timer }: { timer: LiveSeat['timer'] }) {
  if (!timer) return null;
  return (
    <svg key={timer.key} viewBox="0 0 100 100" className="pt-ring" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="46" />
      <circle cx="50" cy="50" r="46" pathLength={1} style={{ animationDuration: `${timer.ms}ms` }} />
    </svg>
  );
}

function HoleCards({ seat, hero, fourColor, from, count }: { seat: LiveTableModel['seats'][number]; hero: boolean; fourColor: boolean; from: CSSProperties; count: number }) {
  const { cards, used, dealt } = seat.live;
  if (!cards) return null;
  const faceUp = typeof cards !== 'string';
  return (
    <div className="pt-hole" data-up={(faceUp && !hero) || undefined} data-out={cards === 'out' || undefined} style={cards === 'out' ? from : undefined}>
      {[0, 1].map((i) => (
        <div
          key={faceUp && !hero ? `up-${i}` : i}
          className={cx('pt-hole-card', (hero || !faceUp) && cards !== 'out' && 'pt-dealt')}
          data-used={used?.[i]}
          style={{ ...from, animationDelay: `calc(var(--deal-step) * ${dealt + i * count})` }}
        >
          {faceUp ? <PlayingCard card={cards[i]} size="md" index={hero ? 0 : i} fourColor={fourColor} animate={!hero} /> : <div className="pt-back" />}
        </div>
      ))}
    </div>
  );
}

interface SeatProps {
  seat: LiveTableModel['seats'][number];
  hero: boolean;
  slot: SlotLayout;
  layout: LiveLayout;
  unit: string;
  won: number;
  fourColor: boolean;
  count: number;
  /** The pots are paid: an empty stack isn't all-in any more. */
  done: boolean;
}

function Seat({ seat, hero, slot, layout, unit, won, fourColor, count, done }: SeatProps) {
  const { live } = seat;
  const status = live.winner ? (
    <span className="pt-act animate-pop" data-tone="winner">
      Wins {formatAmount(won)}
      {unit}
    </span>
  ) : (
    seat.action &&
    // Turned over cards tell the rest of the story.
    (hero || !Array.isArray(live.cards)) &&
    (!seat.folded || live.cards === 'out') && (
      <span key={seat.action} className="pt-act animate-pop" data-tone={seat.actionTone}>
        {seat.action}
      </span>
    )
  );
  const cards = <HoleCards seat={seat} hero={hero} fourColor={fourColor} from={by(slot.seat, layout.pot, layout) as CSSProperties} count={count} />;
  return (
    <div
      className={hero ? 'pt-hero' : 'pt-player'}
      data-active={seat.active || undefined}
      data-folded={seat.folded || undefined}
      data-winner={live.winner || undefined}
      style={at(slot.seat)}
    >
      {hero && cards}
      <div className="pt-face">
        {hero ? <HeroAvatar className="pt-avatar" /> : <Avatar name={seat.name ?? seat.id} className="pt-avatar" />}
        <Ring timer={live.timer} />
      </div>
      {!hero && cards}
      <div className="pt-plate">
        <span className="pt-name">
          {seat.name}
          {hero && seat.label && <span className="pt-pos">{seat.label}</span>}
        </span>
        <span className="pt-stack">{seat.stack > 0 || done || !live.cards ? <Amount value={seat.stack} unit={unit} /> : 'All-in'}</span>
      </div>
      {!hero && seat.label && <span className="pt-pos">{seat.label}</span>}
      {live.hand && !hero ? <span className="pt-style">{live.hand}</span> : seat.tag && <span className="pt-style" data-style={seat.tag}>{seat.tag}</span>}
      {status}
    </div>
  );
}

export interface LiveTableProps {
  model: LiveTableModel;
  fourColor: boolean;
  /** Changes with every hand: deals again. */
  dealKey: string;
}

export function LiveTable({ model, fourColor, dealKey }: LiveTableProps) {
  const fitRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const measure = () => setRoom((old) => (old.width === el.clientWidth && old.height === el.clientHeight ? old : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const aspect = room.height > 0 ? Math.min(LIVE_ASPECT.max, Math.max(LIVE_ASPECT.min, room.width / room.height)) : 0.8;
  const layout = liveLayout(aspect);
  const { seats, board, boardSeen = 0, pot, totalPot, pots, unit = 'bb', chipUnit, toPot, toWinners, usedBoard, result } = model;
  const slots = liveSlots(layout, seats.length, seats.findIndex((s) => s.id === model.heroId));
  const slotOf = (id: string) => slots[Math.max(0, seats.findIndex((s) => s.id === id))];
  const dealer = seats.findIndex((s) => s.id === model.dealerId);
  const hero = seats.find((s) => s.id === model.heroId)?.live.cards;
  const label = `${describeTable(model)}${Array.isArray(hero) ? ` Your cards: ${hero.map(cardName).join(', ')}.` : ''}`;
  const beat = `${dealKey}-${board.length}`;

  return (
    <div ref={fitRef} className="pt-fit">
      <div
        role="img"
        aria-label={label}
        className="pt-root pt-live"
        data-wide={aspect >= 1.1 || undefined}
        style={{ '--pt-aspect': aspect, width: room.width ? Math.floor(Math.min(room.width, room.height * aspect)) : undefined } as CSSProperties}
      >
        <div className="pt-rail">
          <div className="pt-felt">
            <div className="pt-line" />
          </div>
        </div>

        {pot > 0 && (
          <div className="pt-pot" data-paid={toWinners.length > 0 || undefined} style={at(layout.pot)}>
            <div className="pt-pot-pill">
              <ChipStack amount={pot / chipUnit} className="pt-pot-chips" />
              <span className="pt-pot-label">Pot</span>
              <span className="pt-pot-value">
                <Amount value={pot} unit={unit} />
              </span>
              {totalPot !== undefined && (
                <span className="pt-pot-label">
                  · total <Amount value={totalPot} unit={unit} />
                </span>
              )}
            </div>
          </div>
        )}
        {pots && !result && (
          <div className="pt-side-pots" style={at(layout.sidePots)}>
            {pots.map((amount, i) => (
              <span key={i}>
                {i === 0 ? 'Main' : pots.length > 2 ? `Side ${i}` : 'Side'} <Amount value={amount} unit={unit} />
              </span>
            ))}
          </div>
        )}

        <div className="pt-board" data-won={usedBoard ? true : undefined} style={at(layout.board)}>
          {Array.from({ length: 5 }, (_, i) => {
            const card = board[i];
            if (!card) return <span key={`slot-${i}`} className="pt-card-slot" />;
            return (
              <div key={`${dealKey}-${cardToString(card)}`} className="pt-board-card" data-used={usedBoard?.[i]}>
                <PlayingCard card={card} size="md" fourColor={fourColor} index={toPot.length ? i - boardSeen + 3 : i - boardSeen} animate={i >= boardSeen} />
              </div>
            );
          })}
        </div>

        {result?.title && (
          <div key={`result-${dealKey}`} className="pt-result" style={at(layout.result)}>
            <span>{result.title}</span>
            {result.detail && <span>{result.detail}</span>}
          </div>
        )}

        {dealer >= 0 && (
          <div className="pt-dealer" style={at(slots[dealer].dealer)}>
            D
          </div>
        )}

        {seats.map((seat, i) => (
          <Seat
            key={seat.id}
            seat={seat}
            hero={seat.id === model.heroId}
            slot={slots[i]}
            layout={layout}
            unit={unit}
            won={toWinners.find((w) => w.seatId === seat.id)?.amount ?? 0}
            fourColor={fourColor}
            count={seats.length}
            done={toWinners.length > 0}
          />
        ))}

        {seats.map((seat, i) =>
          seat.bet > 0 ? (
            <div key={`bet-${beat}-${seat.id}-${seat.bet}`} className="pt-bet pt-bet-in" data-side={betSide(slots[i].bet)} style={{ ...at(slots[i].bet), ...by(slots[i].bet, slots[i].seat, layout) } as CSSProperties}>
              <ChipStack amount={seat.bet / chipUnit} maxStacks={1} />
              <span className="pt-bet-value">
                <Amount value={seat.bet} unit={unit} />
              </span>
            </div>
          ) : null,
        )}
        {toPot.map(({ seatId, amount }) => (
          <div key={`in-${beat}-${seatId}`} className="pt-bet pt-to-pot" data-side={betSide(slotOf(seatId).bet)} style={{ ...at(slotOf(seatId).bet), ...by(slotOf(seatId).bet, layout.pot, layout) } as CSSProperties}>
            <ChipStack amount={amount / chipUnit} maxStacks={1} />
          </div>
        ))}
        {toWinners.map(({ seatId, amount }) => (
          <div key={`out-${dealKey}-${seatId}`} className="pt-bet pt-to-winner" data-late={toPot.length > 0 || undefined} style={{ ...at(layout.pot), ...by(layout.pot, slotOf(seatId).seat, layout) } as CSSProperties}>
            <ChipStack amount={amount / chipUnit} maxStacks={2} />
          </div>
        ))}
      </div>
    </div>
  );
}
