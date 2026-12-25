/**
 * Decisions without a chart or a drill: every option gets a price in chips from equity against the estimated
 * ranges, and the gap to the best one makes the grade. The words always follow the numbers.
 */
import type { TableView } from '../bots/types';
import type { Result } from '../poker/grading';
import { SNG_PAYOUTS } from '../play/session';
import { capitalize, pct } from './text';

export type Move = 'fold' | 'check' | 'call' | 'bet' | 'raise';

export interface PricedOption {
  move: Move;
  /** Chips relative to folding (or, without a bet, to giving up the pot). */
  ev: number;
  /** As a button says it. */
  text: string;
  /** Bets and raises. */
  folds?: number;
  called?: number;
  /** Never better, or never worse than this, whatever the numbers say. */
  limit?: Result;
  floor?: Result;
}

export interface Price {
  /** Chips to call, and everything hero can win before calling (what a shorter stack can't win is left out). */
  call: number;
  pot: number;
  /** Equity a call needs. */
  need: number;
}

export function priceOf(view: TableView): Price {
  const me = view.players[view.seat];
  const call = view.legal.call?.amount ?? 0;
  const reach = me.totalBet + call;
  const pot = view.players.reduce((sum, p) => sum + (p.seat === view.seat ? me.totalBet : Math.min(p.totalBet, reach)), 0);
  return { call, pot, need: call > 0 ? call / (pot + call) : 0 };
}

/** The shares of the prizes that are still to win in a Sit & Go. */
const PRIZES = SNG_PAYOUTS;

/** What stacks are worth in shares of the prize pool (ICM): the chance to win is the share of the chips, and so on for second place. */
export function prizeShare(stacks: readonly number[], player: number): number {
  const total = stacks.reduce((a, b) => a + b, 0);
  const mine = stacks[player];
  if (mine <= 0) return 0;
  let second = 0;
  stacks.forEach((s, i) => {
    if (i !== player && s > 0) second += (s / total) * (mine / (total - s));
  });
  return (mine / total) * PRIZES[0] + second * PRIZES[1];
}

