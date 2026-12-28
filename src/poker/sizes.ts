/** Stack depths of the charts, and the bet sizes with a short stack. Sizes for 100bb are in spots.ts. */
import type { Position } from './positions';

/** Deepest first, as the pickers show them. */
export const DEPTHS = [100, 40, 25, 15, 10] as const;
export type Depth = (typeof DEPTHS)[number];
export const DEFAULT_DEPTH: Depth = 100;

export const isDepth = (v: unknown): v is Depth => (DEPTHS as readonly unknown[]).includes(v);

/** The charts to use with a stack of `bb`: the closest depth by ratio, so 60bb is nearer to 40 than to 100. */
export function nearestDepth(bb: number): Depth {
  const off = (d: Depth) => Math.abs(Math.log(Math.max(bb, 0.1) / d));
  return DEPTHS.reduce((best, d) => (off(d) < off(best) ? d : best));
}

/** Opens with a short stack: 2.2bb with 40bb, 2bb below, and 2.5bb from the small blind (out of position). */
export function openSizeAt(depth: number, opener: Position): number {
  if (opener === 'SB') return 2.5;
  return depth >= 40 ? 2.2 : 2;
}

/**
 * Re-raises with a short stack. 40bb: about 3x the open, 8bb from the blinds. 25bb: 5bb in position, and all-in from
 * the blinds (a small raise there would put a quarter of the stack in, out of position). 15bb: all-in.
 */
export function threeBetSizeAt(depth: number, opener: Position, threeBettor: Position): number {
  const blind = threeBettor === 'SB' || threeBettor === 'BB';
  if (depth >= 40) return !blind ? 6.5 : opener === 'SB' ? 7.5 : 8;
  return depth >= 25 && !blind ? 5 : depth;
}
