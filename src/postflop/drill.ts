/** Postflop drills: what to deal, link parameters and labels. */
import { evaluate } from '../engine/evaluator';
import type { CardId } from '../engine/types';
import type { RandomFn } from '../poker/cards';
import { isInPositionPostflop } from '../poker/positions';
import { seededRng } from './random';
import { readBoard, readHand } from './reading';
import { matchupPositions, scenarioId, situationOf } from './scenario';
import {
  MATCHUPS,
  POSTFLOP_DRILLS,
  POSTFLOP_GROUPS,
  type Matchup,
  type PostflopChoice,
  type PostflopDrill,
  type PostflopDrillConfig,
  type PostflopGroup,
  type PostflopLine,
  type PostflopRole,
  type PostflopScenario,
} from './types';
import { playLine } from './villain';

export const POSTFLOP_DRILL_LABELS: Record<PostflopDrill, string> = {
  cbet: 'C-bet',
  vsCbet: 'Facing a c-bet',
  turn: 'Turn',
  river: 'River',
};

export const POSTFLOP_DRILL_DESCRIPTIONS: Record<PostflopDrill, string> = {
  cbet: 'You raised before the flop. Bet or check, and how much?',
  vsCbet: 'You called before the flop and face a bet. Fold, call or raise?',
  turn: 'Bet again, slow down, or face a second bet.',
  river: 'The last card is out: bet for value, bluff, check or call.',
};

// ───────────── Dealing ─────────────

/** One type of question: who hero is and whether a bet is waiting. */
interface Kind {
  drill: PostflopDrill;
  role: PostflopRole;
  facing: boolean;
}

const KINDS: readonly Kind[] = [
  { drill: 'cbet', role: 'pfr', facing: false },
  { drill: 'vsCbet', role: 'caller', facing: true },
  ...(['turn', 'river'] as const).flatMap((drill) => (['pfr', 'caller'] as const).flatMap((role) => [false, true].map((facing) => ({ drill, role, facing })))),
];

const pick = <T>(items: readonly T[], random: RandomFn): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

function weighted<T>(items: readonly (readonly [T, number])[], random: RandomFn): T {
  let left = random() * items.reduce((sum, [, w]) => sum + w, 0);
  for (const [item, w] of items) if ((left -= w) < 0) return item;
  return items[items.length - 1][0];
}

const DRAW_GROUPS: readonly PostflopGroup[] = ['strongDraw', 'weakDraw'];

/** The question types a drill allows. Filters that contradict each other are dropped, least important first. */
function kindsFor(drill: PostflopDrillConfig): Kind[] {
  const drills = (k: Kind) => !drill.drills.length || drill.drills.includes(k.drill);
  const roles = (k: Kind) => !drill.roles?.length || drill.roles.includes(k.role);
  const facing = (k: Kind) => drill.facingBet === undefined || drill.facingBet === k.facing;
  // Nobody has a draw on the river.
  const groups = (k: Kind) => k.drill !== 'river' || !drill.groups?.length || drill.groups.some((g) => !DRAW_GROUPS.includes(g));
  for (const filters of [[drills, roles, facing, groups], [drills, roles, facing], [drills, facing], [drills]]) {
    const kinds = KINDS.filter((k) => filters.every((f) => f(k)));
    if (kinds.length) return kinds;
  }
  return [...KINDS];
}

/** Every drill, then every role and facing/not, equally often. */
function pickKind(kinds: readonly Kind[], random: RandomFn): Kind {
  const drill = pick([...new Set(kinds.map((k) => k.drill))], random);
  const inDrill = kinds.filter((k) => k.drill === drill);
  const role = pick([...new Set(inDrill.map((k) => k.role))], random);
  return pick(inDrill.filter((k) => k.role === role), random);
}

const BOARD_CARDS: Record<PostflopDrill, number> = { cbet: 3, vsCbet: 3, turn: 4, river: 5 };

/** A random board, without three of a kind or a complete straight or flush, and with fewer one-suit boards than chance (they teach little). */
function dealBoard(count: number, random: RandomFn): CardId[] {
  let board: CardId[] = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    board = Array.from({ length: count }, () => deck.splice(Math.min(deck.length - 1, Math.floor(random() * deck.length)), 1)[0]);
    if (count === 5 && evaluate(board) >> 20 >= 4) continue; // the board plays: nothing to decide
    const ranks = board.map((c) => c >> 2);
    if (ranks.some((r) => ranks.filter((x) => x === r).length >= 3)) continue;
    const suited = Math.max(...[0, 1, 2, 3].map((s) => board.filter((c) => (c & 3) === s).length));
    if ((suited >= 4 || (count === 3 && suited === 3)) && random() < 0.6) continue;
    return board;
  }
  return board;
}

