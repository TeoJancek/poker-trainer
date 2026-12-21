/** Hand groups for the leak finder: every one of the 169 hand classes is in exactly one group. */
import { ALL_HANDS, parseHandClass, rankIndex, type HandClass } from '../poker/cards';
import { HAND_GROUPS, type HandGroup } from './types';

export const HAND_GROUP_LABELS: Record<HandGroup, { label: string; plural: string; range: string }> = {
  pairSmall: { label: 'Small pairs', plural: 'small pocket pairs', range: '22–66' },
  pairMedium: { label: 'Medium pairs', plural: 'medium pocket pairs', range: '77–TT' },
  pairBig: { label: 'Big pairs', plural: 'big pocket pairs', range: 'JJ–AA' },
  suitedAce: { label: 'Suited aces', plural: 'suited aces', range: 'A2s–AKs' },
  suitedKingQueen: { label: 'Suited kings & queens', plural: 'suited kings and queens', range: 'K2s–KQs, Q2s–QJs' },
  suitedConnector: { label: 'Suited connectors', plural: 'suited connectors and gappers', range: 'JTs–32s, gaps ≤ 2' },
  offsuitBroadway: { label: 'Offsuit broadways', plural: 'offsuit broadways', range: 'ATo+, KTo+, QTo+, JTo' },
  offsuitAce: { label: 'Offsuit aces', plural: 'weak offsuit aces', range: 'A2o–A9o' },
  junk: { label: 'Other hands', plural: 'weak offsuit and gapped hands', range: 'everything else' },
};

const T = rankIndex('T');

export function handGroup(hand: HandClass): HandGroup {
  const { high, low, pair, suited } = parseHandClass(hand);
  const hi = rankIndex(high); // 0 = A … 12 = 2
  const lo = rankIndex(low);
  if (pair) return lo >= rankIndex('6') ? 'pairSmall' : lo >= T ? 'pairMedium' : 'pairBig';
  if (suited) {
    if (high === 'A') return 'suitedAce';
    if (high === 'K' || high === 'Q') return 'suitedKingQueen';
    // J-high and lower: connectors (gap 0), one- and two-gappers.
    return lo - hi <= 3 ? 'suitedConnector' : 'junk';
  }
  if (hi <= T && lo <= T) return 'offsuitBroadway';
  if (high === 'A') return 'offsuitAce';
  return 'junk';
}

/** The hand classes of a group, in grid order. */
export function handsInGroup(group: HandGroup): HandClass[] {
  return ALL_HANDS.filter((h) => handGroup(h) === group);
}

export const isHandGroup = (v: unknown): v is HandGroup => typeof v === 'string' && (HAND_GROUPS as readonly string[]).includes(v);
