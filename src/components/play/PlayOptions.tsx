/** Speed and coach: the same two settings in the Play section and at the table. */
import { SegmentedControl, Switch } from '../../design';
import type { PlaySettings } from '../../play/types';
import { updateSettings, useSettings } from '../../state/store';

export function PlayOptions() {
  const { play } = useSettings();
  const set = (change: Partial<PlaySettings>) => updateSettings({ play: { ...play, ...change } });
  return (
    <div className="divide-y divide-line">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 pb-3.5">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-ink">Speed</div>
          <p className="text-caption text-muted">How long bots think and results stay.</p>
        </div>
        <SegmentedControl
          label="Speed"
          size="sm"
          className="w-48!"
          value={play.speed}
          onChange={(speed) => set({ speed })}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'fast', label: 'Fast' },
          ]}
        />
      </div>
      <div className="flex items-center justify-between gap-4 pt-3.5">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-ink">Coach</div>
          <p className="text-caption text-muted">{play.coach ? 'Grades every decision as you play.' : 'Quiet. Your grades wait in the hand review.'}</p>
        </div>
        <Switch checked={play.coach} onChange={(coach) => set({ coach })} label="Coach at the table" />
      </div>
    </div>
  );
}
