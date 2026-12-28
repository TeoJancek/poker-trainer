import { RANGE_BASIS } from '../poker/ranges/basis';
import { DEPTHS, type Depth } from '../poker/sizes';
import { SegmentedControl } from '../design';

/** 100bb / 40bb / 25bb / 15bb / 10bb, with where the ranges of that depth come from. Picking one only changes the choice. */
export function StackPicker({ value, onChange }: { value: Depth; onChange: (stack: Depth) => void }) {
  const { label, text } = RANGE_BASIS[value];
  return (
    <>
      <SegmentedControl
        label="Stack depth in big blinds"
        // Five options: less padding, so "100bb" fits on a phone.
        className="[&>button]:px-1"
        value={String(value)}
        onChange={(v) => onChange(DEPTHS.find((d) => String(d) === v)!)}
        options={DEPTHS.map((d) => ({ value: String(d), label: `${d}bb` }))}
      />
      <p className="mt-2.5 text-caption text-muted">
        <span className="font-semibold text-ink">{label}.</span> {text}
      </p>
    </>
  );
}
