import { useRef, useState, type ChangeEvent } from 'react';
import { PageHeader } from '../components/AppShell';
import { ModePicker } from '../components/ModePicker';
import { PlayingCard } from '../components/PlayingCard';
import { Button, Chip, Panel, SectionTitle, Segmented, Toggle } from '../components/ui';
import type { DealingMode } from '../poker/dealer';
import { POSITIONS, type Position } from '../poker/positions';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPES, SPOT_TYPE_LABELS, type SpotType } from '../poker/spots';
import { exportFileName, exportPayload, parseAppData } from '../state/persistence';
import { getAppData, replaceAll, resetProgress, updateSettings, useAppData } from '../state/store';

function toggle<T>(list: T[], item: T): T[] {
  const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  return next.length ? next : list; // never allow an empty selection
}

export function SettingsScreen() {
  const data = useAppData();
  const { settings } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const allTypes = settings.spotTypes.length === SPOT_TYPES.length;
  const lessonCount = Object.keys(data.lessons).length;

  const onExport = () => {
    const blob = new Blob([exportPayload(getAppData())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ ok: true, text: `Exported ${getAppData().history.length} hands.` });
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = parseAppData(JSON.parse(await file.text()));
      const ok = window.confirm(
        `Import ${imported.history.length} hands (rating ${Math.round(imported.rating)})?\n\nThis REPLACES the progress on this device.`,
      );
      if (!ok) return;
      replaceAll(imported);
      setMessage({ ok: true, text: `Imported ${imported.history.length} hands.` });
    } catch (err) {
      setMessage({ ok: false, text: `Import failed: ${err instanceof Error ? err.message : 'invalid file'}` });
    }
  };

  const onReset = () => {
    if (window.confirm('Reset all progress (history, rating, streaks, lessons)? Settings are kept. This cannot be undone.')) {
      resetProgress();
      setMessage({ ok: true, text: 'Progress reset.' });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" />

      <Panel className="space-y-5">
        <SectionTitle>Training mode — “Start training”</SectionTitle>
        <ModePicker value={settings.mode} />

        {settings.mode === 'custom' ? (
          <>
            <div>
              <div className="mb-2 text-sm font-semibold">Spot types</div>
              <div className="flex flex-wrap gap-2">
                <Chip active={allTypes} onClick={() => updateSettings({ spotTypes: [...SPOT_TYPES] })}>
                  Mixed (all)
                </Chip>
                {[CORE_SPOT_TYPES, ADVANCED_SPOT_TYPES].flat().map((t) => (
                  <Chip
                    key={t}
                    active={!allTypes && settings.spotTypes.includes(t)}
                    onClick={() =>
                      updateSettings({ spotTypes: allTypes ? [t] : toggle<SpotType>(settings.spotTypes, t) })
                    }
                  >
                    {SPOT_TYPE_LABELS[t]}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold">Your positions</div>
              <div className="flex flex-wrap gap-2">
                {POSITIONS.map((p) => (
                  <Chip key={p} active={settings.positions.includes(p)} onClick={() => updateSettings({ positions: toggle<Position>(settings.positions, p) })}>
                    {p}
                  </Chip>
                ))}
              </div>
              <p className="mt-2 text-xs text-faint">
                Only spots where you are in one of these seats are dealt (the BB only appears in BB spots).
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">
            Choose{' '}
            <button type="button" className="font-semibold text-mint hover:underline" onClick={() => updateSettings({ mode: 'custom' })}>
              Custom
            </button>{' '}
            to pick spot types and positions yourself.
          </p>
        )}

        <div>
          <div className="mb-2 text-sm font-semibold">Dealing</div>
          <Segmented<DealingMode>
            value={settings.dealing}
            onChange={(dealing) => updateSettings({ dealing })}
            options={[
              { value: 'close', label: 'Close decisions' },
              { value: 'realistic', label: 'Realistic random' },
            ]}
          />
          <p className="mt-2 text-xs text-faint">
            {settings.dealing === 'close'
              ? 'Borderline and mixed hands come up much more often than obvious folds and premiums.'
              : 'Hands are dealt exactly as often as in a real game.'}{' '}
            Used by Standard, Custom, quick drills and lessons; Beginner and Advanced always focus on close decisions.
          </p>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>Learn</SectionTitle>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold">Unlock all lessons</div>
            <div className="text-sm text-muted">Skip ahead without passing each quiz first.</div>
          </div>
          <Toggle label="Unlock all lessons" checked={settings.unlockAllLessons} onChange={(unlockAllLessons) => updateSettings({ unlockAllLessons })} />
        </div>
      </Panel>

      <Panel>
        <SectionTitle>Display</SectionTitle>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold">4-colour deck</div>
            <div className="text-sm text-muted">Blue diamonds, green clubs.</div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden gap-1.5 sm:flex">
              {(['s', 'h', 'd', 'c'] as const).map((suit, i) => (
                <PlayingCard key={`${suit}${settings.fourColorDeck}`} size="sm" card={{ rank: 'A', suit }} fourColor={settings.fourColorDeck} index={i % 2} />
              ))}
            </div>
            <Toggle label="4-colour deck" checked={settings.fourColorDeck} onChange={(fourColorDeck) => updateSettings({ fourColorDeck })} />
          </div>
        </div>
      </Panel>

      <Panel className="space-y-4">
        <SectionTitle>Progress</SectionTitle>
        <p className="text-sm text-muted">
          Progress is saved on this device ({data.history.length} hands, {lessonCount} {lessonCount === 1 ? 'lesson' : 'lessons'} played).
          Export it to a file and import it on your other devices.
        </p>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <Button onClick={onExport}>Export progress</Button>
          <Button onClick={() => fileRef.current?.click()}>Import progress</Button>
          <Button variant="danger" onClick={onReset}>
            Reset progress
          </Button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImport} />
        {message && (
          <p className={message.ok ? 'text-sm text-good' : 'text-sm text-bad'} role="status">
            {message.text}
          </p>
        )}
      </Panel>

      <Panel>
        <SectionTitle>About</SectionTitle>
        <p className="text-sm leading-relaxed text-muted">
          6-max No-Limit Hold’em cash, 100bb stacks, 2.5bb opens (3bb from the SB). The ranges are simplified approximations of
          GTO-style charts, not solver output — the limper, squeeze and 4-bet ranges especially. Install the app from your browser’s share / install menu to use it offline.
        </p>
      </Panel>
    </div>
  );
}
