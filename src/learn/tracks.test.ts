import { describe, expect, it } from 'vitest';
import { defaultData, exportPayload, parseAppData } from '../state/persistence';
import { LESSONS } from './lessons';
import { recordQuiz, type LessonProgressMap } from './progress';
import { COURSE, TRACKS, getTrack, isLessonOpen, isTrackOpen, learnerOf, lessonAfter, lessonPlace, recommendedLesson, trackProgress, unlockHint, type Learner } from './tracks';

const passed = (...ids: string[]): LessonProgressMap => ids.reduce<LessonProgressMap>((map, id) => recordQuiz(map, id, 4, 1), {});
const learner = (lessons: LessonProgressMap = {}, more: Partial<Learner> = {}): Learner => ({ lessons, openLessons: [], unlockAll: false, ...more });
const open = (l: Learner) => COURSE.filter((id) => isLessonOpen(id, l));
const [fundamentals, preflop, postflop] = TRACKS;

describe('tracks', () => {
  it('put every lesson in exactly one track', () => {
    expect([...COURSE].sort()).toEqual(LESSONS.map((l) => l.id).sort());
    expect(new Set(COURSE).size).toBe(COURSE.length);
    expect(TRACKS.map((t) => t.name)).toEqual(['Fundamentals', 'Preflop', 'Postflop', 'Short stacks']);
    expect(lessonPlace('vs-open')).toBe('Preflop · Lesson 2');
  });

  it('open Fundamentals first, then Preflop and Postflop side by side', () => {
    expect(open(learner())).toEqual(['positions-grid']);
    expect(open(learner(passed('positions-grid')))).toEqual(['positions-grid', 'sizing']);
    expect(unlockHint('rfi', learner())).toBe('Finish Fundamentals to unlock.');
    const ready = passed(...fundamentals.lessons);
    expect(open(learner(ready))).toEqual([...fundamentals.lessons, 'rfi', 'postflop-equity']);
    // One track doesn't wait for the other.
    expect(open(learner({ ...ready, ...passed('postflop-equity') }))).toContain('postflop-cbet');
    expect(open(learner({ ...ready, ...passed('rfi') }))).not.toContain('postflop-cbet');
    expect(unlockHint('vs-open', learner(ready))).toContain('Opening when folded to you');
  });

  it('needs a pass, not just an attempt, to open the next lesson', () => {
    expect(open(learner(recordQuiz({}, 'positions-grid', 2)))).toEqual(['positions-grid']);
  });

  it('all open with "Unlock all lessons"', () => {
    expect(open(learner({}, { unlockAll: true }))).toEqual([...COURSE]);
    expect(TRACKS.every((t) => isTrackOpen(t, learner({}, { unlockAll: true })))).toBe(true);
  });

  it('count progress and know the next lesson', () => {
    const l = learner(passed(...fundamentals.lessons, 'rfi', 'vs-open'));
    expect(trackProgress(preflop, l)).toMatchObject({ done: 2, total: 8, percent: 25, next: { id: 'bb-defense' } });
    expect(trackProgress(postflop, l)).toMatchObject({ done: 0, next: { id: 'postflop-equity' } });
    expect(trackProgress(postflop, learner()).next).toBeUndefined();
    expect(recommendedLesson(learner())?.id).toBe('positions-grid');
    expect(recommendedLesson(l)?.id).toBe('bb-defense');
    expect(recommendedLesson(learner(passed(...COURSE)))).toBeUndefined();
  });

  it('go on in the same track after a lesson, then in the course', () => {
    const ready = passed(...fundamentals.lessons);
    expect(lessonAfter('postflop-equity', learner({ ...ready, ...passed('postflop-equity') }))?.id).toBe('postflop-cbet');
    expect(lessonAfter('postflop-barrel', learner({ ...ready, ...passed(...postflop.lessons) }))?.id).toBe('rfi');
    expect(lessonAfter('pot-odds', learner(ready))?.id).toBe('rfi');
  });
});

describe('moving older progress into tracks', () => {
  /** Progress from the single list of 13 lessons. */
  const old = (lessons: LessonProgressMap) => {
    const { openLessons: _open, ...rest } = { ...defaultData(), version: 5, lessons };
    return JSON.parse(JSON.stringify(rest)) as unknown;
  };

  it('keeps every score', () => {
    const lessons = { ...passed('positions-grid', 'rfi', 'sizing'), 'vs-open': { bestScore: 2.5, attempts: 3, lastPlayed: 9 } };
    expect(parseAppData(old(lessons)).lessons).toEqual(lessons);
  });

  it('never locks a lesson that was open', () => {
    // Positions passed: lesson 2 (now in Preflop) was open.
    let l = learnerOf(parseAppData(old(passed('positions-grid'))));
    expect(open(l)).toEqual(['positions-grid', 'sizing', 'rfi']);
    // Four passed: "BB defense" was open; the track goes on from there although Fundamentals has a new lesson.
    l = learnerOf(parseAppData(old(passed('positions-grid', 'rfi', 'sizing', 'vs-open'))));
    expect(open(l)).toEqual(['positions-grid', 'sizing', 'pot-odds', 'rfi', 'vs-open', 'bb-defense']);
    l = { ...l, lessons: { ...l.lessons, ...passed('bb-defense') } };
    expect(isLessonOpen('vs-3bet', l)).toBe(true);
    expect(isTrackOpen(getTrack('postflop')!, l)).toBe(false);
    // Everything passed.
    l = learnerOf(parseAppData(old(passed(...COURSE.filter((id) => id !== 'pot-odds')))));
    expect(open(l)).toEqual([...COURSE]);
    expect(recommendedLesson(l)?.id).toBe('pot-odds');
  });

  it('gives a new player no head start, and survives export and import', () => {
    expect(parseAppData(old({})).openLessons).toEqual([]);
    const data = parseAppData(old(passed('positions-grid')));
    expect(parseAppData(JSON.parse(exportPayload(data)))).toEqual(data);
    expect(parseAppData({ ...data, openLessons: ['rfi', 'gone', 7] }).openLessons).toEqual(['rfi']);
  });
});
