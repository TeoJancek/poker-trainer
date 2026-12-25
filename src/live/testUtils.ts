/** Builds table situations for the live coach tests (not used by the app). */
import type { BotStyle, TableView } from '../bots/types';
import { ids } from '../engine/testUtils';
import type { CardId } from '../engine/types';
import { handState, viewOf } from '../play/table';
import type { HandRecord } from '../play/types';

export interface Setup {
  /** Hero (seat 0): "As Kd". */
  hole: string;
  board?: string;
  button: number;
  /** As in HandRecord: "f r250 c". */
  actions: string;
  /** One style for everybody else, or one per bot. */
  style?: BotStyle | BotStyle[];
  /** In big blinds; one number for all. */
  stacks?: number | number[];
  players?: number;
  game?: 'cash' | 'sng';
}

/** What hero knows after the actions. Hero must be the one to act. */
export function spotView({ hole, board = '', button, actions, style = 'tag', stacks = 100, players = 6, game = 'cash' }: Setup): TableView {
  const known = [...ids(hole), ...(board ? ids(board) : [])];
  const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.includes(c));
  const cards: CardId[] = [...known.slice(0, 2), ...rest.splice(0, 2 * players - 2), ...known.slice(2)];
  while (cards.length < 2 * players + 5) cards.push(rest.shift()!);
  const hand: HandRecord = {
    id: 'test',
    sessionId: 'test',
    ts: 0,
    game,
    number: 1,
    seats: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}`, stack: (typeof stacks === 'number' ? stacks : stacks[i]) * 100, ...(i ? { style: typeof style === 'string' ? style : style[i - 1] } : {}) })),
    button,
    smallBlind: 50,
    bigBlind: 100,
    cards,
    actions,
    decisions: [],
  };
  const view = viewOf(hand, handState(hand));
  if (view.seat !== 0) throw new Error(`Seat ${view.seat} is to act, not hero`);
  return view;
}
