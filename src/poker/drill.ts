/**
 * A drill = which spots to deal from (and how). Used by training modes, quick drills,
 * "drill this spot", lesson quizzes and (later) daily drills.
 */
import { ALL_HANDS, type HandClass } from './cards';
import { isPosition, type Position } from './positions';
import { SPOTS, SPOT_TYPES, SPOT_TYPE_LABELS, getSpot, type Spot, type SpotType } from './spots';

export interface DrillConfig {
  spotTypes: SpotType[];
  /** Hero positions; empty = all. */
  positions: Position[];
  /** If set, only these exact spots. */
  spotIds?: string[];
  /** If set, only these hand classes are dealt (e.g. a leak's hand group). */
  hands?: HandClass[];
  /** Only deal clear-cut hands (main action ≥ 85%). */
  pureOnly?: boolean;
  /** Use beginner-friendly explanations. */
  simple?: boolean;
  /** Name shown in the trainer header (defaults to the spot types). */
  label?: string;
}

export function spotsForDrill(drill: DrillConfig): Spot[] {
  if (drill.spotIds?.length) {
    return drill.spotIds.map(getSpot).filter((s): s is Spot => s !== undefined);
  }
  const byType = SPOTS.filter((s) => drill.spotTypes.includes(s.type));
  const byPos = drill.positions.length ? byType.filter((s) => drill.positions.includes(s.hero)) : byType;
  // If the position filter removes everything (e.g. only BB + RFI), fall back to the type filter.
  return byPos.length ? byPos : byType.length ? byType : [...SPOTS];
}

export function drillLabel(drill: DrillConfig): string {
  if (drill.label) return drill.label;
  if (drill.spotIds?.length === 1) return getSpot(drill.spotIds[0])?.title ?? 'Drill';
  if (drill.spotTypes.length === SPOT_TYPES.length) return 'Mixed';
  return drill.spotTypes.map((t) => SPOT_TYPE_LABELS[t]).join(' + ');
}

const list = (v: string | null) => (v ? v.split(',').map((x) => x.trim().replace(/ /g, '+')).filter(Boolean) : []);

/**
 * Parse a drill from URL params:
 *   ?type=RFI | ?type=mixed | ?type=bbDefense,vsOpen   spot types
 *   ?spot=vsOpen:BTN:CO | ?spots=a,b                    exact spots
 *   &pos=BB,SB   hero positions · &hands=K9s,KTs   hand classes · &label=…   header name
 * Returns undefined when the URL doesn't name a drill (the training mode decides).
 */
export function drillFromParams(params: URLSearchParams): DrillConfig | undefined {
  // '+' in multi-way ids ("HJ+CO") decodes to a space if a link didn't encode it.
  const spotIds = [...list(params.get('spot')), ...list(params.get('spots'))].filter((id) => getSpot(id));
  const typeParam = params.get('type');
  const types = list(typeParam).filter((t): t is SpotType => (SPOT_TYPES as readonly string[]).includes(t));
  let drill: DrillConfig | undefined;
  if (spotIds.length) drill = { spotTypes: [...SPOT_TYPES], positions: [], spotIds };
  else if (typeParam === 'mixed') drill = { spotTypes: [...SPOT_TYPES], positions: [] };
  else if (types.length) drill = { spotTypes: types, positions: [] };
  if (!drill) return undefined;
  const positions = list(params.get('pos')).filter(isPosition);
  if (positions.length && !spotIds.length) drill.positions = positions;
  const hands = list(params.get('hands')).filter((h) => ALL_HANDS.includes(h));
  if (hands.length) drill.hands = hands;
  const label = params.get('label');
  if (label) drill.label = label;
  return drill;
}

/** The inverse of drillFromParams (for links such as a leak's "Fix it"). */
export function drillToParams(drill: DrillConfig): Record<string, string> {
  const params: Record<string, string> = {};
  if (drill.spotIds?.length) params.spots = drill.spotIds.join(',');
  else params.type = drill.spotTypes.length === SPOT_TYPES.length ? 'mixed' : drill.spotTypes.join(',');
  if (!drill.spotIds?.length && drill.positions.length) params.pos = drill.positions.join(',');
  if (drill.hands?.length) params.hands = drill.hands.join(',');
  if (drill.label) params.label = drill.label;
  return params;
}
