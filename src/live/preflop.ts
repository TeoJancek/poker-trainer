/**
 * The coach before the flop. In this order:
 *  - Somebody is all-in, or calling is for the whole stack: equity against the likely hands and the price.
 *  - Nobody has raised and stacks are at most 15bb: all-in or fold, from the push/fold tables, which know every stack size.
 *    In a Sit & Go the 15bb and 10bb charts come first where they fit.
 *  - The charts of the drills, by position; in a Sit & Go those of the depth nearest to the effective stack. Only an exact
 *    match (full table, about the same stacks, normal sizes) counts as training.
 *  - What no chart covers (short stacks facing a raise, huge raises, limping and getting raised): rough prices.
 */
import type { TableView } from '../bots/types';
import type { GameAction } from '../engine/types';
import type { LiveGrade } from '../play/types';
import { ALL_HANDS, type HandClass } from '../poker/cards';
import { grade, type Result } from '../poker/grading';
import { isInPositionPostflop } from '../poker/positions';
import { getFrequencies, rangeWidth } from '../poker/ranges';
import { DEFAULT_DEPTH } from '../poker/sizes';
import { entryRangeSpotId, type ActionKind, type Spot } from '../poker/spots';
import { seedFrom, seededRng } from '../postflop/random';
import type { RangeArrays } from '../postflop/strength';
import { ALLIN_ORDER, CLASS_SIZE, PLAY_ORDER, classIndex, classOf } from './hands';
import { chartDepth, chartFor, chartPositions, preflopLine, startStacks, type ChartMatch, type PreflopSpot } from './preflopLine';
import { gradeOptions, priceOf, prizeMargin, prizeNote, tell, type PricedOption } from './priced';
import { MAX_TABLE_BB, PUSH_FOLD_BB, shoveLimits } from './pushFold';
import { readTable } from './ranges';
import { dealOut, priceBet, shareOf, type Answer } from './sample';
import { actionText, allInTo, an, atMost, bbText, costOf, from, money, pct, sized, where } from './text';

const SAMPLES = 8000;
/** The 10bb charts still fit a little below 10bb. Shorter stacks have tables of their own (pushFold.ts). */
const CHART_MIN_BB = 8;
/** Below this many big blinds a raise is answered with all-in, fold or a careful call, not with the 100bb charts. */
const RESHOVE_BB = 25;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const isRaise = (a: GameAction): a is GameAction & { to: number } => a.type === 'bet' || a.type === 'raise';

export function gradePreflop(view: TableView, action: GameAction): LiveGrade {
  const hand = ALL_HANDS[classOf(...view.hole)];
  const spot = preflopLine(view).now!;
  const last = spot.raises[spot.raises.length - 1];
  const { call } = view.legal;
  if (call && (last?.allIn || call.allIn)) return gradeForStack(view, spot, hand, action);
  const depth = chartDepth(view, spot);
  const firstIn = !last && !spot.limpers.length && spot.position !== 'BB';
  // Heads-up the small blind acts last after the flop, which the 15bb chart doesn't know. All-in or fold is the same for both.
  const short = firstIn && (depth === 10 ? spot.effective >= CHART_MIN_BB : depth === 15 && !spot.headsUp);
  if (short) return gradeChart(view, spot, chartFor(spot, chartPositions(view), depth)!, hand, action);
  if (!last && spot.effective <= PUSH_FOLD_BB) return spot.position === 'BB' ? gradePriced(view, spot, hand, action) : gradePushFold(view, spot, hand, action);

  if (!last && spot.headsUp && !spot.limpers.length) return gradeHeadsUpOpen(view, spot, hand, action);

  const match = chartFor(spot, chartPositions(view), depth);
  if (!match) return gradePriced(view, spot, hand, action);
  if (last) {
    const size = spot.price / view.bigBlind / match.spot.line[match.spot.line.length - 1].to;
    const shallow = match.spot.stack === DEFAULT_DEPTH && (spot.effective <= RESHOVE_BB || (spot.raises.length > 1 && spot.effective < 50));
    if (shallow || size > 1.6 || size < 0.75) return gradePriced(view, spot, hand, action);
  }
  return gradeChart(view, spot, match, hand, action);
}

