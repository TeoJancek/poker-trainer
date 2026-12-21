/** A review session (hand + feedback, like a lesson quiz) and its completion screen. */
import { useCallback, useMemo } from 'react';
import { isDeckAnswered, isLastDeckItem } from '../../coach/deckRun';
import { deckStats, passesReview } from '../../coach/review';
import { addDays } from '../../coach/dates';
import { REVIEW_INTERVALS, type DeckItem, type DeckRun, type LocalDate, type ReviewDeck } from '../../coach/types';
import {
  ArrowRightIcon,
  Badge,
  Button,
  Card,
  Celebration,
  HandChip,
  ProgressRing,
  RepeatIcon,
  TrendUpIcon,
  TrophyIcon,
  TONE_CLASSES,
  cx,
  stagger,
  type IconComponent,
  type Tone,
} from '../../design';
import type { Result } from '../../poker/grading';
import { getFrequencies } from '../../poker/ranges';
import { getSpot, type ActionKind } from '../../poker/spots';
import { advanceDeck, answerDeck, clearReviewRun, finishDeck } from '../../state/store';
import type { AnswerInfo } from '../FeedbackPanel';
import { HandQuestion, isWide } from '../HandQuestion';
import { formatDay, plural, untilText } from '../report/format';

type Outcome = { kind: 'up'; days: number } | { kind: 'back' } | { kind: 'retired' };

/** Where a reviewed card went (read from the deck after the answer). */
function outcomeOf(item: DeckItem, result: Result, deck: ReviewDeck): Outcome {
  if (!passesReview(result)) return { kind: 'back' };
  const card = item.reviewCardId ? deck.cards[item.reviewCardId] : undefined;
  if (!card) return { kind: 'retired' };
  return { kind: 'up', days: REVIEW_INTERVALS[card.step] };
}

const OUTCOME_META: Record<Outcome['kind'], { icon: IconComponent; tone: Tone }> = {
  up: { icon: TrendUpIcon, tone: 'success' },
  back: { icon: RepeatIcon, tone: 'danger' },
  retired: { icon: TrophyIcon, tone: 'mint' },
};

const outcomeText = (o: Outcome) => (o.kind === 'up' ? `Next in ${o.days} days` : o.kind === 'back' ? 'Back to 1 day' : 'Retired');

/** What the card on screen is, before you answer. */
function cardLabel(item: DeckItem, deck: ReviewDeck): string {
  const card = item.reviewCardId ? deck.cards[item.reviewCardId] : undefined;
  if (!card) return 'Review';
  if (card.step === 0) return card.lapses > 0 ? 'Missed again · 1-day check' : 'New mistake · 1-day check';
  const last = card.step === REVIEW_INTERVALS.length - 1;
  return `${REVIEW_INTERVALS[card.step]}-day check${last ? ' · last one' : ''}`;
}

export function ReviewSession({ run, deck, fourColor }: { run: DeckRun; deck: ReviewDeck; fourColor: boolean }) {
  const item = run.items[run.position];
  const spot = item ? getSpot(item.spotId) : undefined;
  const current = run.answers[run.position];
  const answered = isDeckAnswered(run);
  const last = isLastDeckItem(run);

  const answer = useMemo<AnswerInfo | null>(
    () => (item && current ? { action: current.action, result: current.result, ratingDelta: current.ratingDelta, freqs: getFrequencies(item.spotId, item.hand) } : null),
    [item, current],
  );

  const onAnswer = useCallback((action: ActionKind) => answerDeck('review', action), []);
  const onNext = useCallback(() => {
    if (!answered) return;
    if (last) finishDeck('review');
    else advanceDeck('review');
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo(0, 0);
  }, [answered, last]);

  if (!item || !spot) return null;
  const outcome = answer ? outcomeOf(item, answer.result, deck) : undefined;
  const label = outcome ? outcomeText(outcome) : cardLabel(item, deck);

  return (
    <HandQuestion
      spot={spot}
      hand={item.hand}
      cards={item.cards}
      dealKey={`${run.id}-${run.position}`}
      answer={answer}
      onAnswer={onAnswer}
      onNext={onNext}
      nextLabel={last ? 'See results' : 'Next card'}
      label={label}
      fourColor={fourColor}
      headerRight={
        <>
          <div className="text-[0.6875rem] font-semibold tracking-[0.08em] text-faint uppercase">Card</div>
          <div className="num text-lg font-bold">
            {run.position + 1}
            <span className="text-faint">/{run.items.length}</span>
          </div>
          <div className="mt-1 flex max-w-28 flex-wrap justify-end gap-1" aria-hidden="true">
            {run.items.length <= 20 &&
              run.items.map((_, i) => (
                <span
                  key={i}
                  className={cx(
                    'size-1.5 rounded-full',
                    run.answers[i] ? (passesReview(run.answers[i].result) ? 'bg-success' : 'bg-danger') : i === run.position ? 'bg-mint/60' : 'bg-surface-3',
                  )}
                />
              ))}
          </div>
        </>
      }
    />
  );
}

