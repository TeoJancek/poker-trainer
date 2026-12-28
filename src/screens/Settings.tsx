import { useRef, useState, type ChangeEvent } from 'react';
import { PageHeader } from '../components/AppShell';
import { downloadProgress } from '../components/downloadProgress';
import { ModePicker } from '../components/ModePicker';
import type { TrainingMode } from '../poker/modes';
import { OptionGroup } from '../components/OptionGroup';
import { SoundSettings } from '../components/settings/SoundSettings';
import { PlayingCard } from '../components/PlayingCard';
import {
  Badge,
  Button,
  Card,
  Chip,
  SectionHeader,
  SegmentedControl,
  Switch,
  CheckCircleIcon,
  AlertCircleIcon,
  DownloadIcon,
  UploadIcon,
  TrashIcon,
  type IconComponent,
} from '../design';
import type { DealingMode } from '../poker/dealer';
import { POSITIONS, type Position } from '../poker/positions';
import { ADVANCED_SPOT_TYPES, CORE_SPOT_TYPES, SPOT_TYPES, SPOT_TYPE_LABELS, type SpotType } from '../poker/spots';
import { parseAppData } from '../state/persistence';
import { getAppData, getStorageProblem, getUnreadableSave, replaceAll, canReplaceProgress, resetProgress, savesSettled, updateSettings, useAppData, useStorageProblem } from '../state/store';

function toggle<T>(list: T[], item: T): T[] {
  const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  return next.length ? next : list; // never allow an empty selection
}

