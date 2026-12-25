/**
 * What both players can still hold after the action so far.
 *
 * ── The model ───────────────────────────────────────────────────────────────────────────────
 * Both ranges start from the preflop charts. Every postflop action then multiplies each combo's weight
 * by how often a sensible player takes that action with it. "Strength" is the combo's equity against
 * the other player's range on that street; "draw" is how much of that equity still has to be hit.
 *
 *  - Bet. Value hands are those that beat about half of the hands that call the size, so the bar rises
 *    with the size (a little lower on the flop and turn, where bets also protect). Bluffs are added until
 *    they make up BLUFF_SHARE of the bets: draws first, then the weakest hands. Medium hands bet small
 *    now and then, almost never big. So bigger bets are more polarized.
 *  - Call. The defender continues with the strongest part of the range (draws get a small bonus). How much:
 *    the minimum defence frequency pot / (pot + bet), times DEFENCE (people fold slightly too much, mostly on
 *    dry flops), a bit more when the range is ahead on this board and less when it is behind. Some of the best hands and draws raise
 *    instead, so they are rarer in a calling range.
 *  - Raise. The top of the range plus some draws.
 *  - Check. After the other player took the lead, everything checks. Otherwise the hands that would
 *    often bet are rarer: strong hands and draws keep 30–50% of their weight, medium hands nearly all.
 *
 * Every combo keeps at least FLOOR of its weight per action, so a range never becomes empty.
 */
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { isInPositionPostflop } from '../poker/positions';
import { preflopRange } from './ranges';
import { readBoard } from './reading';
import { BET_FRACTIONS, bettingTotal, flopPot, matchupPositions } from './scenario';
import { compareRanges, pickRunouts, toArrays, type RangeArrays, type RangeStrength } from './strength';
import type { BoardTexture, Matchup, PostflopLine, PostflopRole, PostflopStreet } from './types';

const FLOOR = 0.02;
/** Real players defend a little less than the minimum defence frequency, most of all on dry flops, where few hands connect. */
const DEFENCE: Record<PostflopStreet, Record<BoardTexture['wetness'], number>> = {
  flop: { dry: 0.86, medium: 0.92, wet: 0.97 },
  turn: { dry: 0.91, medium: 0.93, wet: 0.96 },
  river: { dry: 0.95, medium: 0.95, wet: 0.95 },
};
/** How much the defence moves with the defender's range equity (0.5 = no change). */
const DEFENCE_TILT = 0.9;
/** Share of raises among the hands that continue against a bet. Wet boards get raised more. */
const RAISE_SHARE: Record<PostflopStreet, number> = { flop: 0.15, turn: 0.12, river: 0.09 };
const RAISE_WETNESS: Record<BoardTexture['wetness'], number> = { dry: 0.8, medium: 1, wet: 1.3 };
/** Value bets need less than half of the calling range's equity before the river: they also protect. */
const VALUE_DISCOUNT: Record<PostflopStreet, number> = { flop: 0.12, turn: 0.07, river: 0.02 };