// ───────────── Charts ─────────────

/** Where a wrong decision falls between "tiny" and "huge", in big blinds. Rough: it only orders the mistakes. */
function chartCost(result: Result, spot: PreflopSpot, bigBlind: number, hand: HandClass, kind: ActionKind | 'limp', added: number): number {
  const rank = PLAY_ORDER.indexOf(classIndex(hand));
  const strength = Math.exp(-rank / 9);
  const pot = spot.pot / bigBlind;
  const bb = added / bigBlind;
  // Giving up a good hand, playing it too slowly, or putting chips in with a weak one.
  const worth = strength * (Math.min(pot, 4) + 0.4 * Math.max(0, pot - 4));
  const full = kind === 'fold' ? 0.25 + 1.3 * worth : kind === 'check' || kind === 'limp' || (kind === 'call' && strength > 0.3) ? 0.3 + 0.6 * worth : Math.min(bb, 12) * 0.25 + Math.max(0, bb - 12) * 0.12;
  return costOf(result, result === 'mixed' ? full * 0.3 : full);
}

/** "against a raise from the cutoff" */
function versus(view: TableView, spot: PreflopSpot): string {
  const { raises, limpers, callers } = spot;
  const last = raises[raises.length - 1];
  if (!last) return limpers.length ? ` after ${limpers.length === 1 ? 'a limp' : `${limpers.length} limps`}` : '';
  const name = ['a raise', 'a 3-bet', 'a 4-bet'][raises.length - 1] ?? 'another raise';
  return ` against ${name} from ${from(view, last.seat)}${callers.length ? ` and ${callers.length === 1 ? 'a call' : `${callers.length} calls`}` : ''}`;
}

const RAISE_WORD: Record<Spot['type'], string> = { RFI: 'raise', vsOpen: '3-bet', bbDefense: '3-bet', vs3bet: '4-bet', vsLimp: 'raise', bbVsLimp: 'raise', squeeze: '3-bet', vs4bet: 'all-in', cold4bet: '4-bet', vsAllin: 'all-in' };

/** The size the chart would use against the raise that was really made, as a street total in chips. */
function chartSize(view: TableView, spot: PreflopSpot, chart: Spot): number {
  const size = chart.actions.find((a) => a.kind === 'raise')?.sizeBb ?? spot.effective;
  if (!spot.raises.length) return (chart.type === 'RFI' ? size : size + spot.limpers.length - chart.others.length) * view.bigBlind;
  const usual = chart.line[chart.line.length - 1].to;
  return (size * spot.price) / usual + (spot.callers.length - (chart.type === 'squeeze' ? chart.others.length - 1 : 0)) * spot.price;
}

