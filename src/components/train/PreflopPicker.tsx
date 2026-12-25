import { Card, IconBadge, LinkButton, SectionHeader } from '../../design';
import { CHECKUP_LENGTH } from '../../coach/types';
import { MODE_INFO } from '../../poker/modes';
import { POSITIONS } from '../../poker/positions';
import { SPOT_TYPES, SPOT_TYPE_LABELS } from '../../poker/spots';
import { href, openHref } from '../../router';
import { endTrainerSession, updateSettings, useAppData } from '../../state/store';
import type { Settings } from '../../state/types';
import { QUICK_DRILLS, QUICK_DRILL_IDS, openPreflopSessions, preflopDrill, preflopHref, preflopResumeHref, preflopSessionOf, trainerKey, type TrainChoices } from '../../train/train';
import { ClipboardIcon } from '../icons';
import { ModePicker } from '../ModePicker';
import { OptionCard } from '../OptionCard';
import { OptionGroup } from '../OptionGroup';
import { ResumeList, StartBar } from './parts';

/** "RFI, vs Open · from CO, BTN" */
function customSummary({ spotTypes, positions }: Settings): string {
  const types = spotTypes.length === SPOT_TYPES.length ? 'Every spot' : spotTypes.map((t) => SPOT_TYPE_LABELS[t]).join(', ');
  return positions.length === POSITIONS.length ? types : `${types} · from ${positions.join(', ')}`;
}

export function PreflopPicker() {
  const data = useAppData();
  const { settings, checkup } = data;
  const { train, mode } = settings;
  const pick = (choice: TrainChoices['preflop'], more: Partial<Settings> = {}) => updateSettings({ ...more, train: { ...train, preflop: choice } });

  const drill = preflopDrill(settings);
  const same = preflopSessionOf(data, drill);
  const quick = train.preflop === 'mode' ? null : QUICK_DRILLS[train.preflop];

  const start = () => {
    endTrainerSession(trainerKey(drill));
    openHref(preflopHref(settings));
  };

  return (
    <>
      <ResumeList sessions={openPreflopSessions(data)} hrefFor={preflopResumeHref} onEnd={endTrainerSession} />

      <OptionGroup label="Preflop drill" className="space-y-6">
        <section aria-labelledby="train-modes">
          <SectionHeader id="train-modes" title="Mode" subtitle="A mix of spots at your level." />
          <ModePicker value={quick ? null : mode} onChange={(m) => pick('mode', { mode: m })} />
          {!quick && mode === 'custom' && (
            <p className="mt-2.5 text-caption text-muted">
              {customSummary(settings)}.{' '}
              <a href={href('/settings')} className="relative hit-44 font-semibold text-mint">
                Change in Settings
              </a>
            </p>
          )}
        </section>

        <section aria-labelledby="train-quick">
          <SectionHeader id="train-quick" title="Quick drills" subtitle="One kind of spot, over and over." />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {QUICK_DRILL_IDS.map((id) => (
              <OptionCard key={id} title={QUICK_DRILLS[id].label} description={QUICK_DRILLS[id].description} selected={train.preflop === id} onSelect={() => pick(id)} />
            ))}
          </div>
        </section>
      </OptionGroup>

      <section aria-labelledby="train-checkup">
        <SectionHeader id="train-checkup" title="Test yourself" />
        <Card className="flex flex-wrap items-center gap-3.5">
          <IconBadge icon={ClipboardIcon} tone="info" />
          <div className="min-w-0 flex-[1_1_12rem]">
            <h3 className="text-heading text-ink">Checkup</h3>
            <p className="mt-0.5 text-caption text-muted">
              {checkup
                ? `Hand ${Math.min(checkup.answers.length + 1, checkup.items.length)} of ${checkup.items.length}. Finish it to get your leak report.`
                : `${CHECKUP_LENGTH.full} hands without feedback, then a report on your leaks.`}
            </p>
          </div>
          <LinkButton href={href('/checkup')} size="md" className="max-sm:w-full">
            {checkup ? 'Resume checkup' : 'Open checkup'}
          </LinkButton>
        </Card>
      </section>

      <StartBar
        title={quick ? quick.label : MODE_INFO[mode].label}
        detail={quick ? quick.description : mode === 'custom' ? customSummary(settings) : MODE_INFO[mode].description}
        resume={same?.hands ? { session: same, href: preflopHref(settings) } : undefined}
        onStart={start}
      />
    </>
  );
}
