/** The Preflop | Postflop switch at the top of the Train screens. */
import { SegmentedControl } from '../../design';
import { navigate } from '../../router';
import { cx } from '../theme';

export function StreetSwitch({ value, className }: { value: 'preflop' | 'postflop'; className?: string }) {
  return (
    <SegmentedControl
      label="Train preflop or postflop"
      size="sm"
      value={value}
      onChange={(v) => navigate(v === 'preflop' ? '/train' : '/postflop')}
      options={[
        { value: 'preflop', label: 'Preflop' },
        { value: 'postflop', label: 'Postflop' },
      ]}
      className={cx('min-w-0 [&_button]:px-2 sm:[&_button]:px-4', className)}
    />
  );
}