export function SettingsScreen() {
  const data = useAppData();
  const { settings } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const problem = useStorageProblem();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const allTypes = settings.spotTypes.length === SPOT_TYPES.length;
  const lessonCount = Object.keys(data.lessons).length;
  const saved: { label: string; value: number }[] = [
    { label: 'hands', value: data.history.length },
    { label: 'postflop hands', value: data.postflop.records.length },
    {
      label: data.reports.length === 1 ? 'checkup' : 'checkups',
      value: data.reports.length,
    },
    { label: 'review cards', value: Object.keys(data.review.cards).length },
    { label: 'drill days', value: Object.keys(data.daily.days).length },
    { label: lessonCount === 1 ? 'lesson' : 'lessons', value: lessonCount },
    { label: 'badges', value: Object.keys(data.badges).length },
  ];

  const onExport = () => {
    const untouched = getUnreadableSave() !== null;
    downloadProgress();
    setMessage({ ok: true, text: untouched ? 'Downloaded a copy of your saved progress.' : `Exported ${getAppData().history.length} hands.` });
  };

  /** Import and reset replace everything, but the result can still fail to save. */
  const reportReplaced = async (text: string) => {
    await savesSettled();
    setMessage(getStorageProblem() ? { ok: false, text: `${text} But it couldn’t be saved on this device.` } : { ok: true, text });
  };

  const unreadableNote =
    problem === 'unreadable' ? '\n\nThe saved progress that can’t be read will be gone for good. Export a copy first if you may want to recover it.' : '';

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = parseAppData(JSON.parse(await file.text()));
      const checkups = imported.reports.length;
      const ok = window.confirm(
        `Import ${imported.history.length} hands, ${checkups} ${checkups === 1 ? 'checkup' : 'checkups'} and ${Object.keys(imported.review.cards).length} review cards (rating ${Math.round(imported.rating)})?\n\nThis REPLACES the progress on this device.${unreadableNote}`,
      );
      if (!ok) return;
      replaceAll(imported);
      await reportReplaced(`Imported ${imported.history.length} hands and ${checkups} ${checkups === 1 ? 'checkup' : 'checkups'}.`);
    } catch (err) {
      setMessage({
        ok: false,
        text: `Import failed: ${err instanceof Error ? err.message : 'invalid file'}`,
      });
    }
  };

  const onReset = () => {
    if (
      window.confirm(
        `Reset all progress — history, rating, streaks, lessons, checkups, review deck, daily drill and badges? Settings are kept. This cannot be undone.${unreadableNote}`,
      )
    ) {
      resetProgress();
      void reportReplaced('Progress reset.');
    }
  };

  // Also selects it in Train, where a quick drill may be picked instead.
  const pickMode = (mode: TrainingMode) => updateSettings({ mode, train: { ...settings.train, preflop: 'mode' } });

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" />

      <Card className="space-y-5">
        <SectionHeader title="Training mode" subtitle="The mode that’s picked in Train." className="mb-0" />
        <OptionGroup label="Training mode">
          <ModePicker value={settings.mode} onChange={pickMode} />
        </OptionGroup>

        {settings.mode === 'custom' ? (
          <>
            <div>
              <div className="mb-2 text-sm font-semibold">Spot types</div>
              <div className="flex flex-wrap gap-2">
                <Chip selected={allTypes} onClick={() => updateSettings({ spotTypes: [...SPOT_TYPES] })}>
                  Mixed (all)
                </Chip>
                {[CORE_SPOT_TYPES, ADVANCED_SPOT_TYPES].flat().map((t) => (
                  <Chip
                    key={t}
                    selected={!allTypes && settings.spotTypes.includes(t)}
                    onClick={() =>
                      updateSettings({
                        spotTypes: allTypes ? [t] : toggle<SpotType>(settings.spotTypes, t),
                      })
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
                  <Chip
                    key={p}
                    selected={settings.positions.includes(p)}
                    onClick={() =>
                      updateSettings({
                        positions: toggle<Position>(settings.positions, p),
                      })
                    }
                  >
                    {p}
                  </Chip>
                ))}
              </div>
              <p className="mt-2 text-caption text-faint">
                Only spots where you are in one of these seats are dealt (the BB only appears in BB spots).
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">
            Choose{' '}
            <button
              type="button"
              className="relative hit-44 font-semibold text-mint underline-offset-2 hover:underline"
              onClick={() => pickMode('custom')}
            >
              Custom
            </button>{' '}
            to pick spot types and positions yourself.
          </p>
        )}

        <div>
          <div className="mb-2 text-sm font-semibold">Dealing</div>
          <SegmentedControl<DealingMode>
            label="Dealing"
            value={settings.dealing}
            onChange={(dealing) => updateSettings({ dealing })}
            options={[
              { value: 'close', label: 'Close decisions' },
              { value: 'realistic', label: 'Realistic random' },
            ]}
          />
          <p className="mt-2 text-caption text-faint">
            {settings.dealing === 'close'
              ? 'Borderline and mixed hands come up much more often than obvious folds and premiums.'
              : 'Hands are dealt exactly as often as in a real game.'}{' '}
            Used by Standard, Custom, quick drills and lessons; Beginner and Advanced always focus on close decisions.
          </p>
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <SectionHeader title="Learn" />
          <div className="flex min-h-14 items-center justify-between gap-4">
            <div>
              <div className="font-semibold">Unlock all lessons</div>
              <div className="text-caption text-muted">Skip ahead without passing each quiz first.</div>
            </div>
            <Switch
              label="Unlock all lessons"
              checked={settings.unlockAllLessons}
              onChange={(unlockAllLessons) => updateSettings({ unlockAllLessons })}
            />
          </div>
        </Card>

        <Card>
          <SectionHeader title="Display" />
          <div className="flex min-h-14 items-center justify-between gap-4">
            <div>
              <div className="font-semibold">4-colour deck</div>
              <div className="text-caption text-muted">Blue diamonds, green clubs.</div>
            </div>
            <div className="flex items-center gap-4">
              <div className="hidden gap-1.5 sm:flex">
                {(['s', 'h', 'd', 'c'] as const).map((suit, i) => (
                  <PlayingCard
                    key={`${suit}${settings.fourColorDeck}`}
                    size="sm"
                    card={{ rank: 'A', suit }}
                    fourColor={settings.fourColorDeck}
                    index={i % 2}
                  />
                ))}
              </div>
              <Switch
                label="4-colour deck"
                checked={settings.fourColorDeck}
                onChange={(fourColorDeck) => updateSettings({ fourColorDeck })}
              />
            </div>
          </div>
        </Card>
      </div>

      <SoundSettings />

      <Card className="space-y-4">
        <SectionHeader title="Your progress" className="mb-0" />
        <p className="text-sm text-muted">
          Everything is saved on this device — hands, rating and streaks, lesson scores, checkups and leak reports, the review deck, the
          Daily Drill calendar and badges. Export it to a file and import it on your other devices (older export files still work).
        </p>
        <ul className="flex flex-wrap gap-2" aria-label="Saved on this device">
          {saved.map((x) => (
            <li key={x.label}>
              <Badge tone={x.value > 0 ? 'mint' : 'neutral'} size="sm">
                <span className="font-bold">{x.value.toLocaleString()}</span> {x.label}
              </Badge>
            </li>
          ))}
        </ul>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <Button onClick={onExport} leadingIcon={<DownloadIcon />}>
            Export progress
          </Button>
          <Button onClick={() => fileRef.current?.click()} disabled={!canReplaceProgress()} leadingIcon={<UploadIcon />}>
            Import progress
          </Button>
          <Button variant="danger" onClick={onReset} disabled={!canReplaceProgress()} leadingIcon={<TrashIcon />}>
            Reset progress
          </Button>
        </div>
        <p className="text-caption text-faint">
          {problem === 'newer'
            ? 'Import and reset are off because the progress on this device is from a newer version of the app. Reload to update.'
            : problem === 'unavailable'
              ? 'Import and reset are off because your saved progress can’t be opened right now. Close the app and open it again.'
              : 'Reset clears history, rating, streaks, lessons, checkups, review deck, daily drill and badges. Settings are kept.'}
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImport} />
        {message && <StatusLine ok={message.ok} text={message.text} />}
      </Card>

      <Card>
        <SectionHeader title="About" />
        <p className="text-sm leading-relaxed text-muted">
          <b className="font-semibold text-ink">Streetwise</b> trains the whole hand in 6-max No-Limit Hold’em cash games: 100bb stacks, 2.5bb
          opens (3bb from the SB). The preflop ranges are simplified approximations of GTO-style charts. For
          Sit & Gos there are ranges for 40, 25, 15 and 10bb (blinds 0.5/1bb, no ante): the 10bb ones are calculated, the others are
          approximations. The postflop coach estimates
          equity against likely ranges. All of it is study advice, not solver output. Install the app from your browser’s share / install menu to
          use it offline.
        </p>
      </Card>
    </div>
  );
}

function StatusLine({ ok, text }: { ok: boolean; text: string }) {
  const Icon: IconComponent = ok ? CheckCircleIcon : AlertCircleIcon;
  return (
    <p role="status" className={`flex animate-fade-in items-center gap-2 text-sm font-semibold ${ok ? 'text-success' : 'text-danger'}`}>
      <Icon width={18} height={18} /> {text}
    </p>
  );
}
