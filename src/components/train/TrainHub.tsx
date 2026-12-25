import { useEffect } from 'react';
import { IconBadge } from '../../design';
import { navigate } from '../../router';
import { updateSettings, useSettings } from '../../state/store';
import { pickedChoices, type TrainSection } from '../../train/train';
import { PlayPicker } from './PlayPicker';
import { PostflopPicker } from './PostflopPicker';
import { PreflopPicker } from './PreflopPicker';
import { SECTION_INFO, SectionSwitch } from './sections';

/** The Train screen: one picker per section. Nothing here deals a hand; only Start and Resume open a drill. */
export function TrainHub({ section: asked, pick }: { section?: TrainSection; pick: string | null }) {
  const { train } = useSettings();
  const section = asked ?? train.section;

  // Remember the section, and select what a link asked for.
  useEffect(() => {
    updateSettings({ train: pickedChoices(train, section, pick) ?? { ...train, section } });
    if (pick) navigate('/train', { section }, { replace: true }); // a reload shouldn't select it again
    // Only when the link changes, so it doesn't undo what you pick afterwards.
  }, [section, pick]);

  const { icon, title, description } = SECTION_INFO[section];
  return (
    <div className="space-y-6">
      <header className="pt-4 topnav:pt-7 short:pt-3">
        <SectionSwitch value={section} className="sm:max-w-96" />
        <div key={section} className="mt-5 flex animate-fade-in items-center gap-3.5">
          <IconBadge icon={icon} size="lg" />
          <div className="min-w-0">
            <div className="eyebrow text-mint">Train</div>
            <h1 className="text-title text-ink">{title}</h1>
          </div>
        </div>
        <p className="mt-2.5 max-w-2xl text-body text-muted">{description}</p>
      </header>
      {section === 'preflop' ? <PreflopPicker /> : section === 'postflop' ? <PostflopPicker /> : <PlayPicker />}
    </div>
  );
}
