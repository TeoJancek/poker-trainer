/** Hands for the tests, written as cards and actions. Hero has seat 0. */
import { fullDeck, shuffle } from '../../engine/deck';
import { rigDeck } from '../../engine/testUtils';
import type { GameAction } from '../../engine/types';
import { dealHand, finishHand, newCash, newSng } from '../../play/session';
import { handState, legalize, viewOf, withAction } from '../../play/table';
import { HERO_SEAT, type Decision, type HandRecord, type LiveGrade, type PlaySession } from '../../play/types';
import { seededRng } from '../../postflop/random';

const NAMES = ['You', 'Ava', 'Bruno', 'Cleo', 'Dex', 'Elif'];
const STYLES = ['nit', 'tag', 'lag', 'station', 'tag'] as const;

/** `cards` starts with two cards per seat, then the board; what's missing is filled up. */
export function makeHand({ stacks, cards = 'As Ks', ...rest }: Partial<Omit<HandRecord, 'cards' | 'seats'>> & { stacks: number[]; cards?: string }): HandRecord {
  return {
    id: 'h1',
    sessionId: 's1',
    ts: 1,
    game: 'cash',
    number: 1,
    seats: stacks.map((stack, i) => ({ id: i ? NAMES[i].toLowerCase() : 'hero', name: NAMES[i], ...(i ? { style: STYLES[i - 1] } : {}), stack })),
    button: 0,
    smallBlind: 50,
    bigBlind: 100,
    cards: rigDeck(cards).slice(0, stacks.length * 2 + 5),
    actions: '',
    decisions: [],
    ...rest,
  };
}

export const grade = (result: LiveGrade['result'], cost = 0, extra: Partial<LiveGrade> = {}): LiveGrade => ({ result, basis: 'postflop', best: 'Fold', explanation: 'Because.', cost, ...extra });
export const decision = (index: number, result: LiveGrade['result'], cost = 0, street: Decision['street'] = 'preflop'): Decision => ({ index, street, grade: grade(result, cost) });

/** Finished hands of one session, played with random legal actions. */
export function playSession(game: 'cash' | 'sng', count: number, seed: number, id = `${game}${seed}`): { hands: HandRecord[]; session: PlaySession } {
  const random = seededRng(seed);
  let session: PlaySession = game === 'cash' ? newCash(id, seed, random) : newSng(id, seed, random);
  const hands: HandRecord[] = [];
  while (hands.length < count) {
    const dealt = dealHand(session, `${id}-${hands.length}`, seed * 1000 + hands.length, shuffle(fullDeck(), (max) => Math.floor(random() * max)));
    let { hand } = dealt;
    if (!hand) break;
    for (let state = handState(hand); !state.result; state = handState(hand)) {
      const { legal } = viewOf(hand, state);
      const r = random();
      const size = legal.bet ?? legal.raise;
      const wish: GameAction = size && r < 0.15 ? { type: 'raise', to: r < 0.03 ? size.max : size.min } : r < 0.6 ? { type: 'call' } : { type: legal.canCheck ? 'check' : 'fold' };
      const hero = legal.seat === HERO_SEAT;
      const index: number = hand.actions ? hand.actions.split(' ').length : 0;
      hand = withAction(hand, legalize(wish, legal));
      if (hero) hand = { ...hand, decisions: [...hand.decisions, { index, street: state.street, grade: grade(r < 0.2 ? 'mistake' : r < 0.4 ? 'mixed' : 'correct', r * 5) }] };
    }
    const done = finishHand({ ...dealt, hand }, 1, random)!;
    session = done.session;
    hands.push(done.hand);
  }
  return { hands, session };
}
