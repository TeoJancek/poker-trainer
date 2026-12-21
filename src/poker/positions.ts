/** 6-max positions in preflop action order. */
export const POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const;
export type Position = (typeof POSITIONS)[number];

export const POSITION_NAMES: Record<Position, string> = {
  UTG: 'Under the Gun',
  HJ: 'Hijack',
  CO: 'Cutoff',
  BTN: 'Button',
  SB: 'Small Blind',
  BB: 'Big Blind',
};

export function positionIndex(pos: Position): number {
  return POSITIONS.indexOf(pos);
}

/** Positions that act after `pos` preflop. */
export function positionsAfter(pos: Position): Position[] {
  return POSITIONS.slice(positionIndex(pos) + 1);
}

/** Positions that act before `pos` preflop. */
export function positionsBefore(pos: Position): Position[] {
  return POSITIONS.slice(0, positionIndex(pos));
}

/**
 * True if `a` has position on `b` post-flop.
 * Post-flop order is SB, BB, UTG, HJ, CO, BTN (BTN acts last).
 */
export function isInPositionPostflop(a: Position, b: Position): boolean {
  const postflop: Position[] = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
  return postflop.indexOf(a) > postflop.indexOf(b);
}

export function isPosition(value: string): value is Position {
  return (POSITIONS as readonly string[]).includes(value);
}
