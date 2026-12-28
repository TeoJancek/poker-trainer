/** The coach keeps every stack depth apart: checkups, leaks, review cards and the Daily Drill. */
import { describe, expect, it } from 'vitest';
import type { HandClass } from '../poker/cards';
import { spotsForDrill } from '../poker/drill';
import { grade } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { DEPTHS, type Depth } from '../poker/sizes';
import { getSpot, spotTypesAt } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import { answerCheckupRun, createCheckupRun } from './checkup';
import { buildDailyRun, trainedDepths } from './daily';
import { toLocalDate } from './dates';
import { analyzeLeaks, mainAction, previousReport } from './leaks';
import { emptyDeck, reviewCardId } from './review';
import type { CheckupRun } from './types';

const NOW = new Date(2026, 11, 21, 12, 0).getTime();
const DAY = 86_400_000;
const TODAY = toLocalDate(NOW);

/** Answers a whole checkup, folding on the button and against every raise, and playing the main action otherwise. */
function played(stack: Depth, id = 'c'): CheckupRun {
  let run = createCheckupRun('full', 'all', seededRandom(5), NOW, id, stack);
  for (const item of run.items) {
    const spot = getSpot(item.spotId)!;
    const freqs = getFrequencies(spot.id, item.hand);
    const action = spot.type === 'RFI' && spot.hero !== 'BTN' ? mainAction(spot, freqs) : 'fold';
    run = answerCheckupRun(run, { action, result: grade(spot, freqs, action), ratingDelta: 0, ts: NOW }, NOW);
  }
  return run;
}
const rec = (spotId: string, hand: HandClass, ts: number, more: Partial<HistoryRecord> = {}): HistoryRecord => {
  const spot = getSpot(spotId)!;
  return { id: `${spotId}${ts}`, ts, spotId, spotType: spot.type, stack: spot.stack, hero: spot.hero, hand, action: 'fold', result: 'mistake', ratingDelta: 0, ...more };
};

describe('checkup per depth', () => {
  it('deals only spots of the chosen depth, of every type, and 100bb by default', () => {
    for (const stack of DEPTHS) {
      const run = createCheckupRun('full', 'all', seededRandom(1), NOW, 'c', stack);
      const spots = run.items.map((i) => getSpot(i.spotId)!);
      expect(run.items).toHaveLength(60);
      expect(new Set(spots.map((s) => s.stack))).toEqual(new Set([stack]));
      expect(new Set(spots.map((s) => s.type))).toEqual(new Set(spotTypesAt(stack)));
      expect(run.stack).toBe(stack === 100 ? undefined : stack);
      expect(new Set(run.items.map((i) => reviewCardId(i.spotId, i.hand))).size).toBe(60);
    }
    expect(createCheckupRun('quick', 'core', seededRandom(1), NOW).stack).toBeUndefined();
  });

  it('finds leaks at that depth, with drills and lessons for it', () => {
    for (const stack of [40, 25, 15, 10] as const) {
      const report = analyzeLeaks({ run: played(stack), history: [], now: NOW });
      expect(report.stack).toBe(stack);
      expect(report.leaks.length, `${stack}bb`).toBeGreaterThan(0);
      for (const leak of report.leaks) {
        expect(leak.drill.stack).toBe(stack);
        const spots = spotsForDrill(leak.drill);
        expect(spots.length).toBeGreaterThan(0);
        expect(new Set(spots.map((s) => s.stack))).toEqual(new Set([stack]));
        expect(leak.sentence).not.toMatch(/undefined/);
      }
      expect(['playing-25-40', 'raise-or-all-in', 'all-in-or-fold', 'calling-all-ins']).toContain(report.leaks[0].lessonId);
    }
  });

  it('counts only training answers of the same depth, and old answers as 100bb', () => {
    const history = [
      rec('RFI:CO', 'K9s', NOW - 3 * DAY, { stack: undefined }),
      rec('RFI:CO', 'K9s', NOW - 2 * DAY),
      rec('RFI:CO@25', 'K9s', NOW - DAY),
    ];
    const training = (stack: Depth) => analyzeLeaks({ run: played(stack), history, now: NOW }).trainingHands;
    expect([training(100), training(25), training(15)]).toEqual([2, 1, 0]);
  });

  it('compares a report only with the one before at the same depth', () => {
    const reports = ([100, 25, 100, 10] as const).map((stack, i) => ({ ...analyzeLeaks({ run: played(stack, `c${i}`), history: [], now: NOW + i }), id: `r${i}` }));
    expect(previousReport(reports, 100)?.id).toBe('r2');
    expect(previousReport(reports, 100, 2)?.id).toBe('r0');
    expect(previousReport(reports, 25, 1)).toBeUndefined();
    expect(previousReport(reports, 15)).toBeUndefined();
  });
});

describe('Daily Drill per depth', () => {
  const depthsOf = (history: HistoryRecord[], seed: number, reports = [] as ReturnType<typeof analyzeLeaks>[]) => {
    const run = buildDailyRun({ deck: emptyDeck(), reports, history, today: TODAY, random: seededRandom(seed), now: NOW });
    expect(run.items).toHaveLength(10);
    return new Set(run.items.map((i) => getSpot(i.spotId)!.stack));
  };

  it('only uses depths you have trained', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(depthsOf([], seed)).toEqual(new Set([100]));
      expect(depthsOf([rec('RFI:CO', 'K9s', 1, { stack: undefined })], seed)).toEqual(new Set([100]));
      expect(depthsOf([rec('RFI:CO@10', 'K9s', 1)], seed)).toEqual(new Set([10]));
      expect(depthsOf([rec('RFI:CO@10', 'K9s', 1), rec('RFI:CO@25', 'K9s', 2)], seed)).toEqual(new Set([10, 25]));
    }
    expect(trainedDepths([rec('RFI:CO', 'K9s', 1), rec('RFI:CO@15', 'K9s', 2)])).toEqual([15, 100]);
  });

  it('takes the leaks of every trained depth in turn', () => {
    const reports = ([100, 10] as const).map((stack) => analyzeLeaks({ run: played(stack), history: [], now: NOW }));
    expect(depthsOf([rec('RFI:CO', 'K9s', 1), rec('RFI:CO@10', 'K9s', 2)], 3, reports)).toEqual(new Set([100, 10]));
  });
});
