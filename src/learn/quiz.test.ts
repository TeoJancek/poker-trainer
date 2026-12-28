import { describe, expect, it } from 'vitest';
import { ALL_HANDS } from '../poker/cards';
import { isPureHand } from '../poker/dealer';
import { spotsForDrill } from '../poker/drill';
import { getFrequencies, getRange } from '../poker/ranges';
import { entryRangeSpotId, getSpot } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import { parseAppData, parseQuizRun } from '../state/persistence';
import { boardCards } from '../components/LessonContent';
import { analyze } from '../postflop/analyze';
import { isScenarioId } from '../postflop/scenario';
import { POSTFLOP_LESSON_IDS } from '../postflop/types';
import { LESSONS, getLesson, rememberLine, type Lesson } from './lessons';
import { QUIZ_LENGTH } from './progress';
import {
  advanceRun,
  answerRun,
  createQuizRun,
  finishRun,
  gradeChoice,
  gradeHand,
  isAnswered,
  isLastQuestion,
  latestUnfinished,
  questionNumber,
  runScore,
  type QuizRun,
} from './quiz';

const MIXED_LESSONS = ['positions-grid', 'sizing', 'pot-odds', 'bb-defense', 'mistakes', 'effective-stacks'];

describe('lesson quiz content', () => {
  for (const lesson of LESSONS) {
    describe(lesson.id, () => {
      it(`has an intro and exactly ${QUIZ_LENGTH} questions that test every focus point`, () => {
        expect(lesson.intro.title.length).toBeGreaterThan(0);
        expect(lesson.intro.covers.length).toBeLessThan(200);
        expect(lesson.intro.focus.length).toBeGreaterThanOrEqual(2);
        expect(lesson.intro.focus.length).toBeLessThanOrEqual(3);
        expect(lesson.questions).toHaveLength(QUIZ_LENGTH);
        for (const q of lesson.questions) {
          expect(q.point, 'point index').toBeGreaterThanOrEqual(0);
          expect(q.point, 'point index').toBeLessThan(lesson.intro.focus.length);
          expect(rememberLine(lesson, q).length).toBeGreaterThan(0);
        }
        lesson.intro.focus.forEach((_, i) => expect(lesson.questions.some((q) => q.point === i), `focus ${i} untested`).toBe(true));
      });

      it('uses mostly hand-picked questions (≤ 2 random) and the right mix of question types', () => {
        const count = (k: string) => lesson.questions.filter((q) => q.kind === k).length;
        expect(count('random')).toBeLessThanOrEqual(2);
        if (lesson.postflopPractice) {
          expect(count('choice'), 'postflop lessons mix multiple choice').toBeGreaterThanOrEqual(2);
          expect(count('postflop'), '…and postflop hands').toBeGreaterThanOrEqual(2);
          expect(count('hand') + count('random'), '…only').toBe(0);
        } else if (MIXED_LESSONS.includes(lesson.id)) {
          expect(count('choice'), 'concept lessons mix multiple choice').toBeGreaterThanOrEqual(2);
          expect(count('hand') + count('random'), '…and hands').toBeGreaterThanOrEqual(1);
        } else {
          expect(count('choice'), 'hand lessons are mostly hands').toBeLessThanOrEqual(1);
          expect(count('hand')).toBeGreaterThanOrEqual(3);
        }
      });

      it('has hand questions whose answer is the main action in rangeData.ts', () => {
        for (const q of lesson.questions) {
          if (q.kind !== 'hand') continue;
          const spot = getSpot(q.spotId);
          expect(spot, q.spotId).toBeDefined();
          expect(ALL_HANDS).toContain(q.hand);
          expect(spot!.actions.map((a) => a.kind), `${q.spotId} offers ${q.answer}`).toContain(q.answer);
          const f = getFrequencies(q.spotId, q.hand);
          const best = Math.max(...spot!.actions.map((a) => f[a.kind]));
          expect(f[q.answer], `${q.spotId} ${q.hand}: ${q.answer} is the main action`).toBe(best);
          expect(f[q.answer], `${q.spotId} ${q.hand}: clear enough to teach (≥ 60%)`).toBeGreaterThanOrEqual(60);
          expect(gradeHand(q.spotId, q.hand, q.answer)).toBe('correct');
          // vs a 3-bet / 4-bet the hand must be one you'd have opened / 3-bet
          const entry = entryRangeSpotId(spot!);
          if (entry) expect(getRange(entry)[q.hand].raise, `${q.hand} can reach ${q.spotId}`).toBeGreaterThan(0);
        }
      });

      it('has valid multiple-choice and random questions', () => {
        for (const q of lesson.questions) {
          if (q.kind === 'choice') {
            expect(q.options.length).toBeGreaterThanOrEqual(3);
            expect(new Set(q.options).size).toBe(q.options.length);
            expect(q.answer).toBeGreaterThanOrEqual(0);
            expect(q.answer).toBeLessThan(q.options.length);
            expect(q.explanation.length).toBeGreaterThan(20);
          }
          if (q.kind === 'random') expect(spotsForDrill(q.drill).length).toBeGreaterThan(0);
        }
      });
    });
  }
});

