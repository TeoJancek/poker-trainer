/** Links from a graded decision to a drill of the same spot. */
import { getSpot } from '../../poker/spots';
import type { LiveGrade } from '../../play/types';
import { parseScenario } from '../../postflop/scenario';
import { href } from '../../router';
import { postflopHref } from '../../train/train';
import { MATCHUP_LABELS, POSTFLOP_DRILL_INFO } from '../postflop/drills';

/** Null when no drill covers the decision. */
export function practiceLink(training: LiveGrade['training']): { href: string; label: string } | null {
  if (!training) return null;
  if (training.kind === 'preflop') {
    const spot = getSpot(training.spotId);
    return spot ? { href: href('/train', { spot: spot.id }), label: spot.title } : null;
  }
  const scenario = parseScenario(training.scenarioId);
  if (!scenario) return null;
  const { drill, matchup, role } = scenario;
  return { href: postflopHref({ drills: [drill], matchups: [matchup], roles: [role] }), label: `${POSTFLOP_DRILL_INFO[drill].short}, ${MATCHUP_LABELS[matchup]}` };
}
