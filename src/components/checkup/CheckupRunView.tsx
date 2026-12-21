/**
 * The blind test: one hand at a time, no feedback of any kind. The app shell's navigation is hidden
 * (focus mode, set by the screen); a slim progress bar sits at the very top.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CheckupRun } from '../../coach/types';
import { Button, PauseIcon, ProgressBar, Sheet, XIcon } from '../../design';
import { getSpot, SPOT_TYPE_LABELS, type ActionKind } from '../../poker/spots';
import { navigate } from '../../router';
import { abandonCheckup, answerCheckup } from '../../state/store';
import { HandQuestion, isWide } from '../HandQuestion';
import { KIND_LABEL, plural } from '../report/format';

/** Taps this soon after a new hand appears are ignored (a double tap must not answer the next hand). */
const DEBOUNCE_MS = 150;

const noop = () => {};

export function CheckupRunView({ run, fourColor }: { run: CheckupRun; fourColor: boolean }) {
  const index = run.answers.length;
  const total = run.items.length;
  const item = run.items[index];
  const spot = item ? getSpot(item.spotId) : undefined;
  const [confirmEnd, setConfirmEnd] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [index]);

  const onAnswer = useCallback((action: ActionKind) => {
    if (performance.now() - shownAt.current < DEBOUNCE_MS) return;
    answerCheckup(action);
    if (!isWide()) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!item || !spot) return null;

  return (
    <div className="pb-2">
      {/* Slim progress bar across the very top of the screen. */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)]">
        <ProgressBar
          value={index}
          max={total}
          size="slim"
          animate={false}
          label="Checkup progress"
          valueText={`Hand ${index + 1} of ${total}`}
          className="rounded-none bg-surface-2"
        />
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 topnav:pt-5">
        <Button variant="ghost" size="sm" leadingIcon={<PauseIcon />} onClick={() => navigate('/')} className="-ml-2 text-muted">
          Pause
        </Button>
        <span className="eyebrow truncate text-faint">{KIND_LABEL[run.kind]}</span>
        <Button variant="ghost" size="sm" leadingIcon={<XIcon />} onClick={() => setConfirmEnd(true)} className="-mr-2 text-muted">
          End
        </Button>
      </div>

      {/* HandQuestion fades the table and re-deals the cards whenever dealKey changes. */}
      <div>
        <HandQuestion
          spot={spot}
          hand={item.hand}
          cards={item.cards}
          dealKey={`${run.id}-${index}`}
          answer={null}
          onAnswer={onAnswer}
          onNext={noop}
          nextLabel="Next hand"
          label={SPOT_TYPE_LABELS[spot.type]}
          fourColor={fourColor}
          blind
          headerRight={
            <div aria-live="polite">
              <div className="text-[0.6875rem] font-semibold tracking-[0.08em] text-faint uppercase">Hand</div>
              <div className="num text-lg font-bold">
                {index + 1}
                <span className="text-faint">/{total}</span>
              </div>
              <span className="sr-only">
                Hand {index + 1} of {total}
              </span>
            </div>
          }
        />
      </div>

      {confirmEnd && (
        <Sheet
          title="End this checkup?"
          eyebrow="Checkup"
          onClose={() => setConfirmEnd(false)}
          footer={
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" onClick={() => setConfirmEnd(false)}>
                Keep going
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmEnd(false);
                  abandonCheckup();
                }}
              >
                End checkup
              </Button>
            </div>
          }
        >
          <p className="text-body text-muted">
            You’ve answered <b className="tabular text-ink">{plural(index, 'hand')}</b> of {total}. Ending now throws this checkup away and no report is made.
            Your answers stay in your history and still count for your stats.
          </p>
          <p className="mt-3 text-caption text-faint">Need a break instead? Pause keeps the checkup — resume it from Home or the Train tab.</p>
        </Sheet>
      )}
    </div>
  );
}
