/** Hero's decision: the size (preset chips, slider, − and +) and the big buttons. Keyboard: F, C, R, A, arrows, Enter. */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { MinusIcon, PlusIcon, buttonClass, cx, isModalOpen } from '../../design';
import type { GameAction, GameState, LegalActions } from '../../engine/types';
import { ActionBar } from '../table/ActionBar';
import type { BarAction } from '../table/types';
import { sizeToSlider, sizingFor, sliderToSize, stepSize, type Sizing } from './sizing';
import { inBb, money, type Money } from './text';

/** Two bet sizes in a Sit & Go: chips first, big blinds second. */
const detailOf = (chips: number, added: number, m: Money) => (m.game === 'cash' ? `adds ${money(added, m)}` : added === chips ? inBb(chips, m.bigBlind) : `${inBb(chips, m.bigBlind)}, adds ${money(added, m)}`);

/** The buttons for a legal set of actions. `to` is the picked size. Pure. */
export function playActions(legal: LegalActions, sizing: Sizing | null, to: number, inFront: number, m: Money): BarAction[] {
  const actions: BarAction[] = [];
  if (legal.canFold) actions.push({ id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' });
  if (legal.canCheck) actions.push({ id: 'check', label: 'Check', tone: 'check', shortcut: 'C' });
  if (legal.call) {
    const { amount, allIn } = legal.call;
    const detail = [m.game === 'sng' && inBb(amount, m.bigBlind), allIn && 'all-in'].filter(Boolean).join(', ');
    actions.push({ id: 'call', label: `Call ${money(amount, m)}`, ...(detail ? { detail } : {}), tone: 'call', shortcut: 'C' });
  }
  if (sizing) {
    const allIn = to === sizing.max;
    const label = allIn ? `All-in ${money(to, m)}` : `${sizing.type === 'bet' ? 'Bet' : 'Raise to'}\u00a0${money(to, m)}`;
    const detail = sizing.type === 'bet' && !allIn && m.game === 'cash' ? undefined : detailOf(to, to - inFront, m);
    actions.push({ id: 'raise', label, detail, tone: allIn ? 'allin' : 'raise', shortcut: 'R', ariaLabel: `${label.replace('\u00a0', ' ')}${detail ? `, ${detail}` : ''}` });
  }
  return actions;
}

const ARROWS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
/** The slider's own steps; sizes snap to whole steps anyway. */
const SLIDER_MAX = 1000;

/** Mount it with a new key for every decision. */
export function BetControls({ state, legal, m, onAct }: { state: GameState; legal: LegalActions; m: Money; onAct: (action: GameAction) => void }) {
  const sizing = useMemo(() => sizingFor(state, legal, m.game), [state, legal, m.game]);
  const [to, setTo] = useState(sizing?.initial ?? 0);
  const actions = playActions(legal, sizing, to, state.players[legal.seat].streetBet, m);

  const run = (id: string) => {
    if (id === 'raise' && sizing) onAct({ type: sizing.type, to });
    else if (id === 'fold' || id === 'check' || id === 'call') onAct({ type: id });
  };

  // No dependencies: always the newest size.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isModalOpen()) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const onSize = target?.closest('[data-size]') != null;
      // Enter and Space belong to the button that has the focus; on the size controls Enter confirms the raise.
      if ((e.key === 'Enter' || e.key === ' ') && !onSize && target?.closest('button, a')) return;
      const step = ARROWS[e.key];
      if (step && sizing) {
        e.preventDefault();
        setTo((old) => stepSize(old, step, sizing));
        return;
      }
      if (e.repeat) return;
      const key = e.key === 'Enter' ? 'R' : e.key.toUpperCase();
      if (key === 'A' && sizing) return setTo(sizing.max);
      const action = actions.find((a) => a.shortcut === key);
      if (!action) return;
      e.preventDefault();
      run(action.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const adjustable = sizing !== null && sizing.max > sizing.min;
  return (
    <div className="flex h-full flex-col justify-end gap-2.5 compact:gap-2 short:gap-2" data-sound="own">
      {adjustable && (
        <div className="space-y-2 compact:space-y-1.5 short:space-y-1.5" data-size>
          <div className="flex gap-1.5" role="group" aria-label="Preset sizes">
            {sizing.presets.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={to === p.to}
                aria-label={`${p.label}, ${money(p.to, m)}`}
                aria-keyshortcuts={p.id === 'allin' ? 'A' : undefined}
                onClick={() => setTo(p.to)}
                className="ds-chip hit-44 relative h-9! min-w-0! flex-1 px-1! text-[13px]!"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <StepButton direction={-1} disabled={to <= sizing.min} onClick={() => setTo(stepSize(to, -1, sizing))} />
            <input
              type="range"
              min={0}
              max={SLIDER_MAX}
              value={Math.round(sizeToSlider(to, sizing) * SLIDER_MAX)}
              onChange={(e) => setTo(sliderToSize(Number(e.target.value) / SLIDER_MAX, sizing))}
              aria-label={sizing.type === 'bet' ? 'Bet size' : 'Raise to'}
              aria-valuetext={money(to, m)}
              className="play-range min-w-0 flex-1"
              style={{ '--fill': `${sizeToSlider(to, sizing) * 100}%` } as CSSProperties}
            />
            <StepButton direction={1} disabled={to >= sizing.max} onClick={() => setTo(stepSize(to, 1, sizing))} />
          </div>
        </div>
      )}
      <ActionBar actions={actions} onAction={run} />
    </div>
  );
}

function StepButton({ direction, disabled, onClick }: { direction: 1 | -1; disabled: boolean; onClick: () => void }) {
  const Icon = direction > 0 ? PlusIcon : MinusIcon;
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={direction > 0 ? 'More' : 'Less'} className={cx(buttonClass({ size: 'sm', iconOnly: true }), 'hit-44 relative size-9! shrink-0')}>
      <Icon width={17} height={17} strokeWidth={2.4} />
    </button>
  );
}
