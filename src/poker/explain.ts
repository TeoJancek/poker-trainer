/**
 * Generates a short plain-English explanation for a spot + hand.
 * Rule-based: hand category × main action, plus one sentence of positional context.
 */
import { parseHandClass, rankIndex, type HandClass } from './cards';
import { isInPositionPostflop, POSITION_NAMES } from './positions';
import type { ActionFrequencies } from './ranges';
import type { ActionKind, Spot, SpotType } from './spots';

export type HandCategory =
  | 'premiumPair'
  | 'bigPair'
  | 'midPair'
  | 'smallPair'
  | 'aceKing'
  | 'bigAce'
  | 'suitedWheelAce'
  | 'suitedAce'
  | 'offsuitAce'
  | 'suitedBroadway'
  | 'offsuitBroadway'
  | 'suitedConnector'
  | 'suitedOther'
  | 'offsuitOther';

const r = rankIndex;

export function categorize(hand: HandClass): HandCategory {
  const { high, low, pair, suited } = parseHandClass(hand);
  const hi = r(high);
  const lo = r(low);
  if (pair) {
    if (hi <= r('Q')) return 'premiumPair';
    if (hi <= r('T')) return 'bigPair';
    if (hi <= r('6')) return 'midPair';
    return 'smallPair';
  }
  if (high === 'A') {
    if (low === 'K') return 'aceKing';
    if (lo <= r('T')) return 'bigAce';
    if (suited) return lo >= r('5') ? 'suitedWheelAce' : 'suitedAce';
    return 'offsuitAce';
  }
  const broadway = lo <= r('T');
  if (broadway) return suited ? 'suitedBroadway' : 'offsuitBroadway';
  if (suited && lo - hi <= 2 && hi >= r('T')) return 'suitedConnector';
  return suited ? 'suitedOther' : 'offsuitOther';
}

type ActionRole = 'raise' | 'call' | 'fold';

const REASONS: Record<HandCategory, Record<ActionRole, string>> = {
  premiumPair: {
    raise: 'a premium pair wants to build the pot for value, and it dominates the hands that continue',
    call: 'it is strong enough to continue, and calling keeps weaker bluffs in the pot',
    fold: 'even a premium pair has to give up against an extremely strong range',
  },
  bigPair: {
    raise: 'a big pair is ahead of most of the ranges that continue, so it raises for value',
    call: 'it has a lot of equity, but raising mostly folds out worse hands and gets action from better ones',
    fold: 'it is often behind or flipping against this strong range, and out of position that is costly',
  },
  midPair: {
    raise: 'a medium pair is usually ahead preflop and flops a set about 1 time in 8',
    call: 'it flops a set about 1 time in 8 and can sometimes win unimproved, which makes a profitable call',
    fold: 'it does not have enough equity or implied odds against this range at this price',
  },
  smallPair: {
    raise: 'small pairs still win often enough when few players are left to act',
    call: 'you are calling mainly to flop a set (about 1 in 8), and 100bb stacks give good implied odds',
    fold: 'small pairs mostly need to flop a set (about 1 in 8), and the price and implied odds here are not good enough',
  },
  aceKing: {
    raise: 'AK blocks AA and KK and dominates the other big aces and kings that continue',
    call: 'AK has strong equity and calling keeps dominated hands like AQ and KQ in the pot',
    fold: 'AK is rarely a fold, but this range is extremely strong',
  },
  bigAce: {
    raise: 'a strong ace dominates weaker aces and blocks the opponent’s best hands',
    call: 'it is strong enough to continue, but raising would mostly get called by better aces',
    fold: 'it looks good but is often dominated by the stronger aces in this range (AK, AQ)',
  },
  suitedWheelAce: {
    raise: 'the ace blocks AA and AK, and being suited with wheel-straight potential it has good backup equity — a classic bluff candidate',
    call: 'it can make the nut flush and wheel straights, so it plays well at a good price',
    fold: 'its ace blocker is nice, but a weak kicker means it is too weak to continue profitably here',
  },
  suitedAce: {
    raise: 'it has an ace blocker and nut-flush potential, so it plays well as an aggressive hand',
    call: 'nut-flush potential lets it realise its equity well at this price',
    fold: 'the weak kicker is often dominated when you hit your ace, and the flush alone is not enough',
  },
  offsuitAce: {
    raise: 'an ace has good high-card strength and blocks big hands, which is enough when few players remain',
    call: 'an ace has decent equity against a wide range and you are getting a good price',
    fold: 'offsuit weak aces are easily dominated and have no flush potential',
  },
  suitedBroadway: {
    raise: 'connected high cards make strong top pairs, straights and flushes',
    call: 'it plays great post-flop — strong top pairs, straights and flushes — so calling is profitable',
    fold: 'it is playable, but too often dominated by the stronger broadway hands in this range',
  },
  offsuitBroadway: {
    raise: 'two high cards make good top pairs, which is strong enough here',
    call: 'two high cards have decent equity and make top pairs, so calling at this price works',
    fold: 'offsuit high cards are often dominated (by AK, AQ, KQ) and have no flush potential',
  },
  suitedConnector: {
    raise: 'it has great playability — straights and flushes — and makes a good aggressive hand that is rarely dominated',
    call: 'it makes straights and flushes and has strong implied odds with deep stacks',
    fold: 'it is playable, but has too little raw equity for this spot',
  },
  suitedOther: {
    raise: 'it is suited with some high-card value, enough to play aggressively here',
    call: 'being suited helps it realise equity, and the price is good enough',
    fold: 'it is suited but weak: it makes dominated pairs and low flushes',
  },
  offsuitOther: {
    raise: 'it is weak, but with so few players left the raise profits from folds',
    call: 'it is weak, but the price is good enough to defend a little',
    fold: 'low, disconnected offsuit cards have little equity and poor playability',
  },
};

