/**
 * #/hands — the hand review. Without an id: the overview (?session=<id>|all, ?game=cash|sng, ?show=mistakes|big).
 * ?id=<hand>&step=<n>: the replayer, after the n-th action; the overview's filters stay in the link.
 */
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useToday } from '../coach/useToday';
import { Overview } from '../components/hands/Overview';
import { filterFromParams, filterToParams, handsInScope, handsInView, hasMistake, type HandFilter } from '../components/hands/handStats';
import { Replayer } from '../components/hands/Replayer';
import { replayOf } from '../components/hands/replay';
import { ArrowRightIcon, Card, CardsIcon, EmptyState, LinkButton, PageHeader, SearchIcon } from '../design';
import { href, navigate, useRoute } from '../router';
import { useAppData } from '../state/store';
import { hubHref } from '../train/train';

export function HandsScreen() {
  const { params } = useRoute();
  const { play, settings } = useAppData();
  const today = useToday();
  const { hands } = play;
  const id = params.get('id');
  const { session, game, view } = filterFromParams(params);
  const filter = useMemo((): HandFilter => ({ session, game, view }), [session, game, view]);
  const filterParams = useMemo(() => filterToParams(filter), [filter]);
  const setFilter = useCallback((next: HandFilter) => navigate('/hands', filterToParams(next), { replace: true }), []);

  // A hand opens at the top; Back returns to the same place in the list.
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    window.scrollTo(0, id ? 0 : listScroll.current);
    if (id) return;
    const onScroll = () => {
      listScroll.current = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [id]);

  const list = useMemo(() => {
    const inView = handsInView(handsInScope(hands, filter), filter.view);
    // Opened from elsewhere: go through all hands.
    return !id || inView.some((h) => h.id === id) ? inView : hands;
  }, [hands, filter, id]);

  if (id) {
    const index = list.findIndex((h) => h.id === id);
    const hand = list[index];
    if (hand) {
      const others = [...list.slice(index + 1), ...list.slice(0, index)];
      return (
        <Replayer
          key={hand.id}
          hand={hand}
          stepParam={params.get('step')}
          params={filterParams}
          previous={list[index - 1]}
          next={list[index + 1]}
          nextMistake={others.find((h) => hasMistake(h) && replayOf(h))}
          today={today}
          fourColor={settings.fourColorDeck}
        />
      );
    }
    return (
      <div className="pb-6">
        <PageHeader eyebrow="Coach" title="Hand review" backHref={href('/hands')} backLabel="All hands" />
        <Card>
          <EmptyState
            icon={SearchIcon}
            tone="neutral"
            title="This hand isn’t saved anymore"
            text="The review keeps your last 200 hands."
            action={
              <LinkButton href={href('/hands')} variant="primary">
                See your hands
              </LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-6">
      <PageHeader eyebrow="Coach" title="Hand review" backHref={hubHref('play')} backLabel="Play" />
      {hands.length ? (
        <Overview play={play} filter={filter} onFilter={setFilter} params={filterParams} today={today} fourColor={settings.fourColorDeck} />
      ) : (
        <Card padding="lg">
          <EmptyState
            icon={CardsIcon}
            title="No hands yet"
            text="Play a cash game or a Sit & Go. Every hand you finish shows up here, with the coach’s view of your decisions."
            action={
              <LinkButton href={hubHref('play')} variant="primary" size="lg" trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
                Play a game
              </LinkButton>
            }
          />
        </Card>
      )}
    </div>
  );
}
