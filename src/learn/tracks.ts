/**
 * The course: lessons grouped into tracks. Add a track (e.g. Tournaments) by adding an entry here and its
 * lessons in lessons.ts; the Learn screen, unlocking and progress follow. Scores are saved per lesson id,
 * so lessons can move between tracks without losing anything.
 */
import type { AppData } from '../state/types';
import { LESSONS, getLesson, type Lesson } from './lessons';
import { completionPercent, isCompleted, type LessonProgressMap } from './progress';

export type TrackId = 'fundamentals' | 'preflop' | 'postflop' | 'short-stacks';

export interface Track {
  id: TrackId;
  name: string;
  description: string;
  /** Tracks to finish first. Tracks with the same requirement can be done in parallel. */
  requires: TrackId[];
  lessons: string[];
}

export const TRACKS: readonly Track[] = [
  {
    id: 'fundamentals',
    name: 'Fundamentals',
    description: 'Positions, the hand grid, bet sizes and pot odds: what every decision is built on.',
    requires: [],
    lessons: ['positions-grid', 'sizing', 'pot-odds'],
  },
  {
    id: 'preflop',
    name: 'Preflop',
    description: 'Which hands to open, defend, 3-bet and fold before the flop, from every seat.',
    requires: ['fundamentals'],
    lessons: ['rfi', 'vs-open', 'bb-defense', 'vs-3bet', 'limpers', 'squeeze', '4bets', 'mistakes'],
  },
  {
    id: 'postflop',
    name: 'Postflop',
    description: 'Play the flop, turn and river: price your calls, bet the right boards, know when to stop.',
    requires: ['fundamentals'],
    lessons: ['postflop-equity', 'postflop-cbet', 'postflop-barrel'],
  },
  {
    id: 'short-stacks',
    name: 'Short stacks',
    description: 'Play 40, 25, 15 and 10 big blinds: when to raise small, when to go all-in and when to call.',
    requires: ['preflop'],
    lessons: ['effective-stacks', 'playing-25-40', 'raise-or-all-in', 'all-in-or-fold', 'calling-all-ins'],
  },
];

export const getTrack = (id: string): Track | undefined => TRACKS.find((t) => t.id === id);

/** Every lesson belongs to exactly one track (a test checks it). */
export const trackOf = (lessonId: string): Track => TRACKS.find((t) => t.lessons.includes(lessonId))!;

/** Lesson ids in course order. */
export const COURSE: readonly string[] = TRACKS.flatMap((t) => t.lessons);

/** "Preflop · Lesson 2". */
export function lessonPlace(lessonId: string): string {
  const track = trackOf(lessonId);
  return `${track.name} · Lesson ${track.lessons.indexOf(lessonId) + 1}`;
}

/** What unlocking depends on (all of it is part of the saved data). */
export interface Learner {
  lessons: LessonProgressMap;
  /** Lessons that were already open before there were tracks: they stay open. */
  openLessons: readonly string[];
  unlockAll: boolean;
}

export const learnerOf = (data: Pick<AppData, 'lessons' | 'openLessons' | 'settings'>): Learner => ({
  lessons: data.lessons,
  openLessons: data.openLessons,
  unlockAll: data.settings.unlockAllLessons,
});

export const isTrackCompleted = (track: Track, map: LessonProgressMap): boolean => track.lessons.every((id) => isCompleted(map[id]));

export function isTrackOpen(track: Track, { lessons, openLessons, unlockAll }: Learner): boolean {
  return unlockAll || track.lessons.some((id) => openLessons.includes(id)) || track.requires.every((id) => isTrackCompleted(getTrack(id)!, lessons));
}

/** Lessons open one by one within their track. A lesson you've already played never locks again. */
export function isLessonOpen(lessonId: string, learner: Learner): boolean {
  const { lessons, openLessons, unlockAll } = learner;
  if (unlockAll || lessons[lessonId] || openLessons.includes(lessonId)) return true;
  const track = trackOf(lessonId);
  if (!isTrackOpen(track, learner)) return false;
  const i = track.lessons.indexOf(lessonId);
  return i === 0 || isCompleted(lessons[track.lessons[i - 1]]);
}

/** What to do to open a locked lesson. */
export function unlockHint(lessonId: string, learner: Learner): string {
  const track = trackOf(lessonId);
  if (!isTrackOpen(track, learner)) return `Finish ${track.requires.map((id) => getTrack(id)!.name).join(' and ')} to unlock.`;
  return `Pass “${getLesson(track.lessons[track.lessons.indexOf(lessonId) - 1])!.title}” to unlock.`;
}

export interface TrackProgress {
  done: number;
  total: number;
  percent: number;
  /** The next unfinished lesson you can open; none when the track is finished or still locked. */
  next?: Lesson;
}

export function trackProgress(track: Track, learner: Learner): TrackProgress {
  const next = track.lessons.find((id) => !isCompleted(learner.lessons[id]) && isLessonOpen(id, learner));
  return {
    done: track.lessons.filter((id) => isCompleted(learner.lessons[id])).length,
    total: track.lessons.length,
    percent: completionPercent(track.lessons, learner.lessons),
    ...(next ? { next: getLesson(next) } : {}),
  };
}

/** The first unfinished lesson of the course that is open; none when everything is passed. */
export function recommendedLesson(learner: Learner): Lesson | undefined {
  const id = COURSE.find((l) => !isCompleted(learner.lessons[l]) && isLessonOpen(l, learner));
  return id === undefined ? undefined : getLesson(id);
}

/** Where to go after passing a lesson: the next unfinished one in its track, else the course's. */
export function lessonAfter(lessonId: string, learner: Learner): Lesson | undefined {
  const { lessons } = trackOf(lessonId);
  const id = lessons.slice(lessons.indexOf(lessonId) + 1).find((l) => !isCompleted(learner.lessons[l]) && isLessonOpen(l, learner));
  return id === undefined ? recommendedLesson(learner) : getLesson(id);
}

/** The single list of lessons from before there were tracks, where each lesson opened the next one. */
const BEFORE_TRACKS = ['positions-grid', 'rfi', 'sizing', 'vs-open', 'bb-defense', 'vs-3bet', 'limpers', 'squeeze', '4bets', 'mistakes', 'postflop-equity', 'postflop-cbet', 'postflop-barrel'];

/** Migration to version 6: every lesson that was open before stays open. */
export function lessonsOpenBeforeTracks(map: LessonProgressMap): string[] {
  if (Object.keys(map).length === 0) return [];
  return BEFORE_TRACKS.filter((id, i) => i === 0 || map[id] !== undefined || isCompleted(map[BEFORE_TRACKS[i - 1]]));
}

export const isLessonId = (id: unknown): id is string => typeof id === 'string' && LESSONS.some((l) => l.id === id);
