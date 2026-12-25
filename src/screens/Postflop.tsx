import { useMemo, useState } from 'react';
import {
  ArrowRightIcon,
  Badge,
  Card,
  Chip,
  IconBadge,
  LinkButton,
  PageTitle,
  SectionHeader,
  accuracyTone,
  stagger,
} from '../design';
import { MATCHUP_LABELS, POSTFLOP_DRILL_INFO, postflopAccuracy, postflopHref } from '../components/postflop/drills';
import { CoachNote } from '../components/postflop/PostflopFeedback';
import { PostflopSession, postflopSessionKey } from '../components/postflop/PostflopSession';
import { StreetSwitch } from '../components/postflop/StreetSwitch';
import { ChevronRightIcon, ListIcon } from '../components/icons';
import { postflopDrillFromParams } from '../postflop/drill';
import { parseScenario } from '../postflop/scenario';
import { MATCHUPS, POSTFLOP_DRILLS, type Matchup, type PostflopDrill, type PostflopRecord } from '../postflop/types';
import { href, useRoute } from '../router';
import { useAppData, useSettings } from '../state/store';

/**
 * #/postflop              → the hub: pick a drill
 * #/postflop?start=1      → every drill, shuffled
 * #/postflop?drills=…     → one drill (see postflop/drill.ts for the parameters)
 */
export function PostflopScreen() {
  const { params } = useRoute();
  return [...params.keys()].length === 0 ? <Hub /> : <Session params={params} />;
}

function Session({ params }: { params: URLSearchParams }) {
  const { fourColorDeck } = useSettings();
  const drill = useMemo(() => postflopDrillFromParams(params), [params]);
  return (
    <>
      {/* Hidden on phone landscape, like on the Train screen. */}
      <div className="flex items-center gap-2 pt-3 topnav:pt-5 short:hidden">
        <StreetSwitch value="postflop" className="flex-1 sm:max-w-64" />
        <LinkButton href={href('/postflop')} size="sm" className="h-11 shrink-0 px-3.5" leadingIcon={<ListIcon />}>
          All drills
        </LinkButton>
      </div>
      <PostflopSession key={postflopSessionKey(drill)} drill={drill} fourColor={fourColorDeck} />
    </>
  );
}

function DrillCard({ drill, matchups, records, index }: { drill: PostflopDrill; matchups: Matchup[]; records: PostflopRecord[]; index: number }) {
  const info = POSTFLOP_DRILL_INFO[drill];
  const accuracy = postflopAccuracy(records);
  return (
    <Card href={postflopHref({ drills: [drill], matchups })} className="group flex animate-slide-up items-start gap-3.5" style={stagger(index, 40)}>
      <IconBadge icon={info.icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-heading text-ink">{info.label}</span>
        <span className="mt-0.5 block text-caption leading-snug text-muted">{info.description}</span>
        <span className="mt-2.5 flex flex-wrap items-center gap-2">
          {accuracy === null ? (
            <span className="text-caption text-faint">Not played yet</span>
          ) : (
            <>
              <Badge size="sm" tone={accuracyTone(accuracy)}>
                {accuracy}% accuracy
              </Badge>
              <span className="text-caption tabular text-faint">
                {records.length.toLocaleString()} {records.length === 1 ? 'hand' : 'hands'}
              </span>
            </>
          )}
        </span>
      </span>
      <ChevronRightIcon width={18} height={18} className="mt-1 shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" />
    </Card>
  );
}

function Hub() {
  const { postflop } = useAppData();
  const [picked, setPicked] = useState<Matchup[]>([]);
  // None or all picked both mean "every matchup".
  const matchups = picked.length === MATCHUPS.length ? [] : picked;
  const toggle = (m: Matchup) => setPicked((now) => MATCHUPS.filter((x) => (x === m ? !now.includes(x) : now.includes(x))));

  const byDrill = useMemo(() => {
    const groups: Record<PostflopDrill, PostflopRecord[]> = { cbet: [], vsCbet: [], turn: [], river: [] };
    for (const r of postflop.records) {
      const s = parseScenario(r.scenarioId);
      if (s && (matchups.length === 0 || matchups.includes(s.matchup))) groups[s.drill].push(r);
    }
    return groups;
  }, [postflop.records, matchups]);

  return (
    <div className="space-y-5 pb-4">
      <div className="pt-3 topnav:pt-5 short:hidden">
        <StreetSwitch value="postflop" className="sm:max-w-64" />
      </div>
      <PageTitle
        className="pt-0! pb-0! topnav:pt-0! short:pt-4!"
        title="Postflop drills"
        subtitle="Heads-up pots after one raise and a call, 100bb deep. Decide on the flop, turn and river."
      />

      <Card tone="accent" padding="lg" className="space-y-4">
        <div>
          <h2 className="text-heading">Who’s in the pot?</h2>
          <p className="mt-0.5 text-caption text-muted">The first seat raised, the second called. Pick none for all of them.</p>
        </div>
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Matchups">
          {MATCHUPS.map((m) => (
            <Chip key={m} selected={picked.includes(m)} onClick={() => toggle(m)}>
              {MATCHUP_LABELS[m]}
            </Chip>
          ))}
        </div>
        <LinkButton
          href={postflopHref({ drills: [], matchups })}
          variant="primary"
          size="lg"
          className="w-full sm:w-auto sm:px-10"
          trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}
        >
          Mixed drill
        </LinkButton>
      </Card>

      <section aria-labelledby="postflop-drills">
        <SectionHeader id="postflop-drills" title="Pick a drill" />
        <div className="grid gap-3 md:grid-cols-2">
          {POSTFLOP_DRILLS.map((d, i) => (
            <DrillCard key={d} drill={d} matchups={matchups} records={byDrill[d]} index={i} />
          ))}
        </div>
      </section>

      <CoachNote />
    </div>
  );
}
