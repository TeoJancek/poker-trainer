import { MODE_INFO, TRAINING_MODES, type TrainingMode } from '../poker/modes';
import { updateSettings } from '../state/store';
import { cx } from './theme';

/** Beginner / Standard / Advanced / Custom. Saves the choice (it is remembered). */
export function ModePicker({ value, className }: { value: TrainingMode; className?: string }) {
  return (
    <div className={cx('grid grid-cols-2 gap-2.5 lg:grid-cols-4', className)} role="radiogroup" aria-label="Training mode">
      {TRAINING_MODES.map((mode) => {
        const active = mode === value;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => updateSettings({ mode })}
            className={cx(
              'flex min-h-[92px] flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.98]',
              active ? 'border-mint/60 bg-mint/10 ring-1 ring-mint/30' : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3',
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={cx('text-[16px] font-bold', active && 'text-mint')}>{MODE_INFO[mode].label}</span>
              <span
                className={cx('flex size-4 shrink-0 items-center justify-center rounded-full border-2', active ? 'border-mint' : 'border-line-strong')}
                aria-hidden
              >
                {active && <span className="size-1.5 rounded-full bg-mint" />}
              </span>
            </span>
            <span className="mt-1 text-xs leading-snug text-muted">{MODE_INFO[mode].description}</span>
          </button>
        );
      })}
    </div>
  );
}
