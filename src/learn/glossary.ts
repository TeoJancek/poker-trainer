/** Glossary terms. Edit freely; `id`s are referenced by SPOT_TYPE_TERMS below. */
import type { SpotType } from '../poker/spots';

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
};
