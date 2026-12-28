import { Card, IconBadge, LinkButton, SectionHeader } from '../../design';
import { CHECKUP_LENGTH } from '../../coach/types';
import { MODE_INFO, typesForDepth } from '../../poker/modes';
import { POSITIONS } from '../../poker/positions';
import { DEFAULT_DEPTH, type Depth } from '../../poker/sizes';
import { SPOT_TYPES, SPOT_TYPE_LABELS, spotTypesAt } from '../../poker/spots';
import { href, openHref } from '../../router';
import { endTrainerSession, updateSettings, useAppData } from '../../state/store';
import type { Settings } from '../../state/types';
import { QUICK_DRILLS, modeText, openPreflopSessions, preflopChoice, preflopDrill, preflopHref, preflopResumeHref, preflopSessionOf, quickDrillText, quickDrillsAt, trainerKey, type TrainChoices } from '../../train/train';
import { ClipboardIcon } from '../icons';
import { ModePicker } from '../ModePicker';
import { OptionCard } from '../OptionCard';
import { OptionGroup } from '../OptionGroup';
import { StackPicker } from '../StackPicker';
import { ResumeList, StartBar } from './parts';

/** "RFI, vs Open · from CO, BTN" */
function customSummary({ spotTypes: chosen, positions, train: { stack } }: Settings): string {
  const spotTypes = typesForDepth(chosen, stack);
  const every = stack === DEFAULT_DEPTH ? SPOT_TYPES : spotTypesAt(stack);
  const types = spotTypes.length === every.length ? 'Every spot' : spotTypes.map((t) => SPOT_TYPE_LABELS[t]).join(', ');
  return positions.length === POSITIONS.length ? types : `${types} · from ${positions.join(', ')}`;
}

export function PreflopPicker() {
  const data = useAppData();
  const { settings, checkup } = data;
  const { train, mode } = settings;
  const { stack } = train;
  const pickStack = (next: Depth) => updateSettings({ train: { ...train, stack: next } });
  const pick = (preflop: TrainChoices['preflop'], more: Partial<Settings> = {}) => updateSettings({ ...more, train: { ...train, preflop } });

  const drill = preflopDrill(settings);
  const same = preflopSessionOf(data, drill);
  const choice = preflopChoice(train);
  const quick = choice === 'mode' ? null : { label: QUICK_DRILLS[choice].label, description: quickDrillText(choice, stack) };
  const depth = stack === DEFAULT_DEPTH ? '' : ` · ${stack}bb`;

  const start = () => {
    endTrainerSession(trainerKey(drill));
    openHref(preflopHref(settings));
  };

  return (
    <>
      <ResumeList sessions={openPreflopSessions(data)} hrefFor={preflopResumeHref} onEnd={endTrainerSession} />

      <section aria-labelledby="train-stack">
        <SectionHeader id="train-stack" title="Stack" subtitle="How many big blinds everybody has." />
        <StackPicker value={stack} onChange={pickStack} />
      </section>

      <OptionGroup label="Preflop drill" className="space-y-6">
        <section aria-labelledby="train-modes">
          <SectionHeader id="train-modes" title="Mode" subtitle="A mix of spots at your level." />
          <ModePicker stack={stack} value={quick ? null : mode} onChange={(m) => pick('mode', { mode: m })} />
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
            {quickDrillsAt(stack).map((id) => (
              <OptionCard key={id} title={QUICK_DRILLS[id].label} description={quickDrillText(id, stack)} selected={choice === id} onSelect={() => pick(id)} />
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
        title={`${quick ? quick.label : MODE_INFO[mode].label}${depth}`}
        detail={quick ? quick.description : mode === 'custom' ? customSummary(settings) : modeText(mode, stack)}
        resume={same?.hands ? { session: same, href: preflopHref(settings) } : undefined}
        onStart={start}
      />
    </>
  );
}
