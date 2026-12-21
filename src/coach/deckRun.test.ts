import { describe, expect, it } from 'vitest';
import { advanceDeckRun, answerDeckRun, currentDeckItem, deckAnswered, deckScore, finishDeckRun, isDeckAnswered, isLastDeckItem } from './deckRun';
import type { DeckAnswer, DeckItem, DeckRun } from './types';

const item = (hand: string): DeckItem => ({
  spotId: 'RFI:UTG',
  hand,
  cards: [
    { rank: 'A', suit: 's' },
    { rank: 'A', suit: 'h' },
  ],
  origin: 'weak',
});
const run = (n = 3): DeckRun => ({
  id: 'r',
  kind: 'daily',
  date: '2026-12-21',
  items: Array.from({ length: n }, (_, i) => item(`h${i}`)),
  answers: [],
  position: 0,
  finished: false,
  startedAt: 0,
  updatedAt: 0,
});
const ans = (result: DeckAnswer['result']): DeckAnswer => ({ action: 'raise', result, ratingDelta: 0, ts: 1 });

describe('deck runs', () => {
  it('answer → advance → … → finish, with feedback in between', () => {
    let r = run();
    expect(currentDeckItem(r)?.hand).toBe('h0');
    expect(isDeckAnswered(r)).toBe(false);
    expect(advanceDeckRun(r)).toBe(r); // can't skip an unanswered hand
    r = answerDeckRun(r, ans('correct'), 5);
    expect(isDeckAnswered(r)).toBe(true);
    expect(r.updatedAt).toBe(5);
    expect(answerDeckRun(r, ans('mistake'))).toBe(r); // no double answers
    r = advanceDeckRun(r, 6);
    expect(r.position).toBe(1);
    r = advanceDeckRun(answerDeckRun(r, ans('mixed')));
    expect(finishDeckRun(r)).toBe(r); // last hand not answered yet
    expect(isLastDeckItem(r)).toBe(true);
    r = answerDeckRun(r, ans('mistake'));
    expect(advanceDeckRun(r)).toBe(r); // nothing after the last hand
    expect(deckScore(r)).toBe(1.5);
    expect(deckAnswered(r)).toBe(3);
    const done = finishDeckRun(r, 9);
    expect(done).toMatchObject({ finished: true, updatedAt: 9 });
    expect(finishDeckRun(done)).toBe(done);
    expect(answerDeckRun(done, ans('correct'))).toBe(done);
    expect(advanceDeckRun(done)).toBe(done);
  });

  it('is pure', () => {
    const r = run();
    answerDeckRun(r, ans('correct'));
    expect(r.answers).toEqual([]);
  });
});
