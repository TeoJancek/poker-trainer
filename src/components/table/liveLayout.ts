/**
 * Where things sit on a live table. It fills whatever room there is, from a tall phone to a wide desktop,
 * so positions are worked out in units: 1u = 1% of the table's shorter side (`--u` in index.css), the unit
 * everything on it is sized in. Results are in % of the box.
 */
import { seatSlots, type Point, type SlotLayout } from './layout';

export const LIVE_ASPECT = { min: 0.65, max: 1.45 } as const;

/** Widest part of the table: a seat, in units. Used for the edges and in index.css. */
const SEAT = { width: 22, height: 23 } as const;
const HERO_HEIGHT = 30;
const BOARD_HEIGHT = 18.5;

export interface LiveLayout {
  /** Clockwise from the hero, like TABLE_LAYOUT. */
  slots: SlotLayout[];
  pot: Point;
  board: Point;
  result: Point;
  /** The line that splits the pot up, just below the board. */
  sidePots: Point;
  /** % → units, to work out how far chips travel. */
  width: number;
  height: number;
}

export function liveLayout(aspect: number): LiveLayout {
  const width = aspect >= 1 ? aspect * 100 : 100;
  const height = aspect >= 1 ? 100 : 100 / aspect;
  const at = (x: number, y: number): Point => ({ x: (x / width) * 100, y: (y / height) * 100 });
  const middle = width / 2;
  // Taller than square: the extra height goes between the rows.
  const extra = height - 100;
  const wide = width - 100;

  const board = SEAT.height + (height - SEAT.height - HERO_HEIGHT) / 2 - 0.5;
  const side = SEAT.width / 2 + 0.8 + wide * 0.06;
  const upper = board - BOARD_HEIGHT / 2 - SEAT.height / 2 - 1.5 - extra * 0.12;
  const lower = board + BOARD_HEIGHT / 2 + SEAT.height / 2 + 2 + extra * 0.1;
  const heroTop = height - HERO_HEIGHT;
  const inner = side + SEAT.width / 2 + 2;
  const pot = board - BOARD_HEIGHT / 2 - 4.4 - extra * 0.07;

  const sideSlot = (y: number, bet: number, dealer: number, mirrored: boolean): SlotLayout => {
    const x = (value: number) => (mirrored ? width - value : value);
    return { seat: at(x(side), y), bet: at(x(inner), bet), dealer: at(x(inner + 2.2), dealer) };
  };
  // On a wide table the top seat's bet is just as high as these would be, so they move down a little.
  const upperBet = extra > 0 ? pot - 10.5 : pot - 5.5;
  const lowerBet = board + BOARD_HEIGHT / 2 + 5 + extra * 0.05;
  const slots: SlotLayout[] = [
    { seat: at(middle, height - HERO_HEIGHT / 2), bet: at(middle, heroTop - 4 - extra * 0.05), dealer: at(middle + 26, height - 5.5) },
    sideSlot(lower, lowerBet, lower + 7, false),
    sideSlot(upper, upperBet, upper + 9.5, false),
    // On a wide table there's no room between this seat and the pot, but plenty beside it.
    { seat: at(middle, SEAT.height / 2), bet: extra > 0 ? at(middle, SEAT.height + 3 + extra * 0.12) : at(middle + 25, SEAT.height - 3), dealer: at(middle - 14.5, 17) },
    sideSlot(upper, upperBet, upper + 9.5, true),
    sideSlot(lower, lowerBet, lower + 7, true),
  ];
  return { slots, pot: at(middle, pot), board: at(middle, board), sidePots: at(middle, board + BOARD_HEIGHT / 2 + 3 + extra * 0.03), result: at(middle, board + BOARD_HEIGHT / 2 + 7 + extra * 0.1), width, height };
}

/** The slots of the seats in use, hero first at the bottom. */
export const liveSlots = (layout: LiveLayout, count: number, heroIndex: number): SlotLayout[] => seatSlots(count, heroIndex).map((slot) => layout.slots[slot]);

/** From one point to another, in units. */
export const distance = (from: Point, to: Point, { width, height }: LiveLayout): Point => ({ x: ((to.x - from.x) / 100) * width, y: ((to.y - from.y) / 100) * height });
