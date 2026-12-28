/** Where the ranges of each depth come from, for the notes in the app. */
import type { Depth } from '../sizes';

export interface RangeBasis {
  label: 'Approximation' | 'Calculated';
  text: string;
}

/** What every short-stack range assumes: the blinds of the Sit & Go. */
export const SHORT_ASSUMPTION = 'Blinds 0.5/1bb and no ante, like the Sit & Go. Prize money doesn’t count.';

const APPROXIMATE: RangeBasis = { label: 'Approximation', text: `From a simplified model and by hand, not solver output. ${SHORT_ASSUMPTION}` };

export const RANGE_BASIS: Record<Depth, RangeBasis> = {
  100: { label: 'Approximation', text: 'Simplified 100bb cash game charts, not solver output. Blinds 0.5/1bb and no ante.' },
  40: APPROXIMATE,
  25: APPROXIMATE,
  15: APPROXIMATE,
  10: { label: 'Calculated', text: `A Nash equilibrium for all-in or fold: nobody can win more chips by playing differently. ${SHORT_ASSUMPTION}` },
};
