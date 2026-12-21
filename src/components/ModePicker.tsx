import { MODE_INFO, TRAINING_MODES, type TrainingMode } from '../poker/modes';
import { updateSettings } from '../state/store';
import { CheckIcon } from './icons';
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
              'flex min-h-[92px] flex-col items-start rounded-tile border p-3.5 text-left transition-[background-color,border-color,box-shadow,scale] duration-150 ease-snappy active:scale-[0.98]',
              active
                ? 'border-mint/60 bg-mint-soft shadow-[inset_0_0_0_1px_rgb(62_230_168/0.25),0_10px_30px_-18px_rgb(62_230_168/0.6)]'
                : 'border-line bg-surface-2 can-hover:hover:border-line-strong can-hover:hover:bg-surface-3',
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={cx('text-heading', active && 'text-mint')}>{MODE_INFO[mode].label}</span>
              <span
                className={cx(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
                  active ? 'border-mint bg-mint text-mint-ink' : 'border-line-strong',
                )}
                aria-hidden
              >
                {active && <CheckIcon width={12} height={12} strokeWidth={3.2} />}
              </span>
            </span>
            <span className="mt-1 text-caption leading-snug text-muted">{MODE_INFO[mode].description}</span>
          </button>
        );
      })}
    </div>
  );
}
