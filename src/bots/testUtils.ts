/** Bots against bots, through the real sessions, with the numbers players use to describe a style. */
import { fullDeck, shuffle } from '../engine/deck';
import { applyAction, createHand } from '../engine/game';
import type { GameAction, GameState } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { dealHand, finishHand } from '../play/session';
import { handConfig, viewOf, withAction } from '../play/table';
import type { HandRecord, PlaySession } from '../play/types';
import { decide, type BotOptions } from './index';
import type { BotStyle, TableView } from './types';

export type Watch = (view: TableView, style: BotStyle, action: GameAction, state: GameState) => void;

/** Plays the hand in progress to its end. Every seat is a bot; `heroStyle` plays the human's. */
export function playHand(hand: HandRecord, random: RandomFn, options: BotOptions, heroStyle: BotStyle, watch?: Watch): { hand: HandRecord; state: GameState } {
  let state = createHand(handConfig(hand));
  for (let i = 0; i < 300; i++) {
    if (state.result) return { hand, state };
    const view = viewOf(hand, state);
    const style = view.styles[view.seat] ?? heroStyle;
    const action = decide(view, style, random, options);
    watch?.(view, style, action, state);
    state = applyAction(state, action);
    hand = withAction(hand, action);
  }
  throw new Error('The hand never ends');
}

export function playNext<T extends PlaySession>(session: T, random: RandomFn, options: BotOptions, heroStyle: BotStyle, watch?: Watch): { session: T; hand: HandRecord; state: GameState } {
  const dealt = dealHand(session, `h${session.hands}`, 1, shuffle(fullDeck(), (max) => Math.floor(random() * max)));
  const { hand, state } = playHand(dealt.hand!, random, options, heroStyle, watch);
  return { ...finishHand({ ...dealt, hand }, 2, random)!, state };
}

const counters = () => ({ hands: 0, vpip: 0, pfr: 0, threeBetChances: 0, threeBets: 0, bets: 0, calls: 0, flops: 0, showdowns: 0, facedBets: 0, folds: 0, checks: 0, net: 0 });
export type Counters = ReturnType<typeof counters>;

export class StyleStats {
  readonly by: Record<BotStyle, Counters> = { nit: counters(), tag: counters(), lag: counters(), station: counters() };

  /** Adds a finished hand. */
  add(hand: HandRecord, state: GameState, heroStyle: BotStyle): void {
    hand.seats.forEach((player, seat) => {
      const c = this.by[player.style ?? heroStyle];
      let raises = 0;
      let paid = false;
      let raised = false;
      let chance = false;
      let threeBet = false;
      let sawFlop = false;
      let folded = false;
      for (const e of state.events) {
        if (e.type === 'street' && e.street === 'flop' && !folded) sawFlop = true;
        if (e.type !== 'action') continue;
        const aggressive = e.action === 'bet' || e.action === 'raise';
        if (e.seat === seat) {
          if (e.action === 'fold') folded = true;
          if (e.street === 'preflop') {
            if (raises === 1 && !raised) chance = true;
            if (aggressive && raises === 1 && !raised) threeBet = true;
            if (aggressive || e.action === 'call') paid = true;
            if (aggressive) raised = true;
          } else {
            if (aggressive) c.bets++;
            if (e.action === 'call') c.calls++;
            if (e.action === 'check') c.checks++;
          }
        }
        if (aggressive && e.street === 'preflop') raises++;
      }
      // Facing a bet = every postflop fold, call or raise.
      for (const e of state.events) {
        if (e.type !== 'action' || e.seat !== seat || e.street === 'preflop' || e.action === 'check' || e.action === 'bet') continue;
        c.facedBets++;
        if (e.action === 'fold') c.folds++;
      }
      c.hands++;
      c.vpip += Number(paid);
      c.pfr += Number(raised);
      c.threeBetChances += Number(chance);
      c.threeBets += Number(threeBet);
      c.flops += Number(sawFlop);
      c.showdowns += Number(sawFlop && !folded && state.result!.showdown);
      c.net += state.result!.net[seat] / hand.bigBlind;
    });
  }

  /** Percentages (0–100), the aggression factor and bb/100. */
  read(style: BotStyle) {
    const c = this.by[style];
    const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);
    return {
      hands: c.hands,
      vpip: pct(c.vpip, c.hands),
      pfr: pct(c.pfr, c.hands),
      threeBet: pct(c.threeBets, c.threeBetChances),
      aggression: c.calls ? c.bets / c.calls : 0,
      showdown: pct(c.showdowns, c.flops),
      foldToBet: pct(c.folds, c.facedBets),
      per100: c.hands ? (100 * c.net) / c.hands : 0,
    };
  }
}