function gradeChart(view: TableView, spot: PreflopSpot, match: ChartMatch, hand: HandClass, action: GameAction): LiveGrade {
  const chart = match.spot;
  const freqs = getFrequencies(chart.id, hand);
  const offered = (kind: ActionKind) => chart.actions.some((a) => a.kind === kind);
  const stack = spot.effective * view.bigBlind;
  // Charts for 15bb know a small raise and an all-in. Most of the stack counts as all-in.
  const jams = isRaise(action) && action.to >= Math.min(allInTo(view), 0.6 * stack);
  const raiseKind: ActionKind = offered('raise') && !(jams && offered('allin')) ? 'raise' : 'allin';
  const raiseTo = raiseKind === 'allin' && chart.type === 'RFI' ? stack : chartSize(view, spot, chart);
  // With a big part of the stack going in anyway, the raise is all-in.
  const canJam = raiseKind === 'allin' || raiseTo >= 0.33 * stack;
  const good = sized(view, raiseKind === 'allin' ? Infinity : raiseTo);

  const kind: ActionKind = isRaise(action) ? raiseKind : action.type === 'fold' || action.type === 'check' ? action.type : 'call';
  const limp = kind === 'call' && chart.type === 'RFI';
  let result: Result;
  if (offered(kind)) result = grade(chart, freqs, kind);
  // Calling where the chart only raises or folds: fine now and then with a hand that is good enough to raise.
  else result = freqs.raise + freqs.allin > 0 ? 'mixed' : 'mistake';
  // The right idea in the wrong size.
  if (result === 'mistake' && kind === raiseKind && freqs.raise + freqs.allin >= 50) result = 'mixed';
  // Near a chart, not on it: a free check can't be a blunder.
  if (kind === 'check' && !match.exact && result === 'mistake' && PLAY_ORDER.indexOf(classIndex(hand)) > 5) result = 'mixed';

  let size = '';
  if (result !== 'mistake' && isRaise(action) && good && isRaise(good)) {
    const jam = action.to >= Math.min(allInTo(view), stack);
    const ratio = action.to / raiseTo;
    if (jam ? !canJam : ratio > 1.6 && !(canJam && action.to >= 0.6 * stack)) {
      size = `${jam ? 'All-in is' : `${money(view, action.to)} is`} far bigger than needed: worse hands fold and better ones don't. ${actionText(view, good)} is enough${freqs[raiseKind] > 50 ? '' : ' when you do play it'}.`;
    } else if (!jam && ratio < 0.67) size = `${money(view, action.to)} is small: it gives the others a good price to call. ${actionText(view, good)} is better.`;
    // Risking a deep stack to win a few big blinds is a mistake; only the very best hands get away with it.
    if (size) result = atMost(result, jam && stack - raiseTo > RESHOVE_BB * view.bigBlind && !isTop(hand) ? 'mistake' : 'mixed');
  }

  const main = chart.actions.map((a) => a.kind).reduce((a, b) => (freqs[b] > freqs[a] ? b : a));
  const bestKind = result === 'correct' ? (freqs[kind] >= freqs[main] ? kind : main) : main;
  const bestRaise = bestKind === raiseKind ? good : sized(view, bestKind === 'allin' ? Infinity : chartSize(view, spot, chart));
  const bestAction: GameAction = bestKind === 'raise' || bestKind === 'allin' ? (bestRaise ?? (view.legal.call ? { type: 'call' } : { type: 'check' })) : { type: bestKind };
  const best = result === 'correct' && bestKind === kind ? action : bestAction;

  const word = (k: ActionKind) => (k === 'allin' ? 'all-in' : k === 'raise' ? RAISE_WORD[chart.type] : k);
  const others = chart.actions.map((a) => a.kind).filter((k) => k !== main && freqs[k] > 0);
  const verdict = `${hand} is ${freqs[main] >= 95 ? `a clear ${word(main)}` : freqs[main] >= 50 ? `mostly ${an(word(main))}` : `a mix of ${word(main)} and ${others.map(word).join(' and ')}`} ${where(view)}${versus(view, spot)}`;
  const sometimes = freqs[main] < 95 && freqs[main] >= 50 && others.length ? `, sometimes ${an(word(others.sort((a, b) => freqs[b] - freqs[a])[0]))}` : '';
  const explanation = `${verdict}${sometimes}. ${size || chartReason(view, spot, chart, kind, limp, result, main, freqs[kind])}`.trim();

  const alike = view.players.length === 6 && (chart.stack === DEFAULT_DEPTH ? spot.effective >= 60 : Math.abs(spot.effective / chart.stack - 1) <= 0.2);
  const training = match.exact && alike && offered(kind) && !size && normalPrice(view, spot, chart) ? { training: { kind: 'preflop' as const, spotId: chart.id, hand, action: kind } } : {};
  const added = isRaise(action) ? action.to - spot.own : kind === 'call' ? view.legal.call!.amount : 0;
  return { result, basis: 'chart', best: actionText(view, best), explanation, cost: chartCost(result, spot, view.bigBlind, hand, limp ? 'limp' : kind, added), hand, ...training };
}

/** The ten best hands to be all-in with before the flop. */
const isTop = (hand: HandClass) => ALLIN_ORDER.indexOf(classIndex(hand)) < 10;

