/**
 * The poker table (preflop spots, postflop drills, later live play). Everything is sized in `cqw`
 * (1% of the table's width), so the picture is the same on a 320px phone and on a desktop.
 * Height limit: set `--table-max-h` on a parent (default 60vh). Styles: `.pt-*` in index.css.
 */
import type { CSSProperties } from 'react';
import { cardToString } from '../../poker/cards';
import { PlayingCard } from '../PlayingCard';
import { cx } from '../theme';
import { ChipStack } from './ChipStack';
import { describeTable, formatAmount } from './describe';
import { seatSlots, TABLE_LAYOUT, type Point } from './layout';
import type { TableSeat, TableViewProps } from './types';

const at = ({ x, y }: Point): CSSProperties => ({ left: `${x}%`, top: `${y}%` });

const betSide = ({ x }: Point) => (x < 40 ? 'left' : x > 60 ? 'right' : undefined);

/** With a board, the tags of the bottom and top seats sit beside them, opposite the dealer button. */
const tagSide = (slot: number) => (slot === 0 ? 'left' : slot === 3 ? 'right' : undefined);

function Amount({ value, unit }: { value: number; unit: string }) {
  return (
    <>
      {formatAmount(value)}
      {unit && <span className="pt-unit">{unit}</span>}
    </>
  );
}

/** `tagSide`: where the action tag goes when there's no room below the seat (cards or a bet are there). */
function Seat({ seat, hero, point, tagSide }: { seat: TableSeat; hero: boolean; point: Point; tagSide?: 'left' | 'right' }) {
  return (
    <div className="pt-seat" data-hero={hero || undefined} data-active={seat.active || undefined} data-folded={seat.folded || undefined} style={at(point)}>
      <div className="pt-pod">
        <span className={cx('pt-pod-label', seat.name && 'pt-pod-name')}>{seat.name ?? seat.label}</span>
        <span className="pt-pod-stack">{seat.folded ? 'Fold' : seat.stack > 0 ? formatAmount(seat.stack) : 'All-in'}</span>
      </div>
      {seat.name && <span className="pt-pod-pos">{seat.label}</span>}
      {!seat.folded && (seat.action || seat.tag) && (
        <span className="pt-tag" data-side={tagSide} data-tone={seat.action ? seat.actionTone : undefined}>
          {seat.action ?? seat.tag}
        </span>
      )}
    </div>
  );
}

export function TableView({ model, fourColor, dealKey }: TableViewProps) {
  const { seats, board, boardSeen = 0, pot, totalPot, unit = 'bb' } = model;
  const layout = board ? TABLE_LAYOUT.board : TABLE_LAYOUT.open;
  const slots = seatSlots(seats.length, seats.findIndex((s) => s.id === model.heroId));
  const dealer = seats.findIndex((s) => s.id === model.dealerId);
  const deal = dealKey ?? '';
  // Four or more bets side by side only fit with one stack each.
  const crowded = seats.filter((s) => s.bet > 0).length > 3;

  return (
    <div role="img" aria-label={describeTable(model)} className="pt-root" style={{ '--pt-aspect': layout.aspect } as CSSProperties}>
      <div className="pt-rail">
        <div className="pt-felt">
          <div className="pt-line" />
        </div>
      </div>

      <div className="pt-pot" style={at(layout.pot)}>
        <div className="pt-pot-pill">
          <ChipStack amount={pot} className="pt-pot-chips" />
          <span className="pt-pot-label">Pot</span>
          <span className="pt-pot-value">
            <Amount value={pot} unit={unit} />
          </span>
        </div>
        {totalPot !== undefined && (
          <div className="pt-pot-total">
            Total <Amount value={totalPot} unit={unit} />
          </div>
        )}
      </div>

      {board && (
        <div className="pt-board" style={at(layout.board)}>
          {Array.from({ length: 5 }, (_, i) => {
            const card = board[i];
            if (!card) return <span key={`slot-${i}`} className="pt-card-slot" />;
            return (
              <PlayingCard key={`${deal}-${cardToString(card)}`} card={card} size="md" fourColor={fourColor} index={Math.max(0, i - boardSeen)} animate={i >= boardSeen} />
            );
          })}
        </div>
      )}

      {seats.map((seat, i) =>
        seat.bet > 0 ? (
          <div key={`bet-${deal}-${seat.id}-${seat.bet}`} className="pt-bet animate-pop" data-side={betSide(layout.slots[slots[i]].bet)} style={at(layout.slots[slots[i]].bet)}>
            <ChipStack amount={seat.bet} maxStacks={crowded ? 1 : 2} />
            <span className="pt-bet-value">
              <Amount value={seat.bet} unit={unit} />
            </span>
          </div>
        ) : null,
      )}

      {dealer >= 0 && (
        <div className="pt-dealer" style={at(layout.slots[slots[dealer]].dealer)}>
          D
        </div>
      )}

      {seats.map((seat, i) => (
        <Seat key={seat.id} seat={seat} hero={seat.id === model.heroId} point={layout.slots[slots[i]].seat} tagSide={board && tagSide(slots[i])} />
      ))}
    </div>
  );
}
