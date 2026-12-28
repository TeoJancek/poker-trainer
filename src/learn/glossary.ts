/** Glossary terms. Edit freely; `id`s are referenced by SPOT_TYPE_TERMS and POSTFLOP_DRILL_TERMS below. */
import type { SpotType } from '../poker/spots';
import type { PostflopDrill } from '../postflop/types';

export interface GlossaryTerm {
  id: string;
  term: string;
  definition: string;
}

export const GLOSSARY: GlossaryTerm[] = [
  { id: 'bb', term: 'BB (big blind)', definition: 'The forced bet of 1bb posted by the player two seats left of the button. All sizes in this app are measured in big blinds. The BB acts last preflop.' },
  { id: 'position', term: 'Position', definition: 'Where you sit relative to the button: UTG, HJ, CO, BTN, SB, BB. Later positions act after more players and see more information.' },
  { id: 'in-position', term: 'In position / out of position', definition: 'In position (IP) means you act after your opponent on every post-flop street; out of position (OOP) means you act first. Being IP is a big advantage, so you can play more hands.' },
  { id: 'range', term: 'Range', definition: 'All the hands a player could have (or should play) in a spot. You think in ranges, not single hands, because your opponent can’t see your cards either.' },
  { id: 'suited', term: 'Suited / offsuit', definition: 'Suited (s) hands have both cards of the same suit, e.g. AKs; offsuit (o) hands don’t, e.g. AKo. Suited hands make flushes and are worth a little more.' },
  { id: 'rfi', term: 'RFI (raise first in)', definition: 'Being the first player to enter the pot with a raise after everyone before you folded. Also called opening.' },
  { id: 'open', term: 'Open', definition: 'The first raise of the hand, usually to 2.5bb (3bb from the SB).' },
  { id: 'limp', term: 'Limp', definition: 'Calling the big blind instead of raising when no one has raised yet. Usually a sign of a weak hand. Calling behind another limper is an overlimp.' },
  { id: 'iso-raise', term: 'Iso-raise', definition: 'Raising after one or more players limped, to “isolate” a weak limper and play heads-up with the initiative. Size: about 3.5bb + 1bb per extra limper.' },
  { id: '3-bet', term: '3-bet', definition: 'The re-raise after an open (the blind is bet 1, the open is bet 2). Usually 3x the open in position, ~4x from the blinds.' },
  { id: '4-bet', term: '4-bet', definition: 'A re-raise of a 3-bet. Usually 2.2–2.5x the 3-bet. A 5-bet at 100bb is almost always all-in.' },
  { id: 'squeeze', term: 'Squeeze', definition: 'A 3-bet after an open and one or more calls. It’s sized bigger (one extra open per caller) and works well because the callers’ ranges are capped.' },
  { id: 'cold-call', term: 'Cold call', definition: 'Calling a raise when you haven’t put any money in the pot yet (e.g. calling an open from the button).' },
  { id: 'cold-4-bet', term: 'Cold 4-bet', definition: '4-betting when someone opened and someone else 3-bet before you, without having put money in yet. Only for very strong hands and a few blocker bluffs.' },
  { id: 'pot-odds', term: 'Pot odds', definition: 'The price you get on a call: the amount to call divided by the final pot. Calling 1.5bb when the pot will then be 5.5bb needs 1.5 ÷ 5.5 ≈ 27% equity.' },
  { id: 'blocker', term: 'Blocker', definition: 'A card in your hand that makes certain opponent hands less likely. An ace “blocks” AA and AK, which is why A5s makes a good bluff 3-bet.' },
  { id: 'mixed', term: 'Mixed strategy', definition: 'Playing the same hand in different ways at certain frequencies (e.g. raise 60%, call 40%) so opponents can’t exploit you. Close hands are mixed.' },
  { id: 'effective-stack', term: 'Effective stack', definition: 'The smaller of the two stacks in a hand: the most you can win or lose against that player. With 40bb against 12bb you play a 12bb hand.' },
  { id: 'all-in', term: 'All-in', definition: 'Putting in your whole stack. After that you can’t fold or be raised anymore. With 10bb or less, all-in or fold is the best plan when everyone folds to you.' },
  { id: 'nash', term: 'Nash equilibrium', definition: 'A set of ranges where nobody can win more by playing differently. The 10bb all-in and calling ranges are calculated this way, counting chips and not prize money.' },
  // Postflop
  { id: 'equity', term: 'Equity', definition: 'Your share of the pot if all the cards were dealt now with no more betting. 40% equity means you would win about 40% of the time (ties count half).' },
  { id: 'c-bet', term: 'C-bet (continuation bet)', definition: 'A bet on the flop by the player who raised last before the flop. It continues the story that you have a strong hand.' },
  { id: 'barrel', term: 'Barrel', definition: 'Another bet on a later street after betting the one before. Betting flop and turn is a double barrel; flop, turn and river is a triple barrel.' },
  { id: 'value-bet', term: 'Value bet', definition: 'A bet that wants a call, because enough worse hands will pay you. If only better hands call, it is not a value bet.' },
  { id: 'bluff', term: 'Bluff', definition: 'A bet with a hand that would usually lose at showdown. It makes money when better hands fold.' },
  { id: 'semi-bluff', term: 'Semi-bluff', definition: 'A bluff that can still improve, such as a flush draw. You can win right away when they fold, or later when you hit.' },
  { id: 'draw', term: 'Draw', definition: 'A hand that needs one more card to become strong. A flush draw has four cards of one suit. An open-ended straight draw can be completed at both ends, a gutshot only in the middle.' },
  { id: 'out', term: 'Out', definition: 'A card that improves you to the likely best hand. A flush draw has 9 outs. Each out is worth about 2% per card to come, so 9 outs hit on the next card about 18 to 20% of the time.' },
  { id: 'board-texture', term: 'Board texture', definition: 'What the shared cards look like together. Dry boards (K♠ 7♦ 2♣) have few draws. Wet boards (J♥ T♥ 8♠) have many straights and flushes possible.' },
  { id: 'overpair', term: 'Overpair', definition: 'A pocket pair higher than every card on the board, such as QQ on J♠ 7♦ 2♣.' },
  { id: 'top-pair', term: 'Top pair', definition: 'One of your cards pairs the highest card on the board. The other card is your kicker: AK on K♠ 7♦ 2♣ is top pair, top kicker.' },
  { id: 'range-advantage', term: 'Range advantage', definition: 'When one player’s whole range has more equity on this board than the other’s. The preflop raiser usually has it on ace-high and king-high flops.' },
  { id: 'showdown-value', term: 'Showdown value', definition: 'A hand that can win if it gets checked down, but is not strong enough to bet for value. Medium pairs on the river are the classic example.' },
];

