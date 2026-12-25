import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Card, SectionHeader, Switch } from '../../design';
import { sound } from '../../sound';
import type { SoundSettings as SoundSettingsData } from '../../sound/types';
import { getAppData, updateSettings, useSettings } from '../../state/store';
import { cx } from '../theme';

const update = (patch: Partial<SoundSettingsData>) => updateSettings({ sound: { ...getAppData().settings.sound, ...patch } });

/** Settings card: sound on/off, volume, and separate toggles for UI and game sounds. */
export function SoundSettings() {
  const { enabled, volume, ui, game } = useSettings().sound;
  return (
    <Card>
      <SectionHeader title="Sound" />
      <ToggleRow title="Sound effects" hint="Short, quiet sounds while you play." checked={enabled} onChange={(v) => update({ enabled: v })} />
      <VolumeSlider volume={volume} disabled={!enabled} />
      <ToggleRow title="UI sounds" hint="Taps, answers and celebrations." checked={ui} disabled={!enabled} onChange={(v) => update({ ui: v })} />
      <ToggleRow title="Game sounds" hint="Cards, chips and actions." checked={game} disabled={!enabled} onChange={(v) => update({ game: v })} />
    </Card>
  );
}

interface ToggleRowProps {
  title: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ title, hint, checked, disabled, onChange }: ToggleRowProps) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4">
      <div className={cx(disabled && 'opacity-50')}>
        <div className="font-semibold">{title}</div>
        <div className="text-caption text-muted">{hint}</div>
      </div>
      <Switch label={title} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
  );
}

/** The fill ends under the middle of the 24px thumb. */
const TRACK_FILL =
  'linear-gradient(to right, var(--color-mint) calc(12px + (100% - 24px) * var(--fill)), var(--color-surface-3) calc(12px + (100% - 24px) * var(--fill)))';

const SLIDER = cx(
  'mt-1 block h-11 w-full cursor-pointer touch-pan-y appearance-none rounded-control bg-transparent disabled:cursor-default',
  '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-(image:--track)',
  '[&::-webkit-slider-thumb]:-mt-2 [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_2px_6px_rgb(0_0_0/0.4)]',
  '[&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-(image:--track)',
  '[&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_2px_6px_rgb(0_0_0/0.4)]',
);

function VolumeSlider({ volume, disabled }: { volume: number; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  /** The position while dragging. Saved on release only: every save writes all progress. */
  const [draft, setDraft] = useState<number | null>(null);
  const percent = draft ?? Math.round(volume * 100);

  // The browser's own `change` event = the value was committed (release, key press, screen reader). React's onChange is `input`.
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const onCommit = () => {
      update({ volume: Number(input.value) / 100 });
      setDraft(null);
      const { sound: next } = getAppData().settings;
      sound.configure(next); // now, so the sample already has the new volume
      sound.play(next.game ? 'chip' : 'ok');
    };
    input.addEventListener('change', onCommit);
    return () => input.removeEventListener('change', onCommit);
  }, []);

  return (
    <div className={cx('py-1.5', disabled && 'opacity-50')}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor="sound-volume" className="font-semibold">
          Volume
        </label>
        <span className="tabular text-sm font-semibold text-muted" aria-hidden>
          {percent}%
        </span>
      </div>
      <input
        ref={ref}
        id="sound-volume"
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        disabled={disabled}
        aria-valuetext={`${percent}%`}
        onChange={(e) => setDraft(Number(e.target.value))}
        onBlur={() => setDraft(null)}
        className={SLIDER}
        style={{ '--fill': percent / 100, '--track': TRACK_FILL } as CSSProperties}
      />
    </div>
  );
}
