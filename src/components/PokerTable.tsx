import { positionIndex } from '../poker/positions';
import { STACK_BB, formatBb, seatStates, type SeatState, type Spot } from '../poker/spots';
import { cx } from './theme';

/** Point on the table ellipse: slot k (0 = hero at the bottom, then clockwise), radius r (1 = rail). */
function polar(slot: number, r = 1, angleOffset = 0): { x: number; y: number } {
  const angle = ((90 + slot * 60 + angleOffset) * Math.PI) / 180;
  return { x: 50 + 50 * r * Math.cos(angle), y: 50 + 50 * r * Math.sin(angle) };
}

function Chips({ amount, label, passive, x, y }: { amount: number; label?: string; passive?: boolean; x: number; y: number }) {
  return (
    <div
      className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 animate-pop"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <span className="relative inline-block size-3.5 shrink-0 rounded-full border-2 border-dashed border-white/80 bg-[#e0663f] shadow sm:size-4">
        <span className="absolute -top-[3px] left-0 size-full rounded-full border-2 border-dashed border-white/70 bg-[#2f7fd8]" />
      </span>
      <span
        className={cx(
          'whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white sm:text-xs',
          !label ? 'bg-black/45' : passive ? 'bg-act-call/90' : 'bg-act-raise/90',
        )}
      >
        {label ? `${label} ${formatBb(amount)}` : formatBb(amount)}
      </span>
    </div>
  );
}

function Seat({ seat, isHero, x, y }: { seat: SeatState; isHero: boolean; x: number; y: number }) {
  const stack = STACK_BB - seat.bet;
  return (
    <div
      className={cx(
        'absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-opacity',
        seat.folded && 'opacity-35',
      )}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <div
        className={cx(
          'flex size-[52px] flex-col items-center justify-center rounded-full border-2 leading-tight shadow-lg sm:size-16 short:size-[46px]',
          isHero ? 'border-mint bg-[#0f2a1f] shadow-mint/25' : 'border-line-strong bg-surface-2',
        )}
      >
        <span className={cx('text-[13px] font-bold sm:text-sm short:text-xs', isHero ? 'text-mint' : 'text-ink')}>
          {seat.position}
        </span>
        <span className="text-[11px] font-medium tabular-nums text-muted sm:text-xs short:text-[10px]">{formatBb(stack)}</span>
      </div>
      {seat.folded && (
        <span className="absolute top-full mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">Fold</span>
      )}
    </div>
  );
}

/** Limps and calls are drawn green, raises orange (same colours as the action buttons). */
const isPassive = (seat: SeatState) => seat.lastVerb === 'limp' || seat.lastVerb === 'call';

/** Short action label shown on the chips, e.g. "Raise", "Limp" or "3-bet" (blinds show just the amount). */
function chipLabel(seat: SeatState): string | undefined {
  return seat.folded ? undefined : seat.lastAction?.split(' ')[0];
}

export function PokerTable({ spot }: { spot: Spot }) {
  const seats = seatStates(spot);
  const heroIdx = positionIndex(spot.hero);
  const pot = seats.reduce((s, seat) => s + seat.bet, 0);
  const placed = seats.map((seat, i) => {
    const slot = (i - heroIdx + 6) % 6;
    return { seat, slot, ...polar(slot) };
  });
  const btn = placed.find((p) => p.seat.position === 'BTN')!;
  const dealer = polar(btn.slot, 0.74, btn.slot === 0 || btn.slot === 3 ? 32 : 26);

  return (
    <div className="relative mx-auto aspect-[1.75] w-full max-w-[min(100%,calc(var(--table-max-h,60vh)*1.75))] px-[7%] py-[9%]">
      <div className="relative size-full">
        {/* rail + felt */}
        <div className="absolute inset-0 rounded-[50%] bg-rail p-[2.2%] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)]">
          <div className="size-full rounded-[50%] border border-white/5 bg-[radial-gradient(ellipse_at_center,#167548_0%,var(--color-felt)_45%,var(--color-felt-dark)_100%)] shadow-[inset_0_0_40px_rgba(0,0,0,0.55)]" />
        </div>
        {/* pot */}
        <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-white/45 sm:text-xs">Pot</div>
          <div className="text-sm font-bold tabular-nums text-white/90 sm:text-lg">{formatBb(pot)}bb</div>
        </div>
        {placed.map(({ seat, slot }) => {
          if (seat.bet <= 0) return null;
          // top/bottom seats sit on the long edge, so their chips need to move further in
          const r = slot === 0 || slot === 3 ? 0.5 : 0.58;
          const at = polar(slot, r, slot === 0 || slot === 3 ? -14 : 0);
          return <Chips key={`c${seat.position}`} amount={seat.bet} label={chipLabel(seat)} passive={isPassive(seat)} x={at.x} y={at.y} />;
        })}
        {/* dealer button */}
        <div
          className="absolute z-10 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[10px] font-black text-black shadow sm:size-6 sm:text-xs"
          style={{ left: `${dealer.x}%`, top: `${dealer.y}%` }}
          aria-label="Dealer button"
        >
          D
        </div>
        {placed.map(({ seat, x, y }) => (
          <Seat key={seat.position} seat={seat} isHero={seat.position === spot.hero} x={x} y={y} />
        ))}
      </div>
    </div>
  );
}