/** Bet sizes people use: small on dry flops, bigger on wet boards and later streets. */
function pickSize(board: readonly CardId[], random: RandomFn, asked = false): PostflopChoice {
  const { wetness } = readBoard(board);
  // The size of the question itself is spread more evenly, so every price comes up.
  if (asked && board.length === 3) return weighted([['b33', wetness === 'dry' ? 42 : 26], ['b50', 24], ['b75', wetness === 'dry' ? 22 : 32], ['b100', wetness === 'dry' ? 12 : 18]] as const, random);
  if (board.length === 3) {
    if (wetness === 'dry') return weighted([['b33', 60], ['b50', 22], ['b75', 14], ['b100', 4]] as const, random);
    if (wetness === 'medium') return weighted([['b33', 40], ['b50', 28], ['b75', 25], ['b100', 7]] as const, random);
    return weighted([['b33', 24], ['b50', 28], ['b75', 36], ['b100', 12]] as const, random);
  }
  return weighted([['b33', 16], ['b50', 30], ['b75', 38], ['b100', 16]] as const, random);
}

/** The betting before hero's decision, or null when this try came out unnatural (the caller tries again). */
function dealLine(kind: Kind, matchup: Matchup, board: readonly CardId[], random: RandomFn): PostflopLine | null {
  const { pfr, caller } = matchupPositions(matchup);
  const pfrSeat = isInPositionPostflop(pfr, caller) ? 1 : 0;
  const heroSeat = kind.role === 'pfr' ? pfrSeat : 1 - pfrSeat;
  const line: PostflopLine = [];
  let leader = pfrSeat;
  const betCalled = (seat: number, cards: readonly CardId[]): PostflopChoice[] => (seat === 0 ? [pickSize(cards, random), 'call'] : ['check', pickSize(cards, random), 'call']);
  for (let cards = 3; cards < board.length; cards++) {
    const so = board.slice(0, cards);
    // A c-bet and a second barrel are the main lines; sometimes a street is checked through.
    const bettor = cards === 3 ? weighted([[pfrSeat, 76], [-1, 24]] as const, random) : leader >= 0 ? weighted([[leader, 66], [-1, 34]] as const, random) : weighted([[pfrSeat, 40], [1 - pfrSeat, 34], [-1, 26]] as const, random);
    line.push(bettor < 0 ? ['check', 'check'] : betCalled(bettor, so));
    leader = bettor;
  }
  const villainSeat = 1 - heroSeat;
  if (kind.facing) {
    // Betting into the player who had the lead is rare: skip those.
    if (villainSeat === 0 && leader === heroSeat) return null;
    const size = pickSize(board, random, true);
    line.push(villainSeat === 0 ? [size] : ['check', size]);
  } else {
    // Hero first to act against the player with the lead just checks: not a question.
    if (heroSeat === 0 && leader === villainSeat) return null;
    line.push(heroSeat === 0 ? [] : ['check']);
  }
  return line;
}

/** How often each group is asked, against how often it really comes up (which is softened with a square root). */
const INTEREST: Record<'facing' | 'open', Record<PostflopGroup, number>> = {
  facing: { monster: 0.6, overpair: 0.9, topPair: 0.9, weakPair: 1.2, strongDraw: 0.8, weakDraw: 1, air: 0.9 },
  open: { monster: 0.9, overpair: 1, topPair: 1.1, weakPair: 1, strongDraw: 1, weakDraw: 0.9, air: 0.7 },
};

/** A hand for hero that fits the line, or null when hero can't have any of the wanted groups here. */
function dealHand(scenario: Omit<PostflopScenario, 'hole'>, groups: readonly PostflopGroup[], random: RandomFn): [CardId, CardId] | null {
  const { matchup, role, board, line } = scenario;
  const { hero, heroStrength } = playLine(matchup, role, board, line, [], seededRng(Math.floor(random() * 4294967296)));
  const last = line[line.length - 1];
  const size = last[last.length - 1];
  const facing = size !== undefined && size !== 'check';
  const odds = facing ? { b33: 0.2, b50: 0.25, b75: 0.3, b100: 0.33 }[size as 'b33'] : 0;
  const byGroup = new Map<PostflopGroup, { hole: [CardId, CardId]; weight: number }[]>();
  for (let i = 0; i < hero.n; i++) {
    if (hero.weight[i] <= 0.004) continue;
    const hole: [CardId, CardId] = [hero.a[i], hero.b[i]];
    const { group } = readHand(hole, board);
    if (groups.length && !groups.includes(group)) continue;
    const equity = heroStrength.equity[i];
    let weight = hero.weight[i];
    if (facing && equity < odds - 0.12) weight *= 0.5; // obvious folds
    if (facing && group === 'monster' && equity < odds + 0.06) continue; // two pair that has become a bluff catcher
    const list = byGroup.get(group);
    if (list) list.push({ hole, weight });
    else byGroup.set(group, [{ hole, weight }]);
  }
  if (!byGroup.size) return null;
  const interest = INTEREST[facing ? 'facing' : 'open'];
  const group = weighted(
    [...byGroup].map(([g, hands]) => [g, Math.sqrt(hands.reduce((sum, h) => sum + h.weight, 0)) * interest[g]] as const),
    random,
  );
  return weighted(byGroup.get(group)!.map((h) => [h.hole, h.weight] as const), random);
}