/** Bluffs and draws as a share of all bets, by size as a fraction of the pot. */
function bluffShare(street: PostflopStreet, size: number): number {
  if (street === 'flop') return size <= 0.4 ? 0.48 : 0.44;
  if (street === 'turn') return size <= 0.4 ? 0.36 : 0.4;
  // On the river a balanced share makes a bluff catcher break even; people are slightly short of it.
  return (0.9 * size) / (1 + 2 * size);
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const STREETS: readonly PostflopStreet[] = ['flop', 'turn', 'river'];

/** Where the action happens: all that the model needs to know about the board. */
export interface Place {
  street: PostflopStreet;
  wetness: BoardTexture['wetness'];
}

/** How often the defender continues when the other player risks `risk` to win `pot`. */
export function defenceFrequency(place: Place, risk: number, pot: number, rangeAverage: number): number {
  return clamp((pot / (pot + risk)) * DEFENCE[place.street][place.wetness] * (1 + DEFENCE_TILT * (rangeAverage - 0.5)), 0.02, 0.95);
}

/** 0..1: how much of the hand's equity comes from cards still to come. */
const drawValue = (s: RangeStrength, i: number, street: PostflopStreet) => (street === 'river' ? 0 : clamp((s.equity[i] - s.made[i] - 0.03) / 0.15, 0, 1) * clamp((s.equity[i] - 0.2) / 0.12, 0, 1));

/**
 * Chance per combo to be in the strongest `share` of the range. The edge is soft (hands near the cutoff do it
 * sometimes), and the cutoff is placed so the total is exactly `share`, also when many combos tie.
 */
function topShare(range: RangeArrays, score: Float64Array, share: number): Float64Array {
  const out = new Float64Array(range.n);
  let total = 0;
  for (let i = 0; i < range.n; i++) total += range.weight[i];
  let lo = -0.3;
  let hi = 1.4;
  for (let step = 0; step < 16; step++) {
    const mid = (lo + hi) / 2;
    let sum = 0;
    for (let i = 0; i < range.n; i++) if (range.weight[i] > 0) sum += range.weight[i] * (out[i] = sigmoid((score[i] - mid) / 0.02));
    if (sum > total * share) lo = mid;
    else hi = mid;
  }
  return out;
}

export interface Defence {
  /** Per combo: chance to continue (call or raise), and to raise. */
  continues: Float64Array;
  raises: Float64Array;
}

/** How a range answers a bet or raise: `risk` = what the bettor put in, `pot` = what they can win right now. */
export function defend(range: RangeArrays, strength: RangeStrength, place: Place, risk: number, pot: number): Defence {
  const { street } = place;
  const frequency = defenceFrequency(place, risk, pot, strength.average);
  const score = Float64Array.from({ length: range.n }, (_, i) => strength.equity[i] + 0.05 * drawValue(strength, i, street));
  const continues = topShare(range, score, frequency);
  const best = topShare(range, score, frequency * RAISE_SHARE[street] * RAISE_WETNESS[place.wetness]);
  const raises = continues.map((c, i) => c * Math.min(0.7, 0.65 * best[i] + 0.15 * drawValue(strength, i, street)));
  return { continues, raises };
}

/** Per combo: how likely a bet of `size` (fraction of the pot) is, relative to the other combos. */
export function betWeights(range: RangeArrays, strength: RangeStrength, place: Place, size: number): Float64Array {
  const { street } = place;
  const called = defenceFrequency(place, size, 1, 1 - strength.average);
  const bar = 1 - called / 2 - VALUE_DISCOUNT[street];
  const medium = size <= 0.4 ? 0.3 : size <= 0.6 ? 0.16 : size <= 0.8 ? 0.07 : 0.03;
  const out = new Float64Array(range.n);
  const bluff = new Float64Array(range.n);
  let valueMass = 0;
  let bluffMass = 0;
  for (let i = 0; i < range.n; i++) {
    const value = sigmoid((strength.equity[i] - bar) / 0.035);
    const draw = drawValue(strength, i, street);
    out[i] = value + (1 - value) * medium;
    bluff[i] = (1 - value) * (draw + (street === 'river' ? 1 : 0.45) * clamp(1 - strength.made[i] / 0.45, 0, 1) ** 2);
    valueMass += range.weight[i] * value;
    bluffMass += range.weight[i] * bluff[i];
  }
  const share = bluffShare(street, size);
  const scale = bluffMass > 0 ? (valueMass * share) / (1 - share) / bluffMass : 0;
  for (let i = 0; i < range.n; i++) out[i] = Math.min(1, out[i] + Math.min(0.9, bluff[i] * scale));
  return out;
}

/** Per combo: how often it checks when it could have bet. */
export function checkWeights(range: RangeArrays, strength: RangeStrength, place: Place): Float64Array {
  const bets = betWeights(range, strength, place, 0.5);
  return Float64Array.from(bets, (b) => 1 - 0.7 * b);
}

function apply(range: RangeArrays, weights: Float64Array): void {
  for (let i = 0; i < range.n; i++) if (range.weight[i] > 0) range.weight[i] *= Math.max(FLOOR, weights[i]);
}

export interface HandState {
  /** Hero's range as villain sees it, and villain's range, on the current street after the line. */
  hero: RangeArrays;
  villain: RangeArrays;
  /** Each against the other on the current board. */
  heroStrength: RangeStrength;
  villainStrength: RangeStrength;
}

/** Enough for steady percentiles; more only costs time. */
const FLOP_RUNOUTS = 49;
const TURN_RUNOUTS = 24;

/**
 * Follows the line street by street and narrows both ranges. `dead` = hero's cards, which villain can't have
 * (villain doesn't know them, so hero's own range keeps them).
 */
export function playLine(matchup: Matchup, role: PostflopRole, board: readonly CardId[], line: PostflopLine, dead: readonly CardId[], random: RandomFn): HandState {
  const { pfr, caller } = matchupPositions(matchup);
  const pfrIndex = isInPositionPostflop(pfr, caller) ? 1 : 0;
  const heroIndex = role === 'pfr' ? pfrIndex : 1 - pfrIndex;
  const flop = board.slice(0, 3);
  /** By seat: 0 = out of position. */
  const ranges = [0, 1].map((seat) =>
    toArrays(preflopRange(matchup, seat === pfrIndex ? 'pfr' : 'caller', seat === heroIndex ? flop : [...flop, ...dead])),
  );
  const stacks = [97.5, 97.5];
  let middle = flopPot(matchup);
  /** Who bet last on the previous street (the raiser before the flop), or -1 after a check-through. */
  let leader = pfrIndex;
  let strength: [RangeStrength, RangeStrength] | undefined;

  for (const [index, actions] of line.entries()) {
    const street = STREETS[index];
    const cards = board.slice(0, index + 3);
    const place: Place = { street, wetness: readBoard(cards).wetness };
    if (index > 0) for (const range of ranges) for (let i = 0; i < range.n; i++) if (range.a[i] === cards[index + 2] || range.b[i] === cards[index + 2]) range.weight[i] = 0;
    const compare = () => compareRanges(cards, ranges[0], ranges[1], pickRunouts(cards, [], street === 'flop' ? FLOP_RUNOUTS : TURN_RUNOUTS, random));
    strength = undefined;
    const bets = [0, 0];
    let bettor = -1;
    let narrowed = false;
    for (const [n, choice] of actions.entries()) {
      const seat = n % 2;
      const other = 1 - seat;
      // Checking to the player who has the lead says nothing.
      const silent = choice === 'check' && seat === 0 && leader === 1;
      if (silent) continue;
      strength ??= compare();
      narrowed = true;
      const mine = strength[seat];
      if (choice === 'check') apply(ranges[seat], checkWeights(ranges[seat], mine, place));
      else if (choice === 'call') {
        const { continues, raises } = defend(ranges[seat], mine, place, bets[other], middle + bets[seat]);
        apply(ranges[seat], continues.map((c, i) => c - raises[i]));
        stacks[seat] -= bets[other] - bets[seat];
        bets[seat] = bets[other];
      } else {
        const to = bettingTotal(choice, middle, bets[other], bets[seat], stacks[seat]);
        if (bets[other] > 0) apply(ranges[seat], defend(ranges[seat], mine, place, bets[other], middle + bets[seat]).raises);
        else apply(ranges[seat], betWeights(ranges[seat], mine, place, BET_FRACTIONS[choice] ?? to / middle));
        stacks[seat] -= to - bets[seat];
        bets[seat] = to;
        bettor = seat;
      }
    }
    middle += bets[0] + bets[1];
    leader = bettor;
    if (index === line.length - 1 && (narrowed || !strength)) strength = compare();
  }
  const final = strength!;
  return { hero: ranges[heroIndex], villain: ranges[1 - heroIndex], heroStrength: final[heroIndex], villainStrength: final[1 - heroIndex] };
}