/** The raise we face is about the size the drill shows. */
function normalPrice(view: TableView, spot: PreflopSpot, chart: Spot): boolean {
  if (!spot.raises.length) return true;
  const ratio = spot.price / view.bigBlind / chart.line[chart.line.length - 1].to;
  return ratio >= 0.75 && ratio <= 1.4;
}

/** How much of the range that raised earlier plays on. */
function rangeSharePlayed(spotId: string, entryId: string): number {
  let entered = 0;
  let stayed = 0;
  ALL_HANDS.forEach((hand, i) => {
    const weight = CLASS_SIZE[i] * getFrequencies(entryId, hand).raise;
    entered += weight;
    stayed += weight * (1 - getFrequencies(spotId, hand).fold / 100);
  });
  return stayed / entered;
}

function chartReason(view: TableView, spot: PreflopSpot, chart: Spot, kind: ActionKind, limp: boolean, result: Result, main: ActionKind, freq: number): string {
  if (limp) return result === 'mixed' ? 'If you play a hand first in, raise it: just calling the blind can’t win the pot right away.' : 'Just calling the blind with a weak hand loses chips in the long run.';
  if (kind === 'allin' && main === 'raise') return 'All-in makes the hands you beat fold. A small raise keeps them in.';
  if (kind === 'raise' && main === 'allin') return 'A small raise leaves you a hard choice when somebody goes all-in. Put it all in yourself.';
  if (result === 'mixed') return kind === 'check' ? 'A free flop is OK, but a raise makes the limpers pay.' : freq > 0 ? `The chart does take this option, but only about ${Math.round(freq)}% of the time.` : 'Calling is OK now and then with a hand this good.';
  if (result === 'correct') {
    if (chart.type === 'RFI') return `${chart.stack === DEFAULT_DEPTH ? 'The' : `With about ${chart.stack}bb the`} coach ${chart.stack === 10 ? 'goes all-in with' : chart.stack === 15 ? 'raises or goes all-in with' : 'opens'} about ${pct(rangeWidth(chart.id) / 100)} of hands here.`;
    if (chart.type === 'bbVsLimp') return kind === 'check' ? 'You see the flop for free.' : 'It makes the weaker hands pay to see a flop.';
    const entry = entryRangeSpotId(chart);
    if (entry) return `Of the hands that raised before, the coach plays on with about ${pct(rangeSharePlayed(chart.id, entry))}.`;
    return `The coach plays about ${pct(rangeWidth(chart.id) / 100)} of hands in this spot and folds the rest.`;
  }
  switch (kind) {
    case 'fold':
      return 'Folding gives up a hand that makes money here.';
    case 'check':
      return 'Checking lets weaker hands see a free flop.';
    case 'call':
      if (main === 'fold') return 'Calling loses chips in the long run: too often you have the weaker hand after the flop.';
      return 'Just calling wins less: a raise gets more chips in while you are ahead, and it can take the pot right away.';
    default:
      if (main === 'fold') return chart.type === 'RFI' ? `With ${spot.behind} ${spot.behind === 1 ? 'player' : 'players'} still to act it runs into better hands too often.` : 'A raise mostly gets action from better hands.';
      return main === 'check' ? 'Take the free flop: a raise mostly gets action from better hands.' : `A raise makes the hands you beat fold and gets action from better ones. ${view.legal.call ? 'Call instead.' : ''}`;
  }
}

// ───────────── First to act with two players left ─────────────

/** Shares of all hands: raise these, the next ones are close, the rest is folded. Common advice for deep heads-up play. */
const HEADS_UP_OPEN = { raise: 0.74, close: 0.88 };

/** The share of all hands that play better than this one. */
function shareBetter(hand: HandClass): number {
  const index = classIndex(hand);
  let better = 0;
  for (const i of PLAY_ORDER) {
    if (i === index) break;
    better += CLASS_SIZE[i] / 1326;
  }
  return better;
}