const lesson = (id: string): Lesson => getLesson(id)!;

/** Answer every question correctly (hand → the authored answer, choice → the right option). */
function playPerfect(run: QuizRun, l: Lesson): QuizRun {
  let r = run;
  l.questions.forEach((q, i) => {
    const item = r.items[i];
    const answer =
      q.kind === 'choice'
        ? { result: gradeChoice(q, q.answer), choice: q.answer }
        : q.kind === 'postflop'
          ? { result: analyze(q.scenarioId).options.find((o) => o.choice === q.answers[0])!.result, postflopChoice: q.answers[0] }
          : item.kind === 'hand'
            ? { result: gradeHand(item.spotId, item.hand, q.kind === 'hand' ? q.answer : 'fold'), action: q.kind === 'hand' ? q.answer : ('fold' as const) }
            : { result: 'mistake' as const };
    r = answerRun(r, answer);
    r = isLastQuestion(r) ? finishRun(r) : advanceRun(r);
  });
  return r;
}

describe('postflop lessons', () => {
  const lessons = LESSONS.filter((l) => l.postflopPractice);

  it('come last, one per coach lesson id, with short plain text', () => {
    expect(LESSONS.slice(-3).map((l) => l.id)).toEqual(Object.values(POSTFLOP_LESSON_IDS));
    expect(lessons).toHaveLength(3);
    for (const l of lessons) {
      expect(l.body.split(/\s+/).filter(Boolean).length, l.id).toBeLessThanOrEqual(250);
      expect(JSON.stringify(l), l.id).not.toContain('—');
      for (const v of l.visuals ?? []) {
        if (v.kind !== 'boards') continue;
        for (const b of v.boards) expect(boardCards(b), b).toHaveLength(b.length / 2);
      }
    }
  });

  for (const l of lessons) {
    it(`${l.id}: the coach grades every accepted answer Good, and the first one best`, () => {
      for (const q of l.questions) {
        if (q.kind !== 'postflop') continue;
        expect(isScenarioId(q.scenarioId), q.scenarioId).toBe(true);
        const analysis = analyze(q.scenarioId);
        for (const a of q.answers) expect(analysis.options.find((o) => o.choice === a)?.result, `${q.scenarioId} ${a}`).toBe('correct');
        expect(q.answers, q.scenarioId).toContain(analysis.best);
        // Clear enough to teach: something else is a mistake.
        expect(analysis.options.some((o) => o.result === 'mistake'), q.scenarioId).toBe(true);
      }
    });
  }
});

