import { useMemo, useState } from 'react';
import { SessionBar } from '../components/train/sections';
import { TrainHub } from '../components/train/TrainHub';
import { TrainerSession } from '../components/TrainerSession';
import { getLesson, lessonDrill } from '../learn/lessons';
import { drillFromParams, type DrillConfig } from '../poker/drill';
import { drillForMode, isTrainingMode } from '../poker/modes';
import { useRoute } from '../router';
import { getAppData, useSettings } from '../state/store';
import type { Settings } from '../state/types';
import { TRAIN_SECTIONS, dealingForDrill, openPreflopSession, trainerKey } from '../train/train';

/** The preflop drill a link names, if any. */
function drillFor(params: URLSearchParams, settings: Settings): DrillConfig | undefined {
  const lesson = getLesson(params.get('lesson') ?? '');
  if (lesson) return lessonDrill(lesson);
  const mode = params.get('mode');
  if (isTrainingMode(mode)) return drillForMode(mode, settings);
  return drillFromParams(params);
}

/**
 * #/train                 → the picker, in the section you used last · ?section=postflop&pick=turn → that one
 * A link that names a preflop drill opens it:
 * #/train?resume=1        → the session you played last
 * #/train?mode=standard   → a training mode   ·   ?type=squeeze → spot types   ·   ?spot=vsOpen:BTN:CO → one spot
 * #/train?lesson=rfi      → endless practice of a lesson's spots
 */
export function TrainerScreen() {
  const { params } = useRoute();
  const settings = useSettings();
  const { mode, spotTypes, positions } = settings;
  const named = useMemo(() => drillFor(params, settings), [params, mode, spotTypes, positions]);

  if (named) return <Session key={trainerKey(named)} drill={named} />;
  if (params.has('resume')) return <Resumed key="resume" />;
  return <TrainHub section={TRAIN_SECTIONS.find((s) => s === params.get('section'))} pick={params.get('pick')} />;
}

function Resumed() {
  // Fixed while it's open, whatever another tab plays.
  const [drill] = useState(() => {
    const session = openPreflopSession(getAppData());
    return session && (JSON.parse(session.snapshot.key) as DrillConfig);
  });
  return drill ? <Session drill={drill} /> : <TrainHub section="preflop" pick={null} />;
}

function Session({ drill }: { drill: DrillConfig }) {
  const settings = useSettings();
  return (
    <>
      <SessionBar section="preflop" />
      <TrainerSession drill={drill} dealing={dealingForDrill(drill, settings)} fourColor={settings.fourColorDeck} />
    </>
  );
}
