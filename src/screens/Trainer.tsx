import { useMemo, useState } from 'react';
import { SessionBar } from '../components/train/sections';
import { TrainHub } from '../components/train/TrainHub';
import { TrainerSession } from '../components/TrainerSession';
import { getLesson, lessonDrill } from '../learn/lessons';
import { drillFromParams, type DrillConfig } from '../poker/drill';
import { drillForMode, isTrainingMode } from '../poker/modes';
import { DEFAULT_DEPTH, isDepth } from '../poker/sizes';
import { useRoute } from '../router';
import { getAppData, useSettings } from '../state/store';
import type { Settings } from '../state/types';
import { TRAIN_SECTIONS, dealingForDrill, trainerKey } from '../train/train';

/** The preflop drill a link names, if any. */
function drillFor(params: URLSearchParams, settings: Settings): DrillConfig | undefined {
  const lesson = getLesson(params.get('lesson') ?? '');
  if (lesson) return lessonDrill(lesson);
  const mode = params.get('mode');
  const stack = Number(params.get('stack'));
  if (isTrainingMode(mode)) return drillForMode(mode, settings, isDepth(stack) ? stack : DEFAULT_DEPTH);
  return drillFromParams(params);
}

/**
 * #/train                 → the picker, in the section you used last · ?section=postflop&pick=turn → that one
 * A link that names a preflop drill opens it:
 * #/train?resume=<key>    → a session in progress
 * #/train?mode=standard   → a training mode   ·   ?type=squeeze → spot types   ·   ?spot=vsOpen:BTN:CO → one spot
 * Both take &stack=25 for a short stack.
 * #/train?lesson=rfi      → endless practice of a lesson's spots
 */
export function TrainerScreen() {
  const { params } = useRoute();
  const settings = useSettings();
  const { mode, spotTypes, positions } = settings;
  const named = useMemo(() => drillFor(params, settings), [params, mode, spotTypes, positions]);

  if (named) return <Session key={trainerKey(named)} drill={named} />;
  const resume = params.get('resume');
  if (resume) return <Resumed key={resume} sessionKey={resume} />;
  return <TrainHub section={TRAIN_SECTIONS.find((s) => s === params.get('section'))} pick={params.get('pick')} />;
}

function Resumed({ sessionKey }: { sessionKey: string }) {
  // Looked up once, so the drill stays open when another tab ends its session.
  const [drill] = useState(() => {
    const saved = Object.values(getAppData().trainer).find((s) => s.key === sessionKey);
    return saved && (JSON.parse(saved.key) as DrillConfig);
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