describe('quiz runs', () => {
  it('deals the lesson’s questions in order with fixed cards; random questions use their drill', () => {
    const l = lesson('rfi');
    const run = createQuizRun(l, seededRandom(3), 1000);
    expect(run.items).toHaveLength(5);
    expect(run.items[0]).toMatchObject({ kind: 'hand', spotId: 'RFI:UTG', hand: 'QJo' });
    const random = run.items[4];
    expect(random.kind).toBe('hand');
    if (random.kind === 'hand') {
      const spot = getSpot(random.spotId)!;
      expect(spot.type).toBe('RFI');
      expect(['HJ', 'CO', 'BTN']).toContain(spot.hero);
      expect(isPureHand(spot, random.hand)).toBe(true);
    }
    expect(createQuizRun(lesson('positions-grid')).items.slice(0, 3)).toEqual([{ kind: 'choice' }, { kind: 'choice' }, { kind: 'choice' }]);
  });

  it('answers, advances and finishes; scores mixed as ½', () => {
    const l = lesson('sizing');
    let run = createQuizRun(l, seededRandom(1));
    expect(questionNumber(run)).toBe(1);
    expect(advanceRun(run)).toBe(run); // can't skip an unanswered question
    run = answerRun(run, { result: 'correct', choice: 1 });
    expect(isAnswered(run)).toBe(true);
    expect(answerRun(run, { result: 'mistake', choice: 0 })).toBe(run); // no double answers
    run = advanceRun(run);
    expect(questionNumber(run)).toBe(2);
    run = advanceRun(answerRun(run, { result: 'mixed', choice: 0 }));
    run = advanceRun(answerRun(run, { result: 'mistake', action: 'fold' }));
    run = advanceRun(answerRun(run, { result: 'correct', choice: 1 }));
    expect(finishRun(run).finished).toBe(false); // last question not answered yet
    run = answerRun(run, { result: 'correct', action: 'raise' });
    expect(isLastQuestion(run)).toBe(true);
    expect(advanceRun(run)).toBe(run);
    run = finishRun(run);
    expect(run.finished).toBe(true);
    expect(runScore(run)).toBe(3.5);
    expect(answerRun(run, { result: 'correct' })).toBe(run);
  });

  it('scores 5/5 when every authored answer is given', () => {
    for (const l of LESSONS) {
      const run = playPerfect(createQuizRun(l, seededRandom(2)), l);
      const randoms = l.questions.filter((q) => q.kind === 'random').length;
      expect(run.finished, l.id).toBe(true);
      expect(runScore(run), l.id).toBeGreaterThanOrEqual(QUIZ_LENGTH - randoms);
    }
  });
});

describe('saving and resuming a quiz', () => {
  it('survives a JSON round trip mid-quiz: same question, same cards, same answers', () => {
    const l = lesson('vs-open');
    let run = createQuizRun(l, seededRandom(7), 5000);
    run = advanceRun(answerRun(run, { result: 'correct', action: 'fold', ratingDelta: 4.2 }));
    run = answerRun(run, { result: 'mistake', action: 'raise', ratingDelta: -9 }); // question 2 answered, feedback showing
    const restored = parseQuizRun(JSON.parse(JSON.stringify(run)));
    expect(restored).toEqual(run);
    expect(questionNumber(restored!)).toBe(2);
    expect(isAnswered(restored!)).toBe(true);
    expect(runScore(restored!)).toBe(1);
  });

  it('is saved in app data (v3) and restored on load', () => {
    const l = lesson('squeeze');
    const run = advanceRun(answerRun(createQuizRun(l, seededRandom(4), 10), { result: 'correct', action: 'raise' }), 20);
    const saved = JSON.stringify({ version: 3, history: [], settings: {}, quizzes: { squeeze: run }, trainer: {} });
    const data = parseAppData(JSON.parse(saved));
    expect(data.quizzes.squeeze).toEqual(run);
    expect(latestUnfinished(data.quizzes)?.lessonId).toBe('squeeze');
  });

  it('drops runs that no longer fit (unknown lesson, wrong length, impossible position)', () => {
    const run = createQuizRun(lesson('rfi'), seededRandom(5));
    expect(parseQuizRun({ ...run, lessonId: 'gone' })).toBeNull();
    expect(parseQuizRun({ ...run, items: run.items.slice(1) })).toBeNull();
    expect(parseQuizRun({ ...run, position: 3 })).toBeNull(); // 0 answers but on question 4
    expect(parseQuizRun({ ...run, finished: true })).toBeNull();
    expect(parseQuizRun({ ...run, items: [{ kind: 'choice' }, ...run.items.slice(1)] })).toBeNull(); // kind changed
    expect(parseQuizRun({ ...run, items: [{ ...run.items[0], hand: 'XYz' }, ...run.items.slice(1)] })).toBeNull();
  });

  it('picks the most recently played unfinished run to resume', () => {
    const a = { ...createQuizRun(lesson('rfi')), updatedAt: 1 };
    const b = { ...createQuizRun(lesson('sizing')), updatedAt: 5 };
    const c = { ...createQuizRun(lesson('squeeze')), updatedAt: 9, finished: true };
    expect(latestUnfinished({ rfi: a, sizing: b, squeeze: c })?.lessonId).toBe('sizing');
    expect(latestUnfinished({})).toBeUndefined();
  });
});