const MAX_TRIES = 80;

/**
 * Deal a realistic question for a drill: a random board, a line people really take, and a hand from hero's
 * preflop range that would still be there after that line. Returns a scenario id.
 * If the filters can't be met (a contradiction, or no luck in MAX_TRIES boards) the hand group is dropped first.
 */
export function dealScenario(drill: PostflopDrillConfig, random: RandomFn = Math.random): string {
  const kinds = kindsFor(drill);
  const matchups = drill.matchups.length ? drill.matchups : MATCHUPS;
  for (let attempt = 0; attempt < MAX_TRIES * 2; attempt++) {
    const kind = pickKind(kinds, random);
    const matchup = pick(matchups, random);
    const board = dealBoard(BOARD_CARDS[kind.drill], random);
    const line = dealLine(kind, matchup, board, random);
    if (!line) continue;
    const base = { drill: kind.drill, matchup, role: kind.role, board, line };
    const hole = dealHand(base, attempt < MAX_TRIES ? (drill.groups ?? []) : [], random);
    if (!hole) continue;
    const scenario: PostflopScenario = { ...base, hole };
    try {
      if (situationOf(scenario).toCall > 0 === kind.facing) return scenarioId(scenario);
    } catch {
      // An impossible line: deal again.
    }
  }
  return fallback(pickKind(kinds, random), matchups[0]);
}

/** Only reached with a broken random source: A K or 7 6 on a fixed board, with the plainest line. */
function fallback({ drill, role, facing }: Kind, matchup: Matchup): string {
  const { pfr, caller } = matchupPositions(matchup);
  const heroSeat = (role === 'pfr') === isInPositionPostflop(pfr, caller) ? 1 : 0;
  const board = [44, 21, 2, 31, 7].slice(0, BOARD_CARDS[drill]);
  const line: PostflopLine = Array.from({ length: board.length - 3 }, () => ['check', 'check']);
  line.push(facing ? (heroSeat === 0 ? ['check', 'b50'] : ['b50']) : heroSeat === 0 ? [] : ['check']);
  return scenarioId({ drill, matchup, role, hole: role === 'pfr' ? [48, 45] : [20, 16], board, line });
}

// ───────────── Links and labels ─────────────

const MAX_LABEL = 80;

function known<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  const wanted = (value ?? '').split(',').map((x) => x.trim().toLowerCase());
  return allowed.filter((a) => wanted.includes(a.toLowerCase()));
}

/** #/postflop?drills=&matchups=&roles=&groups=&facing=1|0&label= ⇄ drill config. Unknown values are ignored; no parameters = everything. */
export function postflopDrillFromParams(params: URLSearchParams): PostflopDrillConfig {
  const drill: PostflopDrillConfig = { drills: known(params.get('drills'), POSTFLOP_DRILLS), matchups: known(params.get('matchups'), MATCHUPS) };
  const roles = known(params.get('roles'), ['pfr', 'caller'] as const);
  if (roles.length) drill.roles = roles;
  const groups = known(params.get('groups'), POSTFLOP_GROUPS);
  if (groups.length) drill.groups = groups;
  const facing = params.get('facing');
  if (facing === '1' || facing === '0') drill.facingBet = facing === '1';
  const label = params.get('label')?.trim().slice(0, MAX_LABEL);
  if (label) drill.label = label;
  return drill;
}

export function postflopDrillToParams(drill: PostflopDrillConfig): Record<string, string> {
  const params: Record<string, string> = {};
  if (drill.drills.length) params.drills = drill.drills.join(',');
  if (drill.matchups.length) params.matchups = drill.matchups.join(',');
  if (drill.roles?.length) params.roles = drill.roles.join(',');
  if (drill.groups?.length) params.groups = drill.groups.join(',');
  if (drill.facingBet !== undefined) params.facing = drill.facingBet ? '1' : '0';
  if (drill.label) params.label = drill.label;
  return params;
}

export function postflopDrillLabel(drill: PostflopDrillConfig): string {
  if (drill.label) return drill.label;
  if (!drill.drills.length || drill.drills.length === POSTFLOP_DRILLS.length) return 'Mixed';
  return drill.drills.map((d) => POSTFLOP_DRILL_LABELS[d]).join(' + ');
}
