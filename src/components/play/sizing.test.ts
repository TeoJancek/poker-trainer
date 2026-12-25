import { describe, expect, it } from 'vitest';
import { fullDeck, shuffle } from '../../engine/deck';
import type { GameAction } from '../../engine/types';
import { newCash, newSng, dealHand, finishHand, canDeal } from '../../play/session';
import { handState, legalize, viewOf, withAction } from '../../play/table';
import type { HandRecord, PlaySession } from '../../play/types';
import { seededRng } from '../../postflop/random';
import { playActions } from './BetControls';
import { sizeToSlider, sizingFor, sliderToSize, stepSize } from './sizing';

const deckOf = (random: () => number) => shuffle(fullDeck(), (max) => Math.floor(random() * max));

/** Hero first to act: seat 0 is UTG with the button on seat 3. */
function utg(session: PlaySession): HandRecord {
  return dealHand({ ...session, button: 3 }, 'h', 1, fullDeck()).hand!;
}
const cash = () => utg(newCash('s', 1, seededRng(1)));
const sizing = (hand: HandRecord) => {
  const state = handState(hand);
  return sizingFor(state, viewOf(hand, state).legal, hand.game)!;
};
const summary = (hand: HandRecord) => sizing(hand).presets.map((p) => `${p.label} ${p.to}`);
const play = (hand: HandRecord, ...actions: GameAction[]) => actions.reduce(withAction, hand);

describe('sizingFor', () => {
  it('opens to 2.5bb, and to more with a limper in the pot', () => {
    expect(summary(cash())).toEqual(['Min 200', '2.5x 250', 'Pot 350', 'All-in 10000']);
    expect(sizing(cash()).initial).toBe(250);
    const limped = sizing(play(cash(), { type: 'call' }));
    expect([limped.initial, limped.presets[1].label]).toEqual([400, '4x']);
  });

  it('raises to 3x a raise and 2.5x a re-raise', () => {
    const raised = play(cash(), { type: 'raise', to: 250 });
    expect(summary(raised)).toEqual(['Min 400', '3x 750', 'Pot 900', 'All-in 10000']);
    expect(sizing(raised).initial).toBe(750);
    expect(sizing(play(raised, { type: 'raise', to: 800 })).initial).toBe(2000);
  });

  it('bets shares of the pot after the flop, in steps of 0.5bb', () => {
    const flop = play(cash(), { type: 'raise', to: 250 }, { type: 'call' }, ...Array<GameAction>(4).fill({ type: 'fold' }));
    expect(handState(flop).street).toBe('flop');
    expect(summary(flop)).toEqual(['33% 200', '50% 350', '75% 500', 'Pot 650', 'All-in 9750']);
    expect(sizing(flop)).toMatchObject({ type: 'bet', min: 100, initial: 350 });
    const facing = play(flop, { type: 'bet', to: 400 });
    expect(sizing(facing)).toMatchObject({ type: 'raise', min: 800, initial: 1200 });
  });

  it('uses steps of 10 chips in a Sit & Go, with the exact smallest and biggest size', () => {
    const session = newSng('s', 1, seededRng(2));
    session.seats[0].stack = 1487;
    const s = sizing(utg(session));
    expect(s).toMatchObject({ step: 10, min: 40, max: 1487, initial: 50 });
    expect(sliderToSize(1, s)).toBe(1487);
    expect(stepSize(1480, 1, s)).toBe(1487);
    expect(stepSize(1487, -1, s)).toBe(1480);
    expect(stepSize(40, -1, s)).toBe(40);
  });

  it('only offers all-in when nothing else is possible', () => {
    const session = newSng('s', 1, seededRng(2));
    session.seats[0].stack = 30;
    expect(sizing(utg(session))).toMatchObject({ min: 30, max: 30, initial: 30, presets: [{ id: 'allin', to: 30 }] });
  });

  it('goes back and forth between slider and size', () => {
    const s = sizing(cash());
    for (let i = 0; i <= 100; i++) {
      const to = sliderToSize(i / 100, s);
      expect(to >= s.min && to <= s.max && (to % s.step === 0 || to === s.max)).toBe(true);
      expect(sliderToSize(sizeToSlider(to, s), s)).toBe(to);
    }
  });

  it('every preset and default is a legal whole number of chips in random hands', () => {
    const random = seededRng(5);
    let checked = 0;
    for (const start of [newCash('c', 1, random), newSng('s', 1, random)] as PlaySession[]) {
      let session = start;
      for (let i = 0; i < 60 && canDeal(session); i++) {
        session = dealHand(session, `h${i}`, 1, deckOf(random));
        let hand = session.hand!;
        for (;;) {
          const state = handState(hand);
          if (state.result) break;
          const { legal } = viewOf(hand, state);
          const s = sizingFor(state, legal, hand.game);
          for (const to of s ? [s.initial, ...s.presets.map((p) => p.to)] : []) {
            expect(Number.isInteger(to)).toBe(true);
            expect(legalize({ type: s!.type, to }, legal)).toEqual({ type: s!.type, to });
            checked++;
          }
          if (s) expect(new Set(s.presets.map((p) => p.to)).size).toBe(s.presets.length);
          const r = random();
          hand = withAction(hand, legalize(s && r < 0.25 ? { type: s.type, to: s.presets[Math.floor(random() * s.presets.length)].to } : r < 0.75 ? { type: 'call' } : { type: 'fold' }, legal));
        }
        session = finishHand({ ...session, hand }, 1, random)!.session;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('playActions', () => {
  it('says "raise to" and what it adds; a call says what it costs', () => {
    const hand = play(cash(), { type: 'raise', to: 250 }, { type: 'raise', to: 750 }, ...Array<GameAction>(4).fill({ type: 'fold' }));
    const state = handState(hand);
    const { legal } = viewOf(hand, state);
    const s = sizingFor(state, legal, 'cash')!;
    const texts = (to: number) => playActions(legal, s, to, 250, hand).map((a) => [a.label.replace('\u00a0', ' '), a.detail, a.tone]);
    expect(texts(2000)).toEqual([['Fold', undefined, 'fold'], ['Call 5bb', undefined, 'call'], ['Raise to 20bb', 'adds 17.5bb', 'raise']]);
    expect(texts(10_000)[2]).toEqual(['All-in 100bb', 'adds 97.5bb', 'allin']);
  });

  it('adds big blinds as a second line in a Sit & Go', () => {
    const hand = utg(newSng('s', 1, seededRng(2)));
    const state = handState(hand);
    const { legal } = viewOf(hand, state);
    expect(playActions(legal, sizingFor(state, legal, 'sng'), 50, 0, hand).map((a) => [a.label.replace('\u00a0', ' '), a.detail])).toEqual([['Fold', undefined], ['Call 20', '1bb'], ['Raise to 50', '2.5bb']]);
  });
});
