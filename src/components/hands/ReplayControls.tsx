/** Street tabs, a scrubber with your decisions on it, and the step buttons. */
import { useMemo } from 'react';
import { Button } from '../../design/Button';
import { RESULT_META } from '../../design/Badge';
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayTriangleIcon, type IconProps } from '../icons';
import { TONE_COLOR, cx } from '../theme';
import { REPLAY_STREETS, REPLAY_STREET_LABELS, gradedSteps, stepSentence, streetStep, type Replay } from './replay';

export function StreetTabs({ replay, step, onStep, className }: { replay: Replay; step: number; onStep: (step: number) => void; className?: string }) {
  const current = replay.steps[step].street;
  return (
    <div role="group" aria-label="Jump to a street" className={cx('grid grid-cols-5 gap-1 rounded-tile border border-line bg-surface-2 p-1', className)}>
      {REPLAY_STREETS.map((street) => {
        const first = streetStep(replay, street);
        const active = street === current;
        return (
          <button
            key={street}
            type="button"
            disabled={first < 0}
            aria-current={active ? 'step' : undefined}
            onClick={() => onStep(first)}
            className={cx(
              'relative hit-44 h-8 rounded-[11px] text-[12.5px] font-semibold tracking-[-0.01em] transition-[background-color,color] duration-150 disabled:text-dim disabled:line-through disabled:decoration-1',
              active ? 'bg-surface-3 text-ink shadow-[0_2px_8px_-2px_rgb(0_0_0/0.6)]' : 'text-muted can-hover:enabled:hover:text-ink',
            )}
          >
            {REPLAY_STREET_LABELS[street]}
          </button>
        );
      })}
    </div>
  );
}

/** Half a thumb: the first and last step sit this far from the edges. */
const INSET = 10;

const colorOf = (d: ReturnType<typeof gradedSteps>[number]) => TONE_COLOR[RESULT_META[d.decision.grade.result].tone];

export function Scrubber({ replay, step, onStep }: { replay: Replay; step: number; onStep: (step: number) => void }) {
  const last = replay.steps.length - 1;
  const at = (i: number) => `${last ? (i / last) * 100 : 0}%`;
  const decisions = useMemo(() => gradedSteps(replay), [replay]);
  const here = decisions.find((d) => d.step === step);
  const streets = useMemo(() => REPLAY_STREETS.slice(1, 4).map((s) => streetStep(replay, s)).filter((i) => i > 0), [replay]);
  return (
    <div className="relative h-8">
      <input
        type="range"
        min={0}
        max={last}
        value={step}
        onChange={(e) => onStep(Number(e.target.value))}
        aria-label="Step in the hand"
        aria-valuetext={`Step ${step + 1} of ${last + 1}: ${stepSentence(replay, step)}`}
        className="peer absolute -inset-y-1.5 inset-x-0 z-10 m-0 w-full cursor-pointer touch-pan-y opacity-0"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-8 peer-focus-visible:outline-mint" style={{ insetInline: INSET }}>
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-3" />
        <div className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-mint/70" style={{ width: at(step) }} />
        {streets.map((i) => (
          <span key={i} className="absolute top-1/2 h-3 w-0.5 -translate-1/2 rounded-full bg-line-strong" style={{ left: at(i) }} />
        ))}
        {decisions.map((d) => (
          <span
            key={d.step}
            className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full ring-3 ring-bg"
            style={{ left: at(d.step), background: colorOf(d) }}
          />
        ))}
        <span className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-[5px] border-ink bg-bg shadow-[0_0_0_3px_var(--color-bg)]" style={{ left: at(step), ...(here ? { background: colorOf(here) } : {}) }} />
      </div>
    </div>
  );
}

const EndIcon = ({ start, ...props }: IconProps & { start?: boolean }) => (
  <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
    <path d={start ? 'm17 17-5-5 5-5M7 6v12' : 'm7 17 5-5-5-5M17 6v12'} />
  </svg>
);

export function StepButtons({ step, last, playing, onStep, onPlay }: { step: number; last: number; playing: boolean; onStep: (step: number) => void; onPlay: () => void }) {
  const side = 'min-w-0 flex-1';
  return (
    <div role="group" aria-label="Replay" className="flex gap-2 short:gap-1.5">
      <Button iconOnly aria-label="First step" className={side} disabled={step === 0} onClick={() => onStep(0)} leadingIcon={<EndIcon start />} />
      <Button iconOnly aria-label="Previous step" className={side} disabled={step === 0} onClick={() => onStep(step - 1)} leadingIcon={<ChevronLeftIcon strokeWidth={2.2} />} />
      <Button iconOnly variant="primary" aria-label={playing ? 'Pause' : 'Play'} className={side} onClick={onPlay} leadingIcon={playing ? <PauseIcon /> : <PlayTriangleIcon />} />
      <Button iconOnly aria-label="Next step" className={side} disabled={step === last} onClick={() => onStep(step + 1)} leadingIcon={<ChevronRightIcon strokeWidth={2.2} />} />
      <Button iconOnly aria-label="Last step" className={side} disabled={step === last} onClick={() => onStep(last)} leadingIcon={<EndIcon />} />
    </div>
  );
}
