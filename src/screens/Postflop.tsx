import { useMemo, useState } from 'react';
import { PostflopSession } from '../components/postflop/PostflopSession';
import { SessionBar } from '../components/train/sections';
import { TrainHub } from '../components/train/TrainHub';
import { postflopDrillFromParams } from '../postflop/drill';
import type { PostflopDrillConfig } from '../postflop/types';
import { useRoute } from '../router';
import { getAppData, useSettings } from '../state/store';
import { postflopKey } from '../train/train';

/**
 * #/postflop              → the postflop picker (same as #/train?section=postflop)
 * #/postflop?resume=<key> → a session in progress
 * #/postflop?start=1      → every drill, shuffled
 * #/postflop?drills=…     → one drill (see postflop/drill.ts for the parameters)
 */
export function PostflopScreen() {
  const { params } = useRoute();
  const drill = useMemo(() => postflopDrillFromParams(params), [params]);
  if ([...params.keys()].length === 0) return <TrainHub section="postflop" pick={null} />;
  const resume = params.get('resume');
  if (resume) return <Resumed key={resume} sessionKey={resume} />;
  return <Session key={postflopKey(drill)} drill={drill} />;
}

function Resumed({ sessionKey }: { sessionKey: string }) {
  // Looked up once, so the drill stays open when another tab ends its session.
  const [drill] = useState(() => {
    const saved = Object.values(getAppData().postflop.sessions).find((s) => s.key === sessionKey);
    return saved && (JSON.parse(saved.key) as PostflopDrillConfig);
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
