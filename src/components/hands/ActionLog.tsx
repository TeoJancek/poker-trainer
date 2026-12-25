/** The whole hand in words, street by street. Tap a line to see it on the table. */
import { memo } from 'react';
import { HERO_SEAT } from '../../play/types';
import { cx } from '../theme';
import { GradePill } from './DecisionCard';
import { MiniCards } from './MiniCards';
import { REPLAY_STREETS, REPLAY_STREET_LABELS, actionSentence, amountText, bbText, decisionAt, resultSentences, type Replay } from './replay';

const PLAYED = REPLAY_STREETS.filter((s) => s !== 'result');

export const ActionLog = memo(function ActionLog({ replay, current, fourColor, onStep, className }: { replay: Replay; current: number; fourColor: boolean; onStep: (step: number) => void; className?: string }) {
  const { hand, steps, positions } = replay;
  const row = 'flex min-h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1 text-left text-[0.9375rem] leading-snug';
  const position = (seat: number) => <span className="w-8 shrink-0 text-[11.5px] font-semibold text-faint">{positions[seat]}</span>;

  return (
    <section aria-label="Every action" className={cx('ds-card p-3 sm:p-4', className)}>
      {PLAYED.map((street) => {
        const indexes = steps.flatMap((s, i) => (s.street === street ? [i] : []));
        if (!indexes.length) return null;
        const first = steps[indexes[0]];
        return (
          <div key={street} className="border-t border-line-subtle pt-2.5 pb-2 first:border-t-0 first:pt-0.5">
            <button
              type="button"
              onClick={() => onStep(indexes[0])}
              aria-current={current === indexes[0] ? 'step' : undefined}
              className={cx('flex min-h-10 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left transition-colors duration-150', current === indexes[0] ? 'bg-surface-3' : 'can-hover:hover:bg-surface-2')}
            >
              <span className="eyebrow text-muted">{REPLAY_STREET_LABELS[street]}</span>
              {street !== 'preflop' && <MiniCards size="xs" cards={street === 'flop' ? first.board : first.board.slice(-1)} fourColor={fourColor} />}
              <span className="num ml-auto text-caption text-faint">{street === 'preflop' ? `Blinds ${amountText(hand, hand.smallBlind)} and ${amountText(hand, hand.bigBlind)}` : `Pot ${amountText(hand, first.pot)}`}</span>
            </button>
            {indexes.slice(1).map((i) => {
              const action = steps[i].action!;
              const decision = decisionAt(hand, steps[i]);
              const hero = action.seat === HERO_SEAT;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onStep(i)}
                  aria-current={current === i ? 'step' : undefined}
                  className={cx(row, 'transition-colors duration-150', current === i ? 'bg-surface-3 shadow-[inset_2px_0_0_var(--color-mint)]' : 'can-hover:hover:bg-surface-2')}
                >
                  {position(action.seat)}
                  <span className={cx('min-w-0 flex-1 tabular', hero ? 'font-semibold text-ink' : action.type === 'fold' ? 'text-faint' : 'text-muted')}>
                    {actionSentence(hand, action)}
                    {hand.game === 'sng' && action.added > 0 && <span className="ml-1.5 text-caption font-medium text-faint">{bbText(hand, action.type === 'call' ? action.added : action.to)}</span>}
                  </span>
                  {decision && <GradePill result={decision.grade.result} />}
                </button>
              );
            })}
          </div>
        );
      })}
      <div className="border-t border-line-subtle pt-2.5">
        <button
          type="button"
          onClick={() => onStep(steps.length - 1)}
          aria-current={current === steps.length - 1 ? 'step' : undefined}
          className={cx('flex min-h-10 w-full items-center rounded-[10px] px-2.5 text-left transition-colors duration-150', current === steps.length - 1 ? 'bg-surface-3' : 'can-hover:hover:bg-surface-2')}
        >
          <span className="eyebrow text-muted">Result</span>
          <span className="num ml-auto text-caption text-faint">Pot {amountText(hand, replay.totalPot)}</span>
        </button>
        {resultSentences(replay).map((line, i) => (
          <div key={i} className={row}>
            {position(line.seat)}
            <span className={cx('min-w-0 flex-1 tabular', line.won ? 'font-semibold text-ink' : 'text-muted')}>{line.text}</span>
          </div>
        ))}
      </div>
    </section>
  );
});
