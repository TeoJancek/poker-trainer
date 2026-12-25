import type { TableView } from '../bots/types';
import type { WeightedCombo } from '../postflop/types';

/**
 * What everyone can still hold, judging by their actions so far; null for players who folded.
 * The viewer's own cards are removed from the other ranges. The viewer's entry is their range as others see it.
 */
export function readRanges(view: TableView): (WeightedCombo[] | null)[] {
  return view.players.map(() => null);
}
