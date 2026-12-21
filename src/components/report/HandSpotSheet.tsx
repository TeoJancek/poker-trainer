/** Tapped example hand: the spot's full range, the hand's frequencies, what you did vs the correct play. */
import { getLesson } from '../../learn/lessons';
import { Button, HandChip, LinkButton, ResultPill, Sheet } from '../../design';
import { explain, handName } from '../../poker/explain';
import type { Result } from '../../poker/grading';
import { getFrequencies, getRange, sortedActions } from '../../poker/ranges';
import { describeAction, getSpot, SPOT_TYPE_LABELS, type ActionKind } from '../../poker/spots';
import { href } from '../../router';
import { SPOT_TYPE_LESSON } from '../../coach/meta';
import { FrequencyBar, RangeGrid, RangeLegend } from '../RangeGrid';

export interface SpotHand {
  spotId: string;
  hand: string;
  action?: ActionKind;
  result?: Result;
}

export function HandSpotSheet({ item, fourColor, onClose }: { item: SpotHand; fourColor?: boolean; onClose: () => void }) {
  const spot = getSpot(item.spotId);
  if (!spot) return null;
  const freqs = getFrequencies(spot.id, item.hand);
  const label = (k: ActionKind) => spot.actions.find((a) => a.kind === k)?.label ?? k;
  const best = sortedActions(spot, freqs).filter((a) => a.freq > 0);
  const lesson = getLesson(SPOT_TYPE_LESSON[spot.type]);

  return (
    <Sheet
      title={`${item.hand} · ${spot.title}`}
      eyebrow={SPOT_TYPE_LABELS[spot.type]}
      subtitle={describeAction(spot)}
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <LinkButton href={href('/ranges', { spot: spot.id, hand: item.hand })} variant="secondary">
            Study this spot
          </LinkButton>
          <Button variant="primary" onClick={onClose} className="sm:min-w-32">
            Done
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-6">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <HandChip hand={item.hand} size="md" fourColor={fourColor} />
            <div className="min-w-0">
              <div className="text-[0.9375rem] font-semibold text-ink">{handName(item.hand)}</div>
              <div className="text-caption text-muted">You are {spot.hero}</div>
            </div>
          </div>

          <dl className="divide-y divide-line rounded-tile border border-line bg-surface-2">
            {item.action && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <dt className="text-caption text-muted">You played</dt>
                <dd className="flex items-center gap-2">
                  <span className="text-[0.9375rem] font-semibold text-ink">{label(item.action)}</span>
                  {item.result && <ResultPill result={item.result} size="sm" />}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt className="text-caption text-muted">Correct play</dt>
              <dd className="num text-right text-[0.9375rem] font-semibold text-ink">
                {best.map((a) => `${label(a.kind)} ${Math.round(a.freq)}%`).join(' · ')}
              </dd>
            </div>
          </dl>

          <FrequencyBar spot={spot} freqs={freqs} />
          <p className="text-body text-ink/90">{explain(spot, item.hand, freqs)}</p>
          {lesson && (
            <a href={href('/learn', { lesson: lesson.id, from: 'coach' })} className="inline-flex min-h-11 items-center text-caption font-semibold text-mint can-hover:hover:underline">
              Lesson: {lesson.title} →
            </a>
          )}
        </div>
        <div className="min-w-0">
          <div className="eyebrow mb-2 text-muted">{spot.title} range</div>
          <RangeGrid range={getRange(spot.id)} highlight={item.hand} />
          <RangeLegend spot={spot} className="mt-3" />
        </div>
      </div>
    </Sheet>
  );
}
