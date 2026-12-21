/**
 * A drill = which spots to deal from. Used by "Start training", quick drills, "drill this spot"
 * and (later) daily drills / lesson quizzes.
 */
import type { Position } from './positions';
import { SPOTS, SPOT_TYPES, SPOT_TYPE_LABELS, getSpot, type Spot, type SpotType } from './spots';

export interface DrillConfig {
  spotTypes: SpotType[];
  /** Hero positions; empty = all. */
  positions: Position[];
  /** If set, only these exact spots. */
  spotIds?: string[];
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
  if (drill.spotIds?.length === 1) return getSpot(drill.spotIds[0])?.title ?? 'Drill';
  if (drill.spotTypes.length === SPOT_TYPES.length) return 'Mixed';
  return drill.spotTypes.map((t) => SPOT_TYPE_LABELS[t]).join(' + ');
}

/** Parse drill from URL params: ?type=RFI | ?type=mixed | ?spot=vsOpen:BTN:CO | (none = settings). */
export function drillFromParams(
  params: URLSearchParams,
  fallback: DrillConfig,
): DrillConfig {
  const spot = params.get('spot');
  if (spot && getSpot(spot)) return { spotTypes: [...SPOT_TYPES], positions: [], spotIds: [spot] };
  const type = params.get('type');
  if (type === 'mixed') return { spotTypes: [...SPOT_TYPES], positions: [] };
  if (type && (SPOT_TYPES as readonly string[]).includes(type)) {
    return { spotTypes: [type as SpotType], positions: [] };
  }
  return fallback;
}
