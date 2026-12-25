/** How the four postflop drills and the matchups are presented in the app. */
import { POSTFLOP_DRILL_LABELS, postflopDrillToParams } from '../../postflop/drill';
import type { Matchup, PostflopDrill, PostflopDrillConfig, PostflopRecord } from '../../postflop/types';
import { RESULT_SCORE } from '../../poker/grading';
import { href } from '../../router';
import type { IconComponent } from '../icons';
import { BoltIcon, ShieldIcon, TargetIcon, TrophyIcon } from '../icons';

/** `short` is the drill's name on the question (also what postflopDrillLabel gives for a single drill). */
export const POSTFLOP_DRILL_INFO: Record<PostflopDrill, { label: string; short: string; description: string; icon: IconComponent }> = {
  cbet: { label: 'C-bet the flop', short: POSTFLOP_DRILL_LABELS.cbet, description: 'You raised before the flop. Bet, and how big, or check?', icon: BoltIcon },
  vsCbet: { label: 'Facing a c-bet', short: POSTFLOP_DRILL_LABELS.vsCbet, description: 'The raiser bets the flop. Fold, call or raise?', icon: ShieldIcon },
  turn: { label: 'Turn play', short: POSTFLOP_DRILL_LABELS.turn, description: 'One card to come. Keep betting, slow down or fight back?', icon: TargetIcon },
  river: { label: 'River decisions', short: POSTFLOP_DRILL_LABELS.river, description: 'No more cards. Value bet, bluff, call or let it go?', icon: TrophyIcon },
};

export const MATCHUP_LABELS: Record<Matchup, string> = {
  BTNvBB: 'BTN vs BB',
  COvBB: 'CO vs BB',
  COvBTN: 'CO vs BTN',
};

/** Link to a postflop drill. Always opens the trainer (no parameters would open the hub). */
export function postflopHref(drill: PostflopDrillConfig): string {
  const params = postflopDrillToParams(drill);
  return href('/postflop', Object.keys(params).length > 0 ? params : { start: '1' });
}

/** Accuracy (0..100, OK counts half) over some postflop answers. */
export function postflopAccuracy(records: readonly PostflopRecord[]): number | null {
  if (records.length === 0) return null;
  return Math.round((records.reduce((sum, r) => sum + RESULT_SCORE[r.result], 0) / records.length) * 100);
}
