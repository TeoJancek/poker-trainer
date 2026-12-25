import { useMemo, useState } from 'react';
import { PostflopSession } from '../components/postflop/PostflopSession';
import { SessionBar } from '../components/train/sections';
import { TrainHub } from '../components/train/TrainHub';
import { postflopDrillFromParams } from '../postflop/drill';
import type { PostflopDrillConfig } from '../postflop/types';
import { useRoute } from '../router';
import { getAppData, useSettings } from '../state/store';
import { openPostflopSession, postflopKey } from '../train/train';

/**
 * #/postflop              → the postflop picker (same as #/train?section=postflop)
 * #/postflop?resume=1     → the session you played last
 * #/postflop?start=1      → every drill, shuffled
 * #/postflop?drills=…     → one drill (see postflop/drill.ts for the parameters)
 */
export function PostflopScreen() {
  const { params } = useRoute();
  const drill = useMemo(() => postflopDrillFromParams(params), [params]);
  if ([...params.keys()].length === 0) return <TrainHub section="postflop" pick={null} />;
  if (params.has('resume')) return <Resumed key="resume" />;
  return <Session key={postflopKey(drill)} drill={drill} />;
}

function Resumed() {
  // Fixed while it's open, whatever another tab plays.
  const [drill] = useState(() => {
    const session = openPostflopSession(getAppData());
    return session && (JSON.parse(session.snapshot.key) as PostflopDrillConfig);
  });
  return drill ? <Session drill={drill} /> : <TrainHub section="postflop" pick={null} />;
}

function Session({ drill }: { drill: PostflopDrillConfig }) {
  const { fourColorDeck } = useSettings();
  return (
    <>
      <SessionBar section="postflop" />
      <PostflopSession drill={drill} fourColor={fourColorDeck} />
    </>
  );
}
