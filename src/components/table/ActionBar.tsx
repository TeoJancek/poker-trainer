import type { ActionBarProps } from './types';

/** Placeholder until the design pass. */
export function ActionBar({ actions, onAction, disabled }: ActionBarProps) {
  return (
    <div>
      {actions.map((a) => (
        <button key={a.id} type="button" disabled={disabled} onClick={() => onAction(a.id)}>
          {a.label} {a.detail}
        </button>
      ))}
    </div>
  );
}