/** The extra equity a big call needs in a Sit & Go, because chips you lose are worth more than chips you win. Nothing in cash. */
export function prizeMargin(view: TableView): number {
  if (view.game !== 'sng' || view.players.length < 3) return 0;
  const { call, pot, need } = priceOf(view);
  if (!call) return 0;
  // Against the player with the most chips in, the others keep what they have behind.
  const rival = view.players.filter((p) => p.seat !== view.seat && !p.folded).reduce((a, b) => (b.totalBet > a.totalBet ? b : a));
  const middle = view.players.reduce((sum, p) => sum + p.totalBet, 0);
  const value = (mine: number, theirs: number) => prizeShare(view.players.map((p) => (p.seat === view.seat ? mine : p.seat === rival.seat ? theirs : p.stack)), view.seat);
  const me = view.players[view.seat];
  const fold = value(me.stack, rival.stack + middle);
  const win = value(me.stack + pot, rival.stack + middle - pot);
  const lose = value(me.stack - call, rival.stack + middle + call);
  return win > lose ? clamp01((fold - lose) / (win - lose)) - need : 0;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Said when the margin decides or nearly does. */
export function prizeNote(view: TableView, margin: number, equity: number, need: number): string | undefined {
  if (margin < 0.025 || equity - need > margin + 0.08 || equity < need - 0.03) return undefined;
  const why = view.players.length === 3 ? 'With 3 players left and 2 paid, going out now pays nothing' : 'Chips you lose here are worth more than chips you win';
  return `${why}, so you need about ${pct(need + margin)} instead.`;
}

/** Gaps to the best option, as a share of the pot. Folding is compared more strictly: there the price is known. */
const GAPS = { good: 0.05, ok: 0.18 };
const FOLD_GAPS = { good: 0.02, ok: 0.065 };

/** The best option and the grade of the one that was taken. */
export function gradeOptions(options: readonly PricedOption[], taken: PricedOption, pot: number): { best: PricedOption; result: Result } {
  let best = options.find((o) => o.limit !== 'mistake' && (o.move === 'fold' || o.move === 'check' || o.move === 'call'))!;
  for (const o of options) if ((!o.limit || o.limit === 'correct') && o.ev > best.ev) best = o;
  if (taken === best) return { best, result: 'correct' };
  const gaps = taken.move === 'fold' || best.move === 'fold' ? FOLD_GAPS : GAPS;
  const gap = (best.ev - taken.ev) / pot;
  let result: Result = gap <= gaps.good ? 'correct' : gap <= gaps.ok ? 'mixed' : 'mistake';
  if (taken.limit === 'mistake' || (taken.limit === 'mixed' && result === 'correct')) result = taken.limit;
  if (taken.floor === 'mixed' && result === 'mistake') result = 'mixed';
  return { best, result };
}

export interface Story {
  taken: PricedOption;
  best: PricedOption;
  result: Result;
  equity: number;
  need: number;
  /** More betting can follow, so raw equity isn't the whole story. */
  open: boolean;
  /** A draw that wins more when it hits. */
  draw?: boolean;
  /** Extra condition that moved a close call, e.g. the bubble. */
  note?: string;
}

const DOING: Record<Move, string> = { fold: 'folding', check: 'checking', call: 'calling', bet: 'betting', raise: 'raising' };
const doing = (o: PricedOption) => (o.text === 'All-in' ? 'going all-in' : DOING[o.move]);
const numbers = (o: PricedOption) => (o.folds! < 0.05 ? `somebody nearly always calls and you have ${pct(o.called!)} equity then` : `everybody folds about ${pct(o.folds!)} of the time and you have ${pct(o.called!)} equity when called`);

export function tell(story: Story): string {
  const { taken, best, result, equity, need, open, draw, note } = story;
  const price = `You have ${pct(equity)} equity against their likely hands and need ${pct(need)} to call`;
  const extra = Math.round(equity * 100) - Math.round(need * 100);
  const later = draw ? 'when your draw hits you can win more chips later' : '';
  const tail = note ? ` ${note}` : '';
  switch (taken.move) {
    case 'fold':
      if (best.move === 'fold') {
        if (extra < 0) return `${price}: not enough, so fold.${tail}`;
        if (note) return `${price}. ${note} Folding is right.`;
        return open ? `${price}, but you'll often have to give up later in the hand. Folding is right.` : `${price}: about break-even, so folding is fine.`;
      }
      if (result === 'correct') return `${price}: so close that folding costs almost nothing.`;
      if (best.move === 'raise') return `${price}. ${capitalize(doing(best))} is better than folding: ${numbers(best)}.`;
      if (extra <= 0 && !open) return `${price}, but nobody should fold a hand this strong before the flop: their range may be wider than it looks.`;
      if (extra <= 0) return `${price}, but ${later || 'you win more chips when you hit'}. ${result === 'mixed' ? 'Folding is OK, calling a little better.' : 'Call instead.'}`;
      return result === 'mixed' ? `${price}. Folding is OK but a little tight.` : `${price}: folding gives up too much. Call instead.`;
    case 'call':
      if (best.move === 'fold') {
        const why = extra < 0 ? ': not enough' : note || !open ? ': too close' : ', but you\'ll often have to give up later in the hand';
        if (result === 'correct') return `${price}: about break-even, so calling is fine.${tail}`;
        return `${price}${why}.${tail} ${result === 'mixed' ? 'Folding is a little better.' : 'Fold instead.'}`;
      }
      if (best.move === 'call') {
        if (extra < 0) return `${price}${later ? `, but ${later}` : open ? '' : ', but this hand is too strong to fold'}. Calling is fine.`;
        return `${price}: ${extra >= 15 ? 'a clear call' : extra >= 4 ? 'a good call' : 'just enough'}.${tail}`;
      }
      if (result === 'correct') return `${price}: calling is fine. ${capitalize(doing(best))} works too.`;
      return `${price}, ${result === 'mixed' ? 'so calling is OK' : 'but just calling is too passive'}. ${capitalize(doing(best))} is better: ${numbers(best)}.`;
    case 'check':
      if (best.move === 'check') {
        if (equity >= 0.5) return `You have ${pct(equity)} equity, but a bet mostly gets called by better hands. Checking is fine.`;
        return `You have ${pct(equity)} equity against their likely hands: not enough to bet for value. Checking is fine.`;
      }
      if (result === 'correct') return `You have ${pct(equity)} equity. Checking is fine, and ${doing(best)} works too.`;
      return `You have ${pct(equity)} equity. ${result === 'mixed' ? 'Checking is OK, but' : 'Checking wins too little here:'} ${doing(best)} is better, because ${numbers(best)}.`;
    default: {
      const word = capitalize(doing(taken));
      if (result === 'correct') return taken.called! >= 0.5 ? `${word} for value is good: you have ${pct(taken.called!)} equity even when called.` : `${word} is good here: ${numbers(taken)}.`;
      const instead = best.move === taken.move ? `${best.text} is better.` : `${capitalize(doing(best))} is ${result === 'mixed' ? 'a little ' : ''}better.`;
      if (best.text === 'All-in' && taken.called! >= 0.4) return `${word} to this size leaves you too few chips to fold later, so put them all in. Going all-in is ${result === 'mixed' ? 'a little ' : ''}better: ${numbers(best)}.`;
      if (result === 'mixed') return `${word} is OK: ${numbers(taken)}. ${instead}`;
      if (taken.called! >= 0.5) return `${word} builds a bigger pot than your hand wants: ${numbers(taken)}. ${instead}`;
      return `When you get called you have only ${pct(taken.called!)} equity, and everybody folds about ${pct(taken.folds!)} of the time: not enough. ${instead}`;
    }
  }
}
