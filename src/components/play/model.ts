/** A scene of a hand → what the table draws. Pure. */
import { BOT_STYLE_INFO } from '../../bots/types';
import { describeHand, handCategory } from '../../engine/evaluator';
import { HAND_RANK_NAMES, type CardId, type GameState } from '../../engine/types';
import { seatPositions } from '../../play/table';
import { HERO_ID, HERO_SEAT, type HandRecord, type PlaySeat, type PlaySession } from '../../play/types';
import { idToCard } from '../../postflop/scenario';
import type { ChipMove, LiveSeat, LiveTableModel } from '../table/types';
import { lastActionIndex, winningCards, type Scene } from './scene';
import { actionLabel, money, type Money } from './text';

const cardsOf = (hole: readonly CardId[]): [ReturnType<typeof idToCard>, ReturnType<typeof idToCard>] => [idToCard(hole[0]), idToCard(hole[1])];

/** Table amounts: big blinds in a cash game, chips in a Sit & Go (whose chip pictures are still drawn in big blinds). */
const scale = ({ game, bigBlind }: Money) => (game === 'cash' ? { show: (chips: number) => chips / bigBlind, unit: 'bb' as const, chipUnit: 1 } : { show: (chips: number) => chips, unit: '' as const, chipUnit: bigBlind });

const tagOf = (seat: PlaySeat): Pick<LiveTableModel['seats'][number], 'name' | 'tag'> => ({ name: seat.name, ...(seat.style ? { tag: BOT_STYLE_INFO[seat.style].tag } : {}) });

export interface ResultText {
  title: string;
  detail?: string;
}

/** Who won what, once the pots are paid. */
export function resultText(hand: HandRecord, scene: Scene): ResultText {
  const winners = scene.seats.flatMap((s, seat) => (s.won > 0 ? [{ name: hand.seats[seat].name, won: s.won, value: s.value }] : [])).sort((a, b) => b.won - a.won);
  if (!winners.length) return { title: '' };
  const [first] = winners;
  const detail = first.value === undefined ? undefined : describeHand(first.value);
  const wins = ({ name, won }: { name: string; won: number }) => `${name} ${name === 'You' ? 'win' : 'wins'} ${money(won, hand)}`;
  // An odd chip can make split shares differ by one.
  const split = winners.length > 1 && first.value !== undefined && winners.every((w) => w.value === first.value);
  const title = split ? `Split pot: ${winners.map((w) => w.name).join(', ')}` : winners.slice(0, 2).map(wins).join(', ');
  return { title, ...(detail ? { detail } : {}) };
}

export interface Turn {
  seat: number;
  ms: number;
  key: string;
}

export function liveModel(hand: HandRecord, state: GameState, scene: Scene, turn: Turn | null): LiveTableModel {
  const { show, unit, chipUnit } = scale(hand);
  const count = hand.seats.length;
  const positions = seatPositions(count, hand.button);
  // Heads-up the button gets the first card, as the small blind.
  const firstDealt = count === 2 ? hand.button : hand.button + 1;
  const bets = scene.seats.reduce((sum, s) => sum + s.bet, 0);
  const winners = scene.seats.flatMap((s, seat) => (s.won > 0 ? [seat] : []));
  const used = new Set(winners.filter((seat) => scene.seats[seat].value !== undefined).flatMap((seat) => winningCards(state.players[seat].hole, scene.board)));
  const move = (seat: number, amount: number): ChipMove => ({ seatId: hand.seats[seat].id, amount: show(amount) });
  const lastAction = state.events[lastActionIndex(state.events)];

  return {
    heroId: HERO_ID,
    dealerId: hand.seats[hand.button].id,
    unit,
    chipUnit,
    // Before the flop one number says it all: every blind and bet. Later the bets of this street come on top.
    pot: show(scene.street === 'preflop' ? scene.pot + bets : scene.pot),
    ...(scene.street !== 'preflop' && bets > 0 ? { totalPot: show(scene.pot + bets) } : {}),
    ...(scene.pots.length > 1 ? { pots: scene.pots.map(show) } : {}),
    board: scene.board.map(idToCard),
    boardSeen: scene.boardSeen,
    toPot: scene.collected.map(({ seat, amount }) => move(seat, amount)),
    toWinners: winners.map((seat) => move(seat, scene.seats[seat].won)),
    ...(used.size ? { usedBoard: scene.board.map((c) => used.has(c)) } : {}),
    ...(scene.paid ? { result: resultText(hand, scene) } : {}),
    seats: hand.seats.map((player, seat) => {
      const s = scene.seats[seat];
      const { hole } = state.players[seat];
      const hero = seat === HERO_SEAT;
      const winner = s.won > 0;
      const live: LiveSeat = { dealt: (seat - firstDealt + count) % count };
      if (hero || s.revealed) live.cards = cardsOf(hole);
      else if (!s.folded) live.cards = 'down';
      else if (s.last === lastAction) live.cards = 'out';
      if (s.value !== undefined) live.hand = HAND_RANK_NAMES[handCategory(s.value)];
      if (winner) live.winner = true;
      if (winner && used.size) live.used = [used.has(hole[0]), used.has(hole[1])];
      if (turn?.seat === seat) live.timer = { ms: turn.ms, key: turn.key };
      const aggressive = s.last && (s.last.action === 'bet' || s.last.action === 'raise');
      return {
        id: player.id,
        ...tagOf(player),
        label: positions[seat],
        stack: show(s.stack),
        bet: show(s.bet),
        folded: s.folded,
        ...(s.last ? { action: actionLabel(s.last, hand), ...(s.last.action === 'fold' ? {} : { actionTone: aggressive ? ('aggressive' as const) : ('passive' as const) }) } : {}),
        active: turn?.seat === seat,
        live,
      };
    }),
  };
}

/** Between hands without one to show: only who sits there, and their chips. */
export function emptyModel(session: PlaySession, m: Money): LiveTableModel {
  const { show, unit, chipUnit } = scale(m);
  const seats = session.seats.filter((s, i) => s.stack > 0 || i === HERO_SEAT);
  return {
    heroId: HERO_ID,
    dealerId: '',
    unit,
    chipUnit,
    pot: 0,
    board: [],
    toPot: [],
    toWinners: [],
    seats: seats.map((seat) => ({ id: seat.id, ...tagOf(seat), label: '', stack: show(seat.stack), bet: 0, folded: false, live: { dealt: 0 } })),
  };
}
