/**
 * The bots. Pure: the same view, style and random numbers give the same action.
 *
 *  - preflop.ts: the app's charts (charts.ts), bent by style (styles.ts); shortStack.ts: push or fold.
 *  - postflop.ts: equity against estimated ranges, pot odds, value, draws and bluffs.
 *  - ranges.ts: what the others can hold, from their style and actions; after the flop src/live/ranges.ts goes first.
 */
import type { GameAction } from '../engine/types';
import { readRanges } from '../live/ranges';
import type { RandomFn } from '../poker/cards';
import { postflopAction, type RangeReader } from './postflop';
import { preflopAction } from './preflop';
import type { BotStyle, TableView } from './types';

export interface BotOptions {
  /** Showdowns per equity estimate. */
  samples?: number;
  /** Where the opponents' postflop ranges come from. */
  ranges?: RangeReader;
}

/** About ±1.5 points of equity, which passes for a human's guess. */
const SAMPLES = 1000;

export function decide(view: TableView, style: BotStyle, random: RandomFn, { samples = SAMPLES, ranges = readRanges }: BotOptions = {}): GameAction {
  return view.street === 'preflop' ? preflopAction(view, style, random, samples) : postflopAction(view, style, random, samples, ranges);
}

/** What a bot does. Always a legal action. */
export function botAction(view: TableView, style: BotStyle, random: RandomFn): GameAction {
  return decide(view, style, random);
}
