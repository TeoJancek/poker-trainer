/** Bet and raise sizes: the legal range, the preset chips and the size that's picked at first. Pure, in chips. */
import { potTotal } from '../../engine/game';
import type { GameState, LegalActions } from '../../engine/types';
import type { PlayGame } from '../../play/types';

/** Stacks up to this many big blinds are played all-in or fold. */
export const PUSH_FOLD_BB = 15;

export interface SizePreset {
  id: string;
  label: string;
  /** Street total, as in "raise to". */
  to: number;
}

export interface Sizing {
  type: 'bet' | 'raise';
  min: number;
  max: number;
  step: number;
  presets: SizePreset[];
  initial: number;
}

/** 0.5bb in a cash game, 10 chips in a Sit & Go. The smallest and the biggest size are always exact. */
export const sizeStep = (game: PlayGame, bigBlind: number): number => (game === 'cash' ? bigBlind / 2 : 10);

export const clampSize = (to: number, { min, max }: Pick<Sizing, 'min' | 'max'>): number => Math.min(max, Math.max(min, Math.round(to)));

const rounded = (to: number, step: number) => Math.round(to / step) * step;

/** One step up or down, landing on whole steps. */
export function stepSize(to: number, direction: 1 | -1, sizing: Pick<Sizing, 'min' | 'max' | 'step'>): number {
  const { step } = sizing;
  return clampSize(direction > 0 ? (Math.floor(to / step) + 1) * step : (Math.ceil(to / step) - 1) * step, sizing);
}

/** The slider moves slowly through small sizes, where a little matters, and faster towards all-in. */
const CURVE = 2.2;
export const sizeToSlider = (to: number, { min, max }: Pick<Sizing, 'min' | 'max'>): number => (max > min ? ((to - min) / (max - min)) ** (1 / CURVE) : 1);
export function sliderToSize(position: number, sizing: Pick<Sizing, 'min' | 'max' | 'step'>): number {
  const { min, max, step } = sizing;
  if (position <= 0) return min;
  if (position >= 1) return max;
  return clampSize(rounded(min + (max - min) * position ** CURVE, step), sizing);
}

/** Null when hero can't bet or raise. */
export function sizingFor(state: GameState, legal: LegalActions, game: PlayGame): Sizing | null {
  const range = legal.raise ?? legal.bet;
  if (!range) return null;
  const { bigBlind } = state.config;
  const step = sizeStep(game, bigBlind);
  const fit = { ...range, step };
  const type = legal.raise ? 'raise' : 'bet';
  const pot = potTotal(state);
  const call = legal.call?.amount ?? 0;
  /** A bet of this share of the pot; facing a bet, the raise on top of the call. */
  const share = (part: number) => state.currentBet + (pot + call) * part;

  const wishes: SizePreset[] = [];
  let first: number;
  if (state.street === 'preflop') {
    const actions = state.events.filter((e) => e.type === 'action');
    const raises = actions.filter((e) => e.action === 'raise').length;
    const limps = actions.filter((e) => e.action === 'call').length;
    // Open to 2.5bb, 3bb plus 1bb for each limper, 3x a raise, 2.5x a re-raise.
    const times = raises === 1 ? 3 : !raises && limps ? 3 + limps : 2.5;
    first = state.currentBet * times;
    wishes.push({ id: 'min', label: 'Min', to: range.min }, { id: 'times', label: `${times}x`, to: first }, { id: 'pot', label: 'Pot', to: share(1) });
  } else {
    first = call ? state.currentBet * 3 : share(0.5);
    wishes.push({ id: '33', label: '33%', to: share(0.33) }, { id: '50', label: '50%', to: share(0.5) }, { id: '75', label: '75%', to: share(0.75) }, { id: 'pot', label: 'Pot', to: share(1) });
  }

  const presets: SizePreset[] = [];
  for (const wish of wishes) {
    const to = wish.id === 'min' ? range.min : rounded(wish.to, step);
    if (to < range.min || to >= range.max || presets.some((p) => p.to === to)) continue;
    presets.push({ ...wish, to });
  }
  presets.push({ id: 'allin', label: 'All-in', to: range.max });
  // With a short stack the first move is all-in or fold.
  const me = state.players[legal.seat];
  const short = state.street === 'preflop' && me.stack + me.totalBet <= PUSH_FOLD_BB * bigBlind;
  return { type, ...fit, presets, initial: short ? range.max : clampSize(rounded(first, step), range) };
}
