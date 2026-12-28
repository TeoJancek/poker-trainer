import { describe, expect, it } from 'vitest';
import { completionPercent, isCompleted, quizScore, recordQuiz } from './progress';
import { LESSONS } from './lessons';
import { GLOSSARY, SPOT_TYPE_TERMS, getTerm } from './glossary';
import { ALL_SPOT_TYPES, getSpot } from '../poker/spots';
import { spotsForDrill } from '../poker/drill';

const ids = ['a', 'b', 'c'];

describe('lesson quiz scoring', () => {
  it('scores correct 1, mixed ½, mistake 0', () => {
    expect(quizScore(['correct', 'correct', 'mixed', 'mistake', 'correct'])).toBe(3.5);
    expect(quizScore([])).toBe(0);
  });

  it('keeps the best score and counts attempts', () => {
    let map = recordQuiz({}, 'a', 2, 1);
    map = recordQuiz(map, 'a', 4.5, 2);
    map = recordQuiz(map, 'a', 3, 3);
    expect(map.a).toEqual({ bestScore: 4.5, attempts: 3, lastPlayed: 3 });
    expect(isCompleted(map.a)).toBe(true);
    expect(isCompleted(recordQuiz({}, 'b', 2.5).b)).toBe(false);
  });

  it('computes completion', () => {
    const map = recordQuiz(recordQuiz({}, 'a', 5), 'b', 1);
    expect(completionPercent(ids, map)).toBe(33);
  });
});

describe('lesson and glossary data', () => {
  it('has 19 lessons with unique ids, short bodies and a quiz that deals spots', () => {
    expect(LESSONS).toHaveLength(19);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(19);
    for (const lesson of LESSONS) {
      const words = lesson.body.split(/\s+/).filter(Boolean).length;
      expect(words, lesson.id).toBeLessThanOrEqual(260);
      expect(spotsForDrill(lesson.practice).length, lesson.id).toBeGreaterThan(0);
      for (const v of lesson.visuals ?? []) {
        for (const id of 'spotIds' in v ? v.spotIds : 'spotId' in v ? [v.spotId] : []) {
          expect(getSpot(id), `${lesson.id} visual ${id}`).toBeDefined();
        }
      }
    }
  });

  it('defines every glossary term referenced by spot types', () => {
    for (const t of ALL_SPOT_TYPES) {
      expect(SPOT_TYPE_TERMS[t].length, t).toBeGreaterThan(0);
      for (const id of SPOT_TYPE_TERMS[t]) expect(getTerm(id), id).toBeDefined();
    }
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
  });
});