function gradeHeadsUpOpen(view: TableView, spot: PreflopSpot, hand: HandClass, action: GameAction): LiveGrade {
  const better = shareBetter(hand);
  const plays = better < HEADS_UP_OPEN.raise;
  const close = !plays && better < HEADS_UP_OPEN.close;
  const good = sized(view, 2.5 * view.bigBlind);
  const wins = `There is only one opponent and you have position after the flop, so the coach raises about ${pct(HEADS_UP_OPEN.raise)} of hands.`;
  let result: Result;
  let explanation: string;
  if (isRaise(action)) {
    const big = action.to > 4 * view.bigBlind;
    result = atMost(plays ? 'correct' : close ? 'mixed' : 'mistake', !big ? 'correct' : action.to > RESHOVE_BB * view.bigBlind && !isTop(hand) ? 'mistake' : 'mixed');
    if (!plays && !close) explanation = `${hand} is too weak to raise, even against one opponent. ${wins}`;
    else if (big && good) explanation = `${hand} ${plays ? 'is a raise' : 'is close'} heads-up, but ${action.to >= allInTo(view) ? 'all-in' : money(view, action.to)} is far bigger than needed. ${plays ? `${actionText(view, good)} is enough.` : 'Folding is simpler.'}`;
    else explanation = `${hand} is ${plays ? 'a raise' : 'close between raising and folding'} on the button heads-up. ${wins}`;
  } else if (action.type === 'fold') {
    result = plays ? (better < HEADS_UP_OPEN.raise - 0.1 ? 'mistake' : 'mixed') : 'correct';
    explanation = plays ? `${hand} is good enough to raise on the button heads-up. ${wins}` : `${hand} is ${close ? 'close, and folding is fine' : 'one of the few hands to fold'} heads-up. ${wins}`;
  } else {
    result = 'mixed';
    explanation = plays ? `Calling is OK heads-up, but a raise with ${hand} can win the blinds right away. ${wins}` : `${hand} is ${close ? 'close' : 'weak'}: calling half a blind is cheap, but folding is simpler.`;
  }
  const best: GameAction = result === 'correct' ? action : plays && good ? good : { type: 'fold' };
  return { result, basis: 'chart', best: actionText(view, best), explanation, cost: chartCost(result, spot, view.bigBlind, hand, action.type === 'call' ? 'limp' : isRaise(action) ? 'raise' : 'fold', isRaise(action) ? action.to - spot.own : 0), hand };
}

// ───────────── First in with a short stack ─────────────

