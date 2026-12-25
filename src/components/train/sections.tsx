/** How the Train sections look, and the switch between them. Switching only ever opens a section's picker. */
import { useEffect } from 'react';
import { SegmentedControl, buttonClass, cx } from '../../design';
import { navigate } from '../../router';
import { getAppData, updateSettings } from '../../state/store';
import { TRAIN_SECTIONS, hubHref, type TrainSection } from '../../train/train';
import { BoardIcon, CardsIcon, ChipsIcon, ChevronLeftIcon, type IconComponent } from '../icons';

export const SECTION_INFO: Record<TrainSection, { title: string; description: string; icon: IconComponent }> = {
  preflop: { title: 'Preflop', description: 'Two cards, one decision: fold, call or raise. Instant feedback on every hand.', icon: CardsIcon },
  postflop: { title: 'Postflop', description: 'Flop, turn and river in heads-up pots, 100bb deep. A coach grades every option.', icon: BoardIcon },
  play: { title: 'Play', description: 'Whole hands against bots with their own styles. Play money, with a coach who grades every decision.', icon: ChipsIcon },
};

export function SectionSwitch({ value, size, className }: { value: TrainSection; size?: 'sm' | 'md'; className?: string }) {
  return (
    <SegmentedControl
      label="Train section"
      size={size}
      value={value}
      onChange={(section) => navigate('/train', { section })}
      options={TRAIN_SECTIONS.map((s) => ({ value: s, label: SECTION_INFO[s].title, icon: SECTION_INFO[s].icon }))}
      // Three words need the room on the smallest phones: no icons there.
      className={cx('[&_button]:px-1.5 max-[379px]:[&_svg]:hidden', className)}
    />
  );
}

/** Above a running drill: back to its section's picker, or over to another section. Hidden on phone landscape, where height is short. */
export function SessionBar({ section }: { section: TrainSection }) {
  // A link can open a drill of the other section: the Train tab then goes back to that one.
  useEffect(() => {
    const { train } = getAppData().settings;
    if (train.section !== section) updateSettings({ train: { ...train, section } });
  }, [section]);
  return (
    <div className="flex items-center gap-2 pt-3 topnav:pt-5 short:hidden">
      <a href={hubHref(section)} aria-label={`Back to ${SECTION_INFO[section].title} drills`} className={buttonClass({ size: 'sm', iconOnly: true, className: 'size-11! shrink-0' })}>
        <ChevronLeftIcon width={20} height={20} />
      </a>
      <SectionSwitch value={section} size="sm" className="min-w-0 flex-1 sm:max-w-92" />
    </div>
  );
}
