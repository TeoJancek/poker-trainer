/**
 * Training modes: Beginner / Standard / Advanced / Custom → which spots and hands get dealt.
 */
import type { DealingMode } from './dealer';
import type { DrillConfig } from './drill';
import type { Position } from './positions';
import { DEFAULT_DEPTH, type Depth } from './sizes';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, spotTypesAt, type SpotType } from './spots';

export const TRAINING_MODES = ['beginner', 'standard', 'advanced', 'custom'] as const;
export type TrainingMode = (typeof TRAINING_MODES)[number];

export const MODE_INFO: Record<TrainingMode, { label: string; description: string }> = {
  beginner: {
    label: 'Beginner',
    description: 'Opens and BB defense, clear-cut hands only, simple explanations.',
  },
  standard: {
    label: 'Standard',
    description: 'RFI, vs open, BB defense and vs 3-bet — mixed hands included.',
  },
  advanced: {
    label: 'Advanced',
    description: 'Everything plus limpers, squeezes and 4-bets, focused on close decisions.',
  },
  custom: {
    label: 'Custom',
    description: 'Your own mix of spot types and positions (set in Settings).',
  },
};

export const BEGINNER_SPOT_TYPES: SpotType[] = ['RFI', 'bbDefense'];

/** The user's Custom selection. */
export interface CustomSelection {
  spotTypes: SpotType[];
  positions: Position[];
}

/**
 * The chosen spot types that exist at a depth. Facing an all-in belongs to the spots it comes up in: against an open,
 * in the big blind and after your own raise. When nothing is left, every type of that depth.
 */
export function typesForDepth(types: readonly SpotType[], stack: Depth): SpotType[] {
  if (stack === DEFAULT_DEPTH) return [...types];
  const facing = types.some((t) => t === 'vsOpen' || t === 'bbDefense' || t === 'vs3bet');
  const kept = spotTypesAt(stack).filter((t) => types.includes(t) || (t === 'vsAllin' && facing));
  return kept.length ? kept : spotTypesAt(stack);
}

export function drillForMode(mode: TrainingMode, custom: CustomSelection, stack: Depth = DEFAULT_DEPTH): DrillConfig {
  const drill = deepDrillForMode(mode, custom);
  return stack === DEFAULT_DEPTH ? drill : { ...drill, spotTypes: typesForDepth(drill.spotTypes, stack), stack };
}

function deepDrillForMode(mode: TrainingMode, custom: CustomSelection): DrillConfig {
  const label = MODE_INFO[mode].label;
  switch (mode) {
    case 'beginner':
      return { spotTypes: [...BEGINNER_SPOT_TYPES], positions: [], pureOnly: true, simple: true, label };
    case 'standard':
      return { spotTypes: [...CORE_SPOT_TYPES], positions: [], label };
    case 'advanced':
      return { spotTypes: [...CORE_SPOT_TYPES, ...ADVANCED_SPOT_TYPES], positions: [], label };
    case 'custom':
      return { spotTypes: [...custom.spotTypes], positions: [...custom.positions], label };
  }
}

/** Advanced and Beginner always focus on close / range-edge hands; the others use your preference. */
export function dealingForMode(mode: TrainingMode, preferred: DealingMode): DealingMode {
  return mode === 'advanced' || mode === 'beginner' ? 'close' : preferred;
}

export function isTrainingMode(value: unknown): value is TrainingMode {
  return typeof value === 'string' && (TRAINING_MODES as readonly string[]).includes(value);
}