function gradePushFold(view: TableView, spot: PreflopSpot, hand: HandClass, action: GameAction): LiveGrade {
  const others = view.players.filter((p) => !p.folded && p.seat !== view.seat);
  const limits = shoveLimits(others.length);
  const limit = limits[classIndex(hand)];
  const stack = Math.max(1, spot.effective);
  const good = limit >= stack;
  const reach = Math.min(allInTo(view), stack * view.bigBlind);
  const shoves = isRaise(action) && action.to >= reach;
  const nearly = isRaise(action) && !shoves && action.to >= 0.6 * reach;
  const premium = isTop(hand);

  let result: Result;
  if (shoves || nearly) result = good ? 'correct' : limit >= 0.8 * stack ? 'mixed' : 'mistake';
  else if (action.type === 'fold') result = !good ? 'correct' : limit <= 1.2 * stack && limit < MAX_TABLE_BB ? 'mixed' : 'mistake';
  // Raising small or limping, when all-in or fold is simpler and better.
  else if (isRaise(action)) result = good && (stack >= 10 || premium) ? 'mixed' : 'mistake';
  else result = good || (spot.position === 'SB' && limit >= 0.5 * stack) ? 'mixed' : 'mistake';
  if (nearly) result = atMost(result, 'mixed');

  const best: GameAction = good ? { type: 'raise', to: allInTo(view) } : { type: 'fold' };
  const share = limits.reduce((sum, l, i) => sum + (l >= stack ? CLASS_SIZE[i] : 0), 0) / 1326;
  const mine = (view.players[view.seat].stack + view.players[view.seat].totalBet) / view.bigBlind;
  const start = `With ${bbText(stack)}${mine > stack + 0.05 ? ' at stake' : ''} ${where(view)}${versus(view, spot)}, ${hand}`;
  const upTo = limit >= MAX_TABLE_BB ? 'with any short stack' : `up to about ${bbText(limit)}`;
  const range = `At this stack you go all-in with about ${pct(share)} of hands.`;
  const left = `${others.length} ${others.length === 1 ? 'player' : 'players'} still in`;
  let explanation: string;
  if (shoves) {
    if (good) explanation = `${start} is ${limit >= 1.4 * stack || limit >= MAX_TABLE_BB ? 'a clear' : 'a good'} all-in: it makes money ${upTo}. ${range}`;
    else explanation = `${start} is ${result === 'mixed' ? 'just too weak' : 'too weak'} for an all-in: with ${left}, better hands call too often. ${range}`;
  } else if (action.type === 'fold') {
    if (!good) explanation = `${start} is a fold${limit > 1 ? `: it can go all-in only ${upTo}` : ''}. ${range}`;
    else explanation = `${start} ${result === 'mixed' ? 'is a close all-in' : 'should go all-in'}: it makes money ${upTo}. ${range}`;
  } else {
    const did = nearly ? 'Putting in most of your stack' : isRaise(action) ? 'A small raise' : 'Just calling the blind';
    if (!good) explanation = `${start} is too weak for an all-in. ${did} ${result === 'mixed' ? 'is OK now and then, but folding is simpler' : 'doesn’t fix that. Fold instead'}.`;
    else explanation = `${start} plays best as an all-in: it makes money ${upTo}. ${did} ${nearly ? 'commits you anyway, so put it all in' : `${result === 'mixed' ? 'is OK now and then, but' : 'is a mistake with so few chips:'} ${isRaise(action) ? 'you face a hard choice when somebody goes all-in' : 'the others see a cheap flop instead of folding'}`}.`;
  }

  // The price of a mistake: the all-in against the calling ranges, compared with folding.
  let cost = 0;
  if (result !== 'correct') {
    const ev = shoveValue(view, spot, reach);
    const gap = shoves || nearly ? -ev : action.type === 'fold' ? ev : Math.max(0.3 * view.bigBlind, 0.5 * ev);
    cost = costOf(result, gap / view.bigBlind);
  }
  return { result, basis: 'pushfold', best: actionText(view, best), explanation, cost, hand };
}

/** What going all-in wins on average, in chips compared with folding. */
function shoveValue(view: TableView, spot: PreflopSpot, to: number): number {
  const random = seededRng(seedFrom(`${view.hole.join()}:${to}`));
  const { opponents, ranges } = field(view, (seat) => seat !== view.seat);
  const deals = dealOut(view.hole, [], ranges, 4000, random);
  return priceBet(deals, answers(view, opponents, ranges, to, spot.pot), spot.pot, 1, random).ev;
}

// ───────────── Prices ─────────────

function field(view: TableView, plays: (seat: number) => boolean): { opponents: number[]; ranges: RangeArrays[] } {
  const all = readTable(view).ranges;
  const opponents = view.players.filter((p) => p.seat !== view.seat && !p.folded && plays(p.seat)).map((p) => p.seat);
  return { opponents, ranges: opponents.map((seat) => all[seat]!) };
}

/** Who is in for the price already: the raiser, callers and everyone all-in. Without any, the blinds. */
function committed(view: TableView, spot: PreflopSpot) {
  const last = spot.raises[spot.raises.length - 1];
  const raisedIn = (seat: number) => seat === last?.seat || (last ? spot.callers : spot.limpers).includes(seat) || view.players[seat].allIn;
  const found = field(view, raisedIn);
  return found.opponents.length ? found : field(view, () => true);
}

const STICKY = { nit: 0.75, tag: 1, lag: 1.1, station: 1.4 };

