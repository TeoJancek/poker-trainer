/**
 * DEV ONLY: fills the store with a realistic simulated player (6 weeks of training, two checkups,
 * a daily streak, a review deck) so every screen can be checked with data. In the dev server run
 * `__seed()` in the console (or `__seed('empty')` to clear). Never bundled in production.
 */
import { evaluateBadges } from '../coach/badges';
import { createCheckupRun } from '../coach/checkup';
import { addDays, toLocalDate } from '../coach/dates';
import { handGroup } from '../coach/handGroups';
import { analyzeLeaks } from '../coach/leaks';
import { addMistake, emptyDeck } from '../coach/review';
import type { CheckupRun, DailyState, LeakReport } from '../coach/types';
import type { RandomFn } from '../poker/cards';
import { closeness, deal } from '../poker/dealer';
import { grade } from '../poker/grading';
import type { HistoryRecord } from '../poker/history';
import { getFrequencies } from '../poker/ranges';
import { difficultyFor, ratingDelta, START_RATING } from '../poker/rating';
import { SPOTS, type ActionKind, type Spot } from '../poker/spots';
import { seededRandom } from '../poker/testUtils';
import { defaultData } from '../state/persistence';
import { getAppData, replaceAll } from '../state/store';
import type { AppData } from '../state/types';

const DAY = 86_400_000;

/** A player who over-folds suited kings/queens in the BB and flats too much instead of 3-betting. */
function play(spot: Spot, hand: string, skill: number, random: RandomFn): ActionKind {
  const freqs = getFrequencies(spot.id, hand);
  const main = [...spot.actions].sort((a, b) => freqs[b.kind] - freqs[a.kind])[0].kind;
  const group = handGroup(hand);
  if (spot.type === 'bbDefense' && (group === 'suitedKingQueen' || group === 'suitedConnector') && main !== 'fold' && random() < 0.8 * (1 - skill)) return 'fold';
  if (spot.type === 'vsOpen' && main === 'raise' && random() < 0.8 * (1 - skill)) return 'call';
  if (spot.type === 'vs3bet' && main === 'call' && random() < 0.6 * (1 - skill)) return 'fold';
  if (random() < 0.12) {
    const others = spot.actions.filter((a) => a.kind !== main);
    return others[Math.floor(random() * others.length)].kind;
  }
  return main;
}

export function seedData(now = Date.now()): AppData {
  const random = seededRandom(11);
  const data = defaultData();
  const history: HistoryRecord[] = [];
  let rating = START_RATING;
  let id = 0;
  const answer = (spot: Spot, hand: string, ts: number, skill: number, extra: Partial<HistoryRecord> = {}) => {
    const action = play(spot, hand, skill, random);
    const result = grade(spot, getFrequencies(spot.id, hand), action);
    const delta = ratingDelta(rating, difficultyFor(closeness(spot, hand)), result);
    rating = Math.round((rating + delta) * 10) / 10;
    const rec: HistoryRecord = { id: `seed-${id++}`, ts, spotId: spot.id, spotType: spot.type, stack: spot.stack, hero: spot.hero, villain: spot.villain, hand, action, result, ratingDelta: delta, ...extra };
    history.push(rec);
    return rec;
  };
  const core = SPOTS.filter((s) => ['RFI', 'vsOpen', 'bbDefense', 'vs3bet'].includes(s.type));
  const reports: LeakReport[] = [];
  const runCheckup = (ts: number, skill: number) => {
    let run: CheckupRun = createCheckupRun('full', 'core', random, ts, `seed-checkup-${ts}`);
    run.items.forEach((item, i) => {
      const spot = SPOTS.find((s) => s.id === item.spotId)!;
      const rec = answer(spot, item.hand, ts + i * 20_000, skill, { source: 'checkup', checkupId: run.id });
      run = { ...run, answers: [...run.answers, { action: rec.action, result: rec.result, ratingDelta: rec.ratingDelta, ts: rec.ts }] };
    });
    reports.push(analyzeLeaks({ run, history, now: ts + run.items.length * 20_000, previous: reports.slice(-1) }));
  };
  const days: DailyState['days'] = {};
  for (let d = 42; d >= 1; d--) {
    if (random() < 0.25 && d > 9) continue; // some rest days, but the last 9 days are a streak
    const start = now - d * DAY + 18 * 3_600_000;
    const skill = Math.min(0.9, (42 - d) / 42);
    const n = 15 + Math.floor(random() * 40);
    for (let i = 0; i < n; i++) {
      const dl = deal(core, 'close', random);
      answer(dl.spot, dl.hand, start + i * 25_000, skill);
    }
    if (d <= 9 || random() < 0.5) {
      const score = 6 + Math.floor(random() * 9) / 2;
      days[toLocalDate(start)] = { score, total: 10, completedAt: start + 3_000_000, summary: `${score}/10 — BB Defense improving` };
    }
    if (d === 30) runCheckup(start + 4_000_000, 0.1);
    if (d === 6) runCheckup(start + 4_000_000, 0);
  }
  let review = emptyDeck();
  const today = toLocalDate(now);
  for (const r of history.slice(-400)) if (r.result === 'mistake') review = addMistake(review, r.spotId, r.hand, addDays(today, -1 - Math.floor(random() * 3)), r.ts);
  const seeded: AppData = { ...data, history, rating, reports, review, daily: { days }, lessons: { 'positions-grid': { bestScore: 5, attempts: 1, lastPlayed: now - 40 * DAY }, rfi: { bestScore: 4, attempts: 2, lastPlayed: now - 39 * DAY } } };
  seeded.badges = evaluateBadges({ totalHands: history.length, reports, lessons: seeded.lessons, dailyDays: days, today }, {}, now);
  return seeded;
}

export function installDevSeed(): void {
  (window as unknown as Record<string, unknown>).__seed = (mode?: 'empty') => {
    replaceAll(mode === 'empty' ? { ...defaultData(), settings: getAppData().settings } : seedData());
    return 'seeded';
  };
}
