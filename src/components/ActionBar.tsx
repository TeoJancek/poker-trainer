import type { ActionKind, Spot } from '../poker/spots';
import { ActionBar } from './table/ActionBar';
import { ACTION_KEYS, spotBarActions } from './table/spotTable';

export { ACTION_KEYS };

/** The action buttons of a preflop spot. */
export function ActionButtons({ spot, onAction, disabled }: { spot: Spot; onAction: (kind: ActionKind) => void; disabled?: boolean }) {
  return <ActionBar actions={spotBarActions(spot)} onAction={(id) => onAction(id as ActionKind)} disabled={disabled} />;
}