export function ReviewComplete({ run, deck, today }: { run: DeckRun; deck: ReviewDeck; today: LocalDate }) {
  const rows = run.items.map((item, i) => {
    const a = run.answers[i];
    return { item, answer: a, outcome: a ? outcomeOf(item, a.result, deck) : undefined };
  });
  const total = run.items.length;
  // Count passed cards (mixed passes), not the ½-point score: "11 passed" reads better than "10.5 of 30".
  const passed = rows.filter((r) => r.answer && passesReview(r.answer.result)).length;
  const count = (k: Outcome['kind']) => rows.filter((r) => r.outcome?.kind === k).length;
  const stats = deckStats(deck, today);
  const tomorrow = addDays(today, 1);
  const next = stats.due > 0 ? 'More cards are due today' : stats.nextDue ? `Next card due ${stats.nextDue === tomorrow ? 'tomorrow' : formatDay(stats.nextDue)}` : 'Your deck is empty';
  const perfect = count('back') === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pt-5 pb-6 topnav:pt-8 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start lg:gap-5 lg:space-y-0">
      <Card padding="lg" className="relative animate-scale-in overflow-hidden text-center lg:sticky lg:top-20">
        <Celebration variant={perfect ? 'confetti' : 'glow'} playKey={run.id} />
        <div className="relative flex flex-col items-center">
          <div className="eyebrow text-mint">Review complete</div>
          <ProgressRing value={passed} max={total || 1} size={128} stroke={10} glow={perfect} label="Cards passed" valueText={`${passed} of ${total} passed`} className="mt-4">
            <span className="num text-[2.25rem] leading-none font-bold">{passed}</span>
            <span className="num text-caption text-muted">of {total} passed</span>
          </ProgressRing>
          <p className="mt-4 text-heading text-ink">{perfect ? 'Every card passed — nice.' : `${plural(passed, 'card')} passed, ${count('back')} to try again.`}</p>
          <p className="mt-1 text-caption text-muted">{next}{stats.nextDue && !stats.due ? ` (${untilText(stats.nextDue, today)})` : ''}.</p>

          <div className="mt-5 grid w-full grid-cols-3 gap-2.5">
            {(
              [
                ['up', 'Moved up'],
                ['back', 'Back to 1 day'],
                ['retired', 'Retired'],
              ] as const
            ).map(([k, l]) => {
              const Icon = OUTCOME_META[k].icon;
              return (
                <div key={k} className="rounded-tile border border-line bg-surface-2 px-2 py-3">
                  <Icon width={18} height={18} className={cx('mx-auto', count(k) ? TONE_CLASSES[OUTCOME_META[k].tone].text : 'text-faint')} />
                  <div className="num mt-1 text-stat text-ink">{count(k)}</div>
                  <div className="text-xs text-muted">{l}</div>
                </div>
              );
            })}
          </div>
          <Button variant="primary" size="lg" fullWidth className="mt-6 sm:w-auto sm:px-12" onClick={() => clearReviewRun()} trailingIcon={<ArrowRightIcon strokeWidth={2.4} />}>
            Done
          </Button>
        </div>
      </Card>

      <Card padding="sm" aria-labelledby="review-cards">
        <h2 id="review-cards" className="eyebrow px-1.5 pt-1.5 pb-1 text-muted">
          This session · {plural(total, 'card')}
        </h2>
        <ul className="divide-y divide-line/70">
          {rows.map(({ item, answer, outcome }, i) => {
            const spot = getSpot(item.spotId);
            const did = spot?.actions.find((x) => x.kind === answer?.action)?.label;
            return (
              <li key={i} className="flex animate-slide-up items-center gap-3 px-1.5 py-2.5" style={stagger(i, 30)}>
                <HandChip hand={item.hand} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[0.9375rem] font-semibold text-ink">{spot?.title ?? item.spotId}</div>
                  <div className="truncate text-caption text-muted">
                    {item.hand}
                    {did ? ` · you chose ${did}` : ''}
                    {answer && answer.result !== 'correct' ? ` (${answer.result})` : ''}
                  </div>
                </div>
                {outcome && (
                  <Badge size="sm" tone={OUTCOME_META[outcome.kind].tone} icon={OUTCOME_META[outcome.kind].icon} className="shrink-0">
                    {outcomeText(outcome)}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