/** How each opponent answers a raise to `to`. */
function answers(view: TableView, opponents: number[], ranges: RangeArrays[], to: number, pot: number): Answer[] {
  const start = startStacks(view);
  const own = view.players[view.seat].streetBet;
  return opponents.map((seat, k) => {
    const range = ranges[k];
    const matched = Math.min(to, start[seat]);
    const price = Math.max(0, matched - view.players[seat].streetBet);
    const risk = Math.max(0, matched - own);
    if (price === 0) return { continues: new Float64Array(range.n).fill(1), price, risk };
    const odds = price / (pot + risk + price);
    // With a short stack the raiser has too much in the pot to fold often.
    const share = clamp(((matched >= start[seat] && start[seat] <= RESHOVE_BB * view.bigBlind ? 1.45 : 1.25) - 1.9 * odds) * STICKY[view.styles[seat] ?? 'tag'], 0.05, 0.95);
    return { continues: topOf(range, share), price, risk };
  });
}

/** 1 for the strongest `share` of a range before the flop, 0 for the rest. */
function topOf(range: RangeArrays, share: number): Float64Array {
  const perClass = new Float64Array(ALL_HANDS.length);
  let total = 0;
  for (let i = 0; i < range.n; i++) {
    perClass[classOf(range.a[i], range.b[i])] += range.weight[i];
    total += range.weight[i];
  }
  const chance = new Float64Array(ALL_HANDS.length);
  let left = total * share;
  for (const c of ALLIN_ORDER) {
    if (left <= 0) break;
    if (!perClass[c]) continue;
    chance[c] = Math.min(1, left / perClass[c]);
    left -= perClass[c];
  }
  return Float64Array.from({ length: range.n }, (_, i) => chance[classOf(range.a[i], range.b[i])]);
}

const seedOf = (view: TableView) => seedFrom(`${view.hole.join()}:${view.board.join()}:${view.events.length}:${view.pot}`);
const isPremium = (hand: HandClass) => hand === 'AA' || hand === 'KK';

/** Calling (or raising over) an all-in: only the price and the equity count. */
function gradeForStack(view: TableView, spot: PreflopSpot, hand: HandClass, action: GameAction): LiveGrade {
  const { ranges } = committed(view, spot);
  const { call, pot, need } = priceOf(view);
  const equity = shareOf(dealOut(view.hole, [], ranges, SAMPLES, seededRng(seedOf(view))));
  // Prizes make lost chips worth more. And whoever is still to act can wake up with a hand.
  const prizes = prizeMargin(view);
  const margin = prizes + Math.min(0.03, 0.01 * spot.behind);
  const ev = (equity - margin) * (pot + call) - call;
  const options: PricedOption[] = [
    { move: 'fold', ev: 0, text: 'Fold', ...(isPremium(hand) ? { limit: 'mistake' as const } : {}) },
    { move: 'call', ev, text: 'Call' },
  ];
  const raises = isRaise(action);
  // Raising over an all-in shuts out the players behind; it needs the same hands as a call, and good ones.
  if (raises) options.push({ move: 'raise', ev: ev - 0.02 * pot, text: actionText(view, action), folds: 0, called: equity });
  const taken = options.find((o) => o.move === (raises ? 'raise' : action.type === 'call' ? 'call' : 'fold'))!;
  const { best, result } = gradeOptions(options, taken, pot + call);
  const note = prizeNote(view, prizes, equity, need);
  const story = { taken: raises ? { ...taken, move: 'call' as const } : taken, best, result, equity, need, open: false, note };
  const explanation = tell(story) + (raises && best.move !== 'fold' ? ' Raising keeps the players behind you out.' : '');
  return {
    result,
    basis: spot.effective <= PUSH_FOLD_BB ? 'pushfold' : 'equity',
    best: raises && result === 'correct' ? taken.text : best.text,
    explanation,
    // Folding aces or kings is never right, but by these numbers it can be cheap.
    cost: costOf(result, (best.ev - taken.ev) / view.bigBlind),
    hand,
    equity,
    potOdds: need,
  };
}

