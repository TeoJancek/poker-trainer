import { describe, expect, it } from 'vitest';
import { botMove, gradeMove } from '../play/brain';
import { handState, withAction } from '../play/table';
import type { HandRecord, LiveGrade } from '../play/types';
import { applyChanges, changesBetween, parseChanges } from './changes';
import { defaultData, exportPayload, parseAppData } from './persistence';
import { buyPlayChips, dealPlayHand, finishPlayHand, getAppData, leavePlay, replaceAll, savePlayHand, startPlay } from './store';

const GOOD: LiveGrade = { result: 'correct', basis: 'chart', best: 'Fold', explanation: 'Fine.', cost: 0 };

/** Bots play, hero checks or calls (never raises). */
function playOut(hand: HandRecord, grade: LiveGrade = GOOD): HandRecord {
  for (;;) {
    const state = handState(hand);
    if (state.toAct === null) return hand;
    if (state.toAct !== 0) {
      hand = withAction(hand, botMove(hand));
      continue;
    }
    const index = hand.actions ? hand.actions.split(' ').length : 0;
    hand = withAction(hand, state.currentBet > state.players[0].streetBet ? { type: 'fold' } : { type: 'check' });
    expect(gradeMove(hand, index)).toHaveProperty('result');
    hand = { ...hand, decisions: [...hand.decisions, { index, street: state.street, grade }] };
  }
}
const saved = () => parseAppData(JSON.parse(JSON.stringify(getAppData())));

describe('play mode in the store', () => {
  it('keeps the hand in progress, books it once, and survives a reload at every step', () => {
    replaceAll(defaultData());
    startPlay('cash');
    dealPlayHand('cash');
    const first = getAppData().play.cash!.hand!;
    dealPlayHand('cash'); // already dealt
    expect(getAppData().play.cash!.hand).toBe(first);
    expect(finishPlayHand(first)).toBe(false); // not over
    expect(saved()).toEqual(getAppData());

    const played = playOut(first);
    savePlayHand(played);
    expect(saved().play.cash!.hand).toEqual(played);
    expect(finishPlayHand(played)).toBe(true);
    expect(finishPlayHand(played)).toBe(false);
    const { play } = getAppData();
    expect(play.hands).toEqual([{ ...played, net: expect.any(Number) }]);
    expect(play.cash).toMatchObject({ hands: 1 });
    expect(play.cash!.hand).toBeUndefined();
    expect(saved()).toEqual(getAppData());
    expect(parseAppData(JSON.parse(exportPayload(getAppData())))).toEqual(getAppData());

    leavePlay('cash');
    expect(getAppData().play.cash).toBeUndefined();
    expect(getAppData().play.cashLog).toMatchObject([{ hands: 1 }]);
  });

  it('starting again books the old cash session, and an unused one leaves no trace', () => {
    replaceAll(defaultData());
    startPlay('cash');
    startPlay('cash');
    buyPlayChips();
    expect(getAppData().play.cashLog).toEqual([]);
    expect(getAppData().play.cash!.bought).toBe(10_000);
  });

  it('sends decisions to the coach like other training', () => {
    replaceAll(defaultData());
    startPlay('cash');
    const finishWith = (training: LiveGrade['training']) => {
      for (;;) {
        dealPlayHand('cash');
        const hand = playOut(getAppData().play.cash!.hand!, { ...GOOD, training });
        finishPlayHand(hand);
        if (hand.decisions.length) return hand.decisions.length;
      }
    };
    // Folding 72o is obvious: it says nothing about you.
    finishWith({ kind: 'preflop', spotId: 'RFI:UTG', hand: '72o', action: 'fold' });
    expect(getAppData().history).toHaveLength(0);
    const n = finishWith({ kind: 'preflop', spotId: 'RFI:UTG', hand: 'AA', action: 'fold' });
    expect(getAppData().history).toHaveLength(n);
    expect(getAppData().history[0]).toMatchObject({ source: 'play', result: 'mistake', hand: 'AA' });
    expect(Object.keys(getAppData().review.cards)).toHaveLength(1);

    const scenarioId = 'pf1:river:BTNvBB:pfr:AhKd:Qs7h2c9d3s:x-b33-c/x-b75-c/x';
    const m = finishWith({ kind: 'postflop', scenarioId, choice: 'allin', best: 'check', group: 'air', result: 'mistake', equity: 0.123 });
    expect(getAppData().postflop.records).toHaveLength(m);
    expect(getAppData().postflop.records[0]).toMatchObject({ source: 'play', scenarioId, equity: 0.12 });
    expect(Object.keys(getAppData().review.cards)).toHaveLength(2);
    expect(saved()).toEqual(getAppData());
  });

  it('counts a decision once when two tabs finish the same hand', () => {
    replaceAll(defaultData());
    startPlay('cash');
    dealPlayHand('cash');
    const before = getAppData();
    const training = { kind: 'preflop', spotId: 'RFI:UTG', hand: '72o', action: 'raise' } as const;
    let played = playOut(before.play.cash!.hand!);
    played = { ...played, decisions: [{ index: 0, street: 'preflop', grade: { ...GOOD, result: 'mistake', cost: 1, training } }] };
    const inOneTab = () => {
      replaceAll(before);
      finishPlayHand(played);
      return changesBetween(before, getAppData());
    };
    const [a, b] = [inOneTab(), inOneTab()];
    const both = applyChanges(applyChanges(before, a!), b!);
    expect(both.history).toHaveLength(1);
    expect(both.play.hands).toHaveLength(1);
    expect(both.rating).toBeLessThan(before.rating);
    expect(applyChanges(before, a!).rating).toBe(both.rating);
  });

  it('merges hands from two tabs and drops damaged parts without losing the rest', () => {
    replaceAll(defaultData());
    startPlay('cash');
    const base = getAppData();
    dealPlayHand('cash');
    finishPlayHand(playOut(getAppData().play.cash!.hand!));
    const here = getAppData();
    replaceAll(base);
    dealPlayHand('cash');
    finishPlayHand(playOut(getAppData().play.cash!.hand!));
    const there = getAppData();
    const changes = parseChanges(JSON.parse(JSON.stringify(changesBetween(base, here))));
    const merged = applyChanges(there, changes);
    expect(merged.play.hands.map((h) => h.id)).toEqual([there.play.hands[0].id, here.play.hands[0].id]);
    expect(applyChanges(merged, changes).play).toEqual(merged.play);

    const damaged = JSON.parse(JSON.stringify(there));
    damaged.play.hands.push({ id: 'x' }, { ...damaged.play.hands[0], cards: [1, 1] }, { ...damaged.play.hands[0], actions: 'zz' });
    damaged.play.cash.hand = { ...damaged.play.hands[0], actions: 'b1' };
    damaged.play.sng = { game: 'sng' };
    const read = parseAppData(damaged);
    expect(read.play.hands).toEqual(there.play.hands);
    expect(read.play.cash).toEqual(there.play.cash);
    expect(read.play.sng).toBeUndefined();
  });
});