const BY_ID = new Map(GLOSSARY.map((g) => [g.id, g]));

export function getTerm(id: string): GlossaryTerm | undefined {
  return BY_ID.get(id);
}

/** Terms shown when you tap the spot label in the trainer. */
export const SPOT_TYPE_TERMS: Record<SpotType, string[]> = {
  RFI: ['rfi', 'open'],
  vsOpen: ['open', 'cold-call', '3-bet'],
  bbDefense: ['bb', 'pot-odds', '3-bet'],
  vs3bet: ['3-bet', '4-bet'],
  vsLimp: ['limp', 'iso-raise'],
  bbVsLimp: ['limp', 'bb'],
  squeeze: ['squeeze', 'cold-call'],
  vs4bet: ['4-bet', 'blocker'],
  cold4bet: ['cold-4-bet', 'blocker'],
  vsAllin: ['all-in', 'effective-stack', 'pot-odds'],
};

/** Terms shown when you tap the drill label in the postflop trainer. */
export const POSTFLOP_DRILL_TERMS: Record<PostflopDrill, string[]> = {
  cbet: ['c-bet', 'board-texture', 'range-advantage'],
  vsCbet: ['pot-odds', 'equity', 'draw', 'out'],
  turn: ['barrel', 'semi-bluff', 'equity'],
  river: ['value-bet', 'bluff', 'showdown-value', 'pot-odds'],
};