export function handName(hand: HandClass): string {
  const { high, low, pair, suited } = parseHandClass(hand);
  if (pair) return `Pocket ${high}s`;
  return `${high}${low} ${suited ? 'suited' : 'offsuit'}`;
}

/** Name of the aggressive action per spot type, for text. */
const RAISE_NAME: Record<SpotType, string> = {
  RFI: 'raise',
  vsOpen: '3-bet',
  bbDefense: '3-bet',
  vs3bet: '4-bet',
  vsLimp: 'iso-raise',
  bbVsLimp: 'raise',
  squeeze: 'squeeze',
  vs4bet: '5-bet',
  cold4bet: 'cold 4-bet',
};

export function actionName(spot: Spot, kind: ActionKind): string {
  switch (kind) {
    case 'raise':
      return RAISE_NAME[spot.type];
    case 'allin':
      return spot.type === 'vs4bet' ? '5-bet all-in' : 'all-in';
    case 'call':
      return spot.type === 'vsLimp' ? 'overlimp' : 'call';
    default:
      return kind;
  }
}

function role(kind: ActionKind): ActionRole | 'check' {
  return kind === 'allin' ? 'raise' : kind;
}

const CHECK_REASON =
  'it is not strong enough to raise for value, and checking sees the flop for free — never fold when you can check';

function verdict(spot: Spot, freqs: ActionFrequencies): { main: ActionKind; text: string } {
  const sorted = [...spot.actions].map((a) => a.kind).sort((a, b) => freqs[b] - freqs[a]);
  const main = sorted[0];
  const second = sorted[1];
  const mainFreq = freqs[main];
  const name = (k: ActionKind) => actionName(spot, k);
  const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
  if (mainFreq >= 95 || !second) return { main, text: `${article(name(main))} clear ${name(main)}` };
  if (mainFreq >= 50) {
    return { main, text: `mostly ${article(name(main))} ${name(main)}, sometimes ${article(name(second))} ${name(second)}` };
  }
  return { main, text: `a close mix of ${name(main)} and ${name(second)}` };
}

