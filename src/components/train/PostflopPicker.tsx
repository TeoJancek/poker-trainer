import { useMemo } from 'react';
import { Badge, Chip, SectionHeader, accuracyTone } from '../../design';
import { POSTFLOP_DRILL_LABELS } from '../../postflop/drill';
import { parseScenario } from '../../postflop/scenario';
import { MATCHUPS, POSTFLOP_DRILLS, type Matchup, type PostflopDrill, type PostflopRecord } from '../../postflop/types';
import { href, openHref } from '../../router';
import { endPostflopSession, updateSettings, useAppData } from '../../state/store';
import { openPostflopSession, postflopDrillFor, postflopHref, postflopKey, postflopSessionOf, type TrainChoices } from '../../train/train';
import { RepeatIcon } from '../icons';
import { OptionCard } from '../OptionCard';
import { MATCHUP_LABELS, POSTFLOP_DRILL_INFO, postflopAccuracy } from '../postflop/drills';
import { CoachNote } from '../postflop/PostflopFeedback';
import { ResumeCard, StartBar } from './parts';

const MIXED = { label: 'Mixed', description: 'Flop, turn and river, shuffled.', icon: RepeatIcon };

function Played({ records }: { records: PostflopRecord[] }) {
  const accuracy = postflopAccuracy(records);
  return (
    <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2.5 text-caption tabular text-faint">
      {accuracy === null ? (
        'Not played yet'
      ) : (
        <>
          <Badge size="sm" tone={accuracyTone(accuracy)}>
            {accuracy}%
          </Badge>
          {records.length.toLocaleString()} {records.length === 1 ? 'hand' : 'hands'}
        </>
      )}
    </span>
  );
}

export function PostflopPicker() {
  const data = useAppData();
  const { train } = data.settings;
  const { drill, matchups } = train.postflop;
  const pick = (change: Partial<TrainChoices['postflop']>) => updateSettings({ train: { ...train, postflop: { ...train.postflop, ...change } } });
  const toggle = (m: Matchup) => pick({ matchups: MATCHUPS.filter((x) => (x === m) !== matchups.includes(x)) });

  const { records } = data.postflop;
  const played = useMemo(() => {
    const groups: Record<PostflopDrill | 'mixed', PostflopRecord[]> = { cbet: [], vsCbet: [], turn: [], river: [], mixed: [] };
    for (const r of records) {
      const s = parseScenario(r.scenarioId);
      if (!s || (matchups.length > 0 && !matchups.includes(s.matchup))) continue;
      groups[s.drill].push(r);
      groups.mixed.push(r);
    }
    return groups;
  }, [records, matchups]);

  const config = postflopDrillFor(train);
  const session = openPostflopSession(data);
  const same = postflopSessionOf(data, config);
  const who = config.matchups.length ? config.matchups.map((m) => MATCHUP_LABELS[m]).join(', ') : 'All matchups';

  const start = () => {
    endPostflopSession(postflopKey(config));
    openHref(postflopHref(config));
  };

  return (
    <>
      {session && <ResumeCard session={session} href={href('/postflop', { resume: '1' })} onEnd={() => endPostflopSession(session.snapshot.key)} />}

      <section aria-labelledby="train-streets">
        <SectionHeader id="train-streets" title="Drill" subtitle="Which decision do you want to practise?" />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5" role="radiogroup" aria-label="Postflop drill">
          {([...POSTFLOP_DRILLS, 'mixed'] as const).map((id) => {
            const info = id === 'mixed' ? MIXED : { ...POSTFLOP_DRILL_INFO[id], label: POSTFLOP_DRILL_LABELS[id] };
            return (
              <OptionCard
                key={id}
                title={info.label}
                description={info.description}
                icon={info.icon}
                selected={drill === id}
                onSelect={() => pick({ drill: id })}
                footer={<Played records={played[id]} />}
                className="max-lg:last:odd:col-span-2"
              />
            );
          })}
        </div>
      </section>

      <section aria-labelledby="train-who">
        <SectionHeader id="train-who" title="Who’s in the pot" subtitle="The first seat raised, the second called. Pick none for all of them." />
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Matchups">
          {MATCHUPS.map((m) => (
            <Chip key={m} selected={matchups.includes(m)} onClick={() => toggle(m)}>
              {MATCHUP_LABELS[m]}
            </Chip>
          ))}
        </div>
      </section>

      <CoachNote />

      <StartBar
        title={drill === 'mixed' ? MIXED.label : POSTFLOP_DRILL_LABELS[drill]}
        detail={who}
        resume={same && same.snapshot.key !== session?.snapshot.key ? { session: same, href: postflopHref(config) } : undefined}
        onStart={start}
      />
    </>
  );
}
