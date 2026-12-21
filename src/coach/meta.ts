/** Labels and links shared by the coach screens. */
import type { SpotType } from '../poker/spots';
import type { Direction, Severity, VillainBucket } from './types';
import type { Position } from '../poker/positions';

/** The lesson that teaches each spot type (ids from src/learn/lessons.ts). */
export const SPOT_TYPE_LESSON: Record<SpotType, string> = {
  RFI: 'rfi',
  vsOpen: 'vs-open',
  bbDefense: 'bb-defense',
  vs3bet: 'vs-3bet',
  vsLimp: 'limpers',
  bbVsLimp: 'limpers',
  squeeze: 'squeeze',
  vs4bet: '4bets',
  cold4bet: '4bets',
};
/** Position-only or hand-group-only leaks link here. */
export const DEFAULT_LESSON = 'positions-grid';

export const DIRECTION_LABELS: Record<Direction, { label: string; verb: string }> = {
  tooTight: { label: 'Too tight', verb: 'fold' },
  tooLoose: { label: 'Too loose', verb: 'play' },
  tooPassive: { label: 'Too passive', verb: 'just call with' },
  tooAggressive: { label: 'Too aggressive', verb: 'raise' },
};

export const SEVERITY_LABELS: Record<Severity, string> = { big: 'Big leak', medium: 'Medium leak', small: 'Small leak' };

export const VILLAIN_BUCKET_LABELS: Record<VillainBucket, string> = { early: 'early-position', late: 'late-position', blind: 'small-blind' };

export function villainBucket(villain: Position | undefined): VillainBucket | undefined {
  if (!villain) return undefined;
  if (villain === 'UTG' || villain === 'HJ') return 'early';
  if (villain === 'CO' || villain === 'BTN') return 'late';
  if (villain === 'SB') return 'blind';
  return undefined; // the BB is never the opener / main villain
}