function context(spot: Spot): string {
  const hero = spot.hero;
  const villain = spot.villain;
  switch (spot.type) {
    case 'RFI':
      switch (hero) {
        case 'UTG':
          return 'From UTG five players still act behind you, so your opening range has to be tight.';
        case 'HJ':
          return 'From the Hijack four players are left behind you, so you can open a bit wider than UTG.';
        case 'CO':
          return 'From the Cutoff only three players remain, so you can open roughly a quarter of your hands.';
        case 'BTN':
          return 'On the Button only the blinds are left and you will have position post-flop, so you open very wide.';
        default:
          return 'From the Small Blind only the Big Blind is left, but you will be out of position post-flop, so you open a little tighter than the Button.';
      }
    case 'vsOpen': {
      const strong = villain === 'UTG' || villain === 'HJ';
      const openerText = strong
        ? `A ${villain} open is a strong range, so you continue tightly`
        : `A ${villain} open is wide, so you can continue — and 3-bet — more often`;
      if (hero === 'SB') return `${openerText}; from the Small Blind you are out of position and the BB can squeeze, so you prefer 3-bet or fold over calling.`;
      return `${openerText}, and you will have position post-flop${hero === 'BTN' ? '' : ', though players behind you can still squeeze'}.`;
    }
    case 'bbDefense':
      if (villain === 'SB')
        return 'You already have 1bb in, close the action and will have position on the SB, so you defend very wide.';
      return `You already have 1bb in and close the action, so you get a good price — but you will be out of position against the ${POSITION_NAMES[villain!]}'s ${villain === 'BTN' || villain === 'CO' ? 'wide' : 'strong'} range.`;
    case 'vs3bet': {
      const ip = isInPositionPostflop(hero, villain!);
      const blinds = villain === 'SB' || villain === 'BB';
      const range = blinds ? 'Blind 3-bets are wider' : `A 3-bet from the ${POSITION_NAMES[villain!]} is fairly strong`;
      return ip
        ? `${range}, and being in position makes calling more attractive.`
        : `${range}, and out of position you should continue tightly: strong hands, plus a few 4-bet bluffs with good blockers.`;
    }
    case 'vsLimp':
      return spot.others.length > 1
        ? 'With two limpers the pot is already multiway, so iso-raise a bit tighter and overlimp hands that love multiway pots (small pairs, suited aces and connectors).'
        : `Limpers usually hold weak, capped hands, so iso-raising${hero === 'SB' ? ' (bigger, since you are out of position)' : ''} wins the dead money or gets you heads-up with the initiative; overlimp only speculative suited hands and small pairs.`;
    case 'bbVsLimp':
      return 'Nobody raised, so you can see the flop for free: raise your strong hands (plus a few bluffs) to punish the weak limping range, and check everything else.';
    case 'squeeze':
      return `The caller's range is capped (they did not 3-bet) and there is dead money in the pot, so squeezing big works often — but two players can have a hand, so you continue tighter than vs a single open${hero === 'SB' || hero === 'BB' ? ', and calling out of position is unattractive' : ''}.`;
    case 'vs4bet':
      return `Facing a 4-bet with 100bb stacks you are already pot-committed with your best hands, so you mostly jam or fold; you flat only strong hands that play well ${isInPositionPostflop(hero, villain!) ? 'in position' : 'even out of position'}.`;
    case 'cold4bet':
      return 'You face both an opener and a 3-bettor, so a cold 4-bet needs the very top of your range (QQ+, AK) plus a few blocker bluffs like A5s.';
  }
}

/** 1–2 sentence explanation of the correct play. */
export function explain(spot: Spot, hand: HandClass, freqs: ActionFrequencies): string {
  const { main, text } = verdict(spot, freqs);
  const r = role(main);
  const reason = r === 'check' ? CHECK_REASON : REASONS[categorize(hand)][r];
  return `${handName(hand)} is ${text} here: ${reason}. ${context(spot)}`;
}

/** The basic idea of each spot type, in simple words (Beginner mode). */
export const SIMPLE_CONCEPTS: Record<SpotType, string> = {
  RFI: 'When everyone folds to you, either raise or fold — don’t just call (limp). The more players still to act behind you, the fewer hands you should play.',
  vsOpen: 'Against a raise you need a stronger hand than the raiser would open with. Play your best hands aggressively (3-bet) and fold the weak ones.',
  bbDefense: 'In the big blind you already paid 1bb and you act last before the flop, so calling is cheap. That’s why the BB defends many hands — but true junk still folds.',
  vs3bet: 'When your open gets re-raised, keep only your stronger hands. Fold the weakest part of your opening range.',
  vsLimp: 'Limpers usually have weak hands. Raise your good hands to take control of the pot; fold most weak ones.',
  bbVsLimp: 'If nobody raised, you can see the flop for free — so never fold. Raise your strong hands, check the rest.',
  squeeze: 'With a raiser and a caller, raise big with your best hands and fold most others.',
  vs4bet: 'Facing a 4-bet, keep only premium hands. With 100bb stacks the best ones simply go all-in.',
  cold4bet: 'When there is already a raise and a re-raise, only the very best hands should continue.',
};

const SIMPLE_HAND: Record<HandCategory, string> = {
  premiumPair: 'one of the very best starting hands',
  bigPair: 'a strong pair',
  midPair: 'a medium pair',
  smallPair: 'a small pair that mostly needs to hit a set',
  aceKing: 'a premium hand',
  bigAce: 'a strong ace',
  suitedWheelAce: 'a suited ace with a weak kicker',
  suitedAce: 'a suited ace with a weak kicker',
  offsuitAce: 'an ace with a weak kicker',
  suitedBroadway: 'two suited high cards',
  offsuitBroadway: 'two high cards',
  suitedConnector: 'a suited connector — playable but not strong',
  suitedOther: 'a weak suited hand',
  offsuitOther: 'a weak hand',
};

/** Short, beginner-friendly explanation: the verdict in simple words + the basic concept. */
export function explainSimple(spot: Spot, hand: HandClass, freqs: ActionFrequencies): string {
  const { text } = verdict(spot, freqs);
  return `${handName(hand)} is ${SIMPLE_HAND[categorize(hand)]}, so this is ${text}. ${SIMPLE_CONCEPTS[spot.type]}`;
}