/** Raised pots without a chart: fold, call and one raise size, priced against the likely hands. */
function gradePriced(view: TableView, spot: PreflopSpot, hand: HandClass, action: GameAction): LiveGrade {
  const { bigBlind } = view;
  const random = seededRng(seedOf(view));
  const { opponents, ranges } = committed(view, spot);
  const deals = dealOut(view.hole, [], ranges, SAMPLES, random);
  const equity = shareOf(deals);
  const { call, pot, need } = priceOf(view);
  const positions = chartPositions(view);
  const inPosition = opponents.every((seat) => isInPositionPostflop(spot.position, positions[seat]));
  const stack = spot.effective * bigBlind;
  const behind = Math.max(0, stack - spot.price);
  // The less there is left to bet, the more of the equity counts.
  const base = (inPosition ? 0.95 : 0.84) + (hand.length === 2 || hand[2] === 's' ? 0.03 : 0);
  // Weak hands get least of it: they seldom hit well enough to stay in.
  const rank = shareBetter(hand);
  const playable = base - (inPosition ? 0.15 : 0.26) * clamp((rank - 0.2) / 0.7, 0, 1);
  const real = 1 - (1 - playable) * clamp(behind / (1.5 * (pot + call)), 0, 1);
  // Folding one of the worst hands is never a big mistake, however good the price looks.
  const junk = rank > 0.6;

  const options: PricedOption[] = [];
  if (view.legal.canFold) options.push({ move: 'fold', ev: 0, text: 'Fold', ...(isPremium(hand) ? { limit: 'mistake' as const } : junk ? { floor: 'mixed' as const } : {}) });
  else options.push({ move: 'check', ev: equity * real * pot, text: 'Check', ...(isTop(hand) ? {} : { floor: 'mixed' as const }) });
  if (view.legal.call) {
    const ev = equity * real * (pot + call) - call;
    // A call that makes money is never a mistake, even when raising is better.
    options.push({ move: 'call', ev, text: 'Call', ...(ev > 0.02 * pot ? { floor: 'mixed' as const } : {}) });
  }
  const usual = spot.price * (spot.raises.length > 1 ? 2.3 : spot.raises.length ? (inPosition ? 3 : 3.7) : 4) + spot.callers.length * spot.price;
  const good = sized(view, usual >= 0.4 * stack ? Infinity : usual);
  const raiseOption = (raise: GameAction): PricedOption => {
    const to = Math.min(isRaise(raise) ? raise.to : 0, stack);
    const allIn = to >= 0.9 * stack;
    const priced = priceBet(deals, answers(view, opponents, ranges, to, pot), pot, allIn ? 1 : base, random);
    // Bluffing with nothing to fall back on is no plan, and with chips behind a raise should be ahead when called.
    const limit: Result | undefined = priced.equityWhenCalled < (allIn ? 0.34 : 0.3) ? 'mistake' : !allIn && priced.equityWhenCalled < 0.5 ? 'mixed' : undefined;
    return { move: 'raise', ev: priced.ev, text: actionText(view, raise), folds: priced.folds, called: priced.equityWhenCalled, ...(limit ? { limit } : {}) };
  };
  let taken: PricedOption | undefined;
  if (good) options.push(raiseOption(good));
  if (isRaise(action)) {
    const usualTo = good && isRaise(good) ? good.to : action.to;
    if (Math.abs(action.to - usualTo) <= 0.35 * usualTo) taken = options.find((o) => o.move === 'raise');
    if (!taken) {
      taken = raiseOption(action);
      // Far from a normal size: at most OK.
      if (!taken.limit) taken.limit = 'mixed';
      options.push(taken);
    }
  } else taken = options.find((o) => o.move === action.type);
  const { best, result } = gradeOptions(options, taken!, pot);
  return {
    result,
    basis: spot.effective <= PUSH_FOLD_BB ? 'pushfold' : 'equity',
    best: result === 'correct' && best.move === taken!.move ? actionText(view, action) : best.text,
    explanation: tell({ taken: taken!, best, result, equity, need, open: behind > 0 }),
    cost: costOf(result, (best.ev - taken!.ev) / bigBlind),
    hand,
    equity,
    ...(call > 0 ? { potOdds: need } : {}),
  };
}
