/**
 * #/review — Mistake Review: the overview (due today, deck, forecast, schedule), a session over
 * today's due cards (hand + feedback, resumable), and the completion screen.
 */
import { useEffect } from 'react';
import { useToday } from '../coach/useToday';
import { ReviewOverview } from '../components/review/ReviewOverview';
import { ReviewComplete, ReviewSession } from '../components/review/ReviewSession';
import { PageHeader } from '../design';
import { href } from '../router';
import { useAppData } from '../state/store';

export function ReviewScreen() {
  const data = useAppData();
  const today = useToday();
  const run = data.reviewRun;
  const view = !run ? 'overview' : run.finished ? 'done' : 'session';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  if (run && view === 'session') return <ReviewSession run={run} deck={data.review} fourColor={data.settings.fourColorDeck} />;
  if (run && view === 'done') return <ReviewComplete run={run} deck={data.review} today={today} />;
  return (
    <div className="pb-6">
      <PageHeader
        eyebrow="Coach"
        title="Mistake review"
        subtitle="Every hand you miss comes back on a schedule — until you get it right."
        backHref={href('/')}
        backLabel="Home"
      />
      <ReviewOverview deck={data.review} today={today} />
    </div>
  );
}
