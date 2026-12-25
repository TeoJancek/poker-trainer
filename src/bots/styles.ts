/** Every number that makes one bot different from another. Tuned with the simulation in bots.test.ts. */
import type { BotStyle } from './types';

/** The preflop situations that a style distorts in the same way. */
export type PreflopKind = 'open' | 'limped' | 'raised' | 'threeBet' | 'fourBet';

/** How the chart's ranges are bent: multipliers of their width, and a minimum share of all hands that isn't folded. */
export interface Bend {
  raise: number;
  play: number;
  /** 0..1 of all hands. */
  floor?: number;
}

export interface Style {
  preflop: Record<PreflopKind, Bend>;
  /** Random part of a raise size (0.1 = up to 10% either way). */
  sizeNoise: number;
  /** Extra equity wanted on top of the pot odds before calling (negative: calls too much), after and before the flop. */
  callMargin: number;
  allInMargin: number;
  /** Multiplies push/fold widths. */
  shove: number;
  /** Extra equity wanted for a big call near the bubble. */
  bubble: number;

  /** Equity against the hands that call that makes a bet a value bet, before the river and on it. */
  valueBar: number;
  riverValueBar: number;
  /** Chance to bet a value hand when the plan is to bet. */
  valueBet: number;
  slowPlay: number;
  /** Chance to bet without a value hand: a c-bet, a second barrel, a river bluff. */
  cBet: number;
  barrel: number;
  riverBluff: number;
  /** The same bets without having been the last to raise. */
  stab: number;
  valueRaise: number;
  drawRaise: number;
  bluffRaise: number;
  /** Chance to choose a size above the pot-control ones. */
  bigBets: number;

  // How others read this style.
  /** How much more (or less) it continues against a bet than a balanced player. */
  sticky: number;
  /** How often its bets are bluffs, compared with a balanced player. */
  bluffy: number;
}

export const STYLES: Record<BotStyle, Style> = {
  nit: {
    preflop: {
      open: { raise: 0.74, play: 0.76 },
      limped: { raise: 0.6, play: 0.75 },
      raised: { raise: 0.6, play: 0.62 },
      threeBet: { raise: 0.6, play: 0.62 },
      fourBet: { raise: 0.65, play: 0.6 },
    },
    sizeNoise: 0,
    callMargin: 0.04,
    allInMargin: 0.03,
    shove: 0.7,
    bubble: 0.06,
    valueBar: 0.57,
    riverValueBar: 0.62,
    valueBet: 0.8,
    slowPlay: 0.15,
    cBet: 0.38,
    barrel: 0.18,
    riverBluff: 0.1,
    stab: 0.35,
    valueRaise: 0.5,
    drawRaise: 0.04,
    bluffRaise: 0,
    bigBets: 0.05,
    sticky: 0.85,
    bluffy: 0.35,
  },
  tag: {
    preflop: {
      open: { raise: 1, play: 1 },
      limped: { raise: 0.95, play: 0.95 },
      raised: { raise: 1.05, play: 0.9 },
      threeBet: { raise: 1, play: 0.95 },
      fourBet: { raise: 1, play: 1 },
    },
    sizeNoise: 0.03,
    callMargin: -0.01,
    allInMargin: -0.005,
    shove: 0.95,
    bubble: 0.04,
    valueBar: 0.52,
    riverValueBar: 0.56,
    valueBet: 0.88,
    slowPlay: 0.12,
    cBet: 0.6,
    barrel: 0.42,
    riverBluff: 0.55,
    stab: 0.5,
    valueRaise: 0.6,
    drawRaise: 0.16,
    bluffRaise: 0.02,
    bigBets: 0.15,
    sticky: 1,
    bluffy: 1,
  },
  lag: {
    preflop: {
      open: { raise: 1.48, play: 1.48 },
      limped: { raise: 1.35, play: 1.3 },
      raised: { raise: 1.8, play: 1.3 },
      threeBet: { raise: 1.5, play: 1.2 },
      fourBet: { raise: 1.3, play: 1.2 },
    },
    sizeNoise: 0.12,
    callMargin: -0.05,
    allInMargin: -0.03,
    shove: 1.25,
    bubble: 0,
    valueBar: 0.5,
    riverValueBar: 0.53,
    valueBet: 0.92,
    slowPlay: 0.12,
    cBet: 0.72,
    barrel: 0.55,
    riverBluff: 0.8,
    stab: 0.6,
    valueRaise: 0.7,
    drawRaise: 0.3,
    bluffRaise: 0.06,
    bigBets: 0.4,
    sticky: 1.08,
    bluffy: 1.7,
  },
  station: {
    preflop: {
      open: { raise: 0.32, play: 1.3, floor: 0.42 },
      limped: { raise: 0.28, play: 1.25, floor: 0.45 },
      raised: { raise: 0.3, play: 1.5, floor: 0.36 },
      threeBet: { raise: 0.3, play: 1.4, floor: 0.14 },
      fourBet: { raise: 0.6, play: 1.4, floor: 0.05 },
    },
    sizeNoise: 0.12,
    callMargin: -0.15,
    allInMargin: -0.07,
    shove: 0.7,
    bubble: 0,
    valueBar: 0.63,
    riverValueBar: 0.68,
    valueBet: 0.5,
    slowPlay: 0.4,
    cBet: 0.1,
    barrel: 0.04,
    riverBluff: 0.02,
    stab: 0.6,
    valueRaise: 0.22,
    drawRaise: 0.01,
    bluffRaise: 0,
    bigBets: 0.05,
    sticky: 1.5,
    bluffy: 0.3,
  },
};

/** The human's style isn't known, so others treat them as a solid player. */
export const styleOf = (style: BotStyle | null | undefined): BotStyle => style ?? 'tag';
