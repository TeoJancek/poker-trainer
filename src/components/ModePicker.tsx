import { MODE_INFO, TRAINING_MODES, type TrainingMode } from '../poker/modes';
import { OptionCard } from './OptionCard';
import { cx } from './theme';

/** Beginner / Standard / Advanced / Custom. `value` is null when something else is picked. */
export function ModePicker({ value, onChange, className }: { value: TrainingMode | null; onChange: (mode: TrainingMode) => void; className?: string }) {
  return (
    <div className={cx('grid grid-cols-2 gap-2.5 xl:grid-cols-4', className)} role="radiogroup" aria-label="Training mode">
      {TRAINING_MODES.map((mode) => (
        <OptionCard
          key={mode}
          title={MODE_INFO[mode].label}
          description={MODE_INFO[mode].description}
          selected={mode === value}
          onSelect={() => onChange(mode)}
          className="min-h-[92px]"
        />
      ))}
    </div>
  );
}
