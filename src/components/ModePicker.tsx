import { MODE_INFO, TRAINING_MODES, type TrainingMode } from '../poker/modes';
import { DEFAULT_DEPTH, type Depth } from '../poker/sizes';
import { modeText } from '../train/train';
import { OptionCard } from './OptionCard';
import { cx } from './theme';

/** Beginner / Standard / Advanced / Custom, inside an <OptionGroup>. `value` is null when something else is picked. */
export function ModePicker({ value, onChange, stack = DEFAULT_DEPTH, className }: { value: TrainingMode | null; onChange: (mode: TrainingMode) => void; stack?: Depth; className?: string }) {
  return (
    <div className={cx('grid grid-cols-2 gap-2.5 xl:grid-cols-4', className)}>
      {TRAINING_MODES.map((mode) => (
        <OptionCard
          key={mode}
          title={MODE_INFO[mode].label}
          description={modeText(mode, stack)}
          selected={mode === value}
          onSelect={() => onChange(mode)}
          className="min-h-[92px]"
        />
      ))}
    </div>
  );
}
