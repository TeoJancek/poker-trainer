/**
 * Where things sit on the table, in % of the table box. Slot 0 is the hero (bottom), then clockwise.
 * Two shapes: `open` (preflop, the pot takes the middle) and `board` (taller, five cards across the middle).
 */
export interface Point {
  x: number;
  y: number;
}

export interface SlotLayout {
  seat: Point;
  /** Bottom and top seats: the middle of the bet. Side seats: its edge nearest the seat, so long amounts grow inwards. */
  bet: Point;
  dealer: Point;
}

const p = (x: number, y: number): Point => ({ x, y });

const mirror = (s: SlotLayout): SlotLayout => ({
  seat: p(100 - s.seat.x, s.seat.y),
  bet: p(100 - s.bet.x, s.bet.y),
  dealer: p(100 - s.dealer.x, s.dealer.y),
});

function slots(bottom: SlotLayout, lowerLeft: SlotLayout, upperLeft: SlotLayout, top: SlotLayout): SlotLayout[] {
  return [bottom, lowerLeft, upperLeft, top, mirror(upperLeft), mirror(lowerLeft)];
}

export const TABLE_LAYOUT = {
  open: {
    aspect: 1.48,
    pot: p(50, 49.5),
    board: p(50, 50),
    slots: slots(
      { seat: p(50, 91), bet: p(50, 72.5), dealer: p(62, 83) },
      { seat: p(9, 71), bet: p(18.5, 62), dealer: p(21, 78.5) },
      { seat: p(9, 28), bet: p(18.5, 34), dealer: p(21, 20.5) },
      { seat: p(50, 9), bet: p(50, 28.5), dealer: p(38, 17) },
    ),
  },
  board: {
    aspect: 1.22,
    pot: p(50, 33),
    board: p(50, 52.5),
    slots: slots(
      { seat: p(50, 92), bet: p(50, 74), dealer: p(62, 85) },
      { seat: p(9, 76.5), bet: p(18.5, 72), dealer: p(21.5, 82.5) },
      { seat: p(9, 24), bet: p(18.5, 22), dealer: p(21, 33.5) },
      { seat: p(50, 7.8), bet: p(50, 21.5), dealer: p(38, 14.5) },
    ),
  },
} as const;

/** Which of the six slots are used with fewer players (clockwise from the hero). */
const SLOTS_BY_COUNT: Record<number, number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 2, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};

/** Slot of every seat (2–6 players), so that the hero sits at the bottom and play runs clockwise. */
export function seatSlots(count: number, heroIndex: number): number[] {
  const used = SLOTS_BY_COUNT[Math.min(count, 6)] ?? [];
  const hero = Math.max(0, heroIndex);
  return Array.from({ length: count }, (_, i) => used[(i - hero + count) % count] ?? 0);
}
