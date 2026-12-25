import { describe, expect, it } from 'vitest';
import type { CardId } from '../engine/types';
import { readBoard, readHand } from './reading';
import type { PostflopGroup } from './types';

const RANKS = '23456789TJQKA';
const cards = (text: string): CardId[] => (text.match(/../g) ?? []).map((c) => RANKS.indexOf(c[0]) * 4 + 'shdc'.indexOf(c[1]));
const read = (hole: string, board: string) => readHand(cards(hole) as [CardId, CardId], cards(board));

describe('readHand', () => {
  const CASES: [string, string, PostflopGroup, string][] = [
    // What lies on the board doesn't count.
    ['As5d', 'KhKd7c', 'air', 'Ace high'],
    ['8s8d', 'KhKd7c', 'weakPair', 'Pocket eights, below top pair'],
    ['As7d', 'KhKd7c', 'weakPair', 'Second pair'],
    ['AsKs', '7h7dKc', 'topPair', 'Top pair, top kicker'],
    ['Ks5s', 'KhKd7c', 'monster', 'Trips, kings'],
    ['QsQd', '7h7d2c', 'overpair', 'Overpair, pocket queens'],
    ['AsQd', '7h7d7c2s', 'air', 'Ace high'],
    ['8s8d', 'KhKdQcQs3h', 'air', 'Pocket eights, beaten by the board'],
    ['8s8d', 'KhKdQcQsAh', 'air', 'Playing the board'],
    ['7s4s', 'KhKd7c4d', 'weakPair', 'Second pair'],
    ['3s2d', '5h6h7c8d9s', 'air', 'Playing the board'],
    ['3h2d', 'AhKhQh8h7h', 'air', 'Playing the board'],
    // Pairs
    ['AsQd', 'QhTc4s', 'topPair', 'Top pair, top kicker'],
    ['QsJd', 'QhTc4s', 'topPair', 'Top pair, good kicker'],
    ['Qs5d', 'QhTc4s', 'topPair', 'Top pair, weak kicker'],
    ['AsTd', 'QhTc4s', 'weakPair', 'Second pair'],
    ['As4d', 'QhTc4h', 'weakPair', 'Bottom pair'],
    ['3s3d', 'QhTc4h', 'weakPair', 'Underpair, pocket threes'],
    ['KsKd', 'QhTc4h', 'overpair', 'Overpair, pocket kings'],
    // Two pair or better
    ['QsTd', 'QhTc4h', 'monster', 'Top two pair'],
    ['Ts4d', 'QhTc4h', 'monster', 'Two pair'],
    ['4s4d', 'QhTc4h', 'monster', 'Set of fours'],
    ['5s4d', '8h7c6h', 'monster', 'Straight'],
    ['Ah5h', 'Kh9h2h', 'monster', 'Nut flush'],
    ['6h5h', 'Kh9h2h', 'monster', 'Flush'],
    ['KsKd', 'Kh9h9c', 'monster', 'Full house'],
    // Four to a flush or straight: strong hands shrink
    ['9s9d', '9hKhTh2h', 'topPair', 'Set of nines, four to a flush on board'],
    ['3h2c', 'KhJh8h7h', 'topPair', 'Low flush'],
    ['Ah2c', 'KhJh8h7h', 'monster', 'Nut flush'],
    // Draws
    ['Ah5h', 'Kh9h2c', 'strongDraw', 'Nut flush draw'],
    ['7h6h', 'Kh9h2c', 'strongDraw', 'Flush draw'],
    ['JsTd', 'Qh9c2s', 'strongDraw', 'Open-ended straight draw'],
    ['JsTd', 'AhKc2s', 'weakDraw', 'Gutshot'],
    ['Js9d', 'KhTc7s', 'strongDraw', 'Double gutshot'],
    ['AsKd', 'QhTc2s', 'weakDraw', 'Gutshot with two overcards'],
    ['AsKd', 'Qh7c2s', 'air', 'Ace high'],
    ['KsQd', 'Jh7c2s', 'air', 'Two overcards'],
    ['Th9h', 'Kh9c2h', 'strongDraw', 'Second pair and flush draw'],
    ['AhKs', 'Kh9h2h', 'topPair', 'Top pair, top kicker and nut flush draw'],
    ['4h4s', 'Kh9h2h', 'weakPair', 'Pocket fours, below top pair and small flush draw'],
    // No draws on the river
    ['Ah5h', 'Kh9h2cJs3d', 'air', 'Ace high'],
  ];
  it.each(CASES)('%s on %s is %s (%s)', (hole, board, group, label) => {
    expect(read(hole, board)).toMatchObject({ group, label });
  });

  it('counts outs', () => {
    expect(read('Ah5h', 'Kh9h2c')).toMatchObject({ outs: 9, flushDraw: true, straightDraw: 'none' });
    expect(read('JsTd', 'Qh9c2s')).toMatchObject({ outs: 8, flushDraw: false, straightDraw: 'open' });
    expect(read('JsTd', 'AhKc2s')).toMatchObject({ outs: 4, straightDraw: 'gutshot' });
    expect(read('JhTh', 'Qh9h2s')).toMatchObject({ outs: 15 });
    expect(read('Ah5h', 'Kh9h2cJs3d')).toMatchObject({ outs: 0, flushDraw: false, straightDraw: 'none' });
    expect(read('5s4d', '8h7c6h')).toMatchObject({ outs: 0 });
  });

  it('knows the wheel', () => {
    expect(read('As4d', '2h3c9s')).toMatchObject({ straightDraw: 'gutshot', outs: 4 });
    expect(read('5s4d', 'Ah2c3s').label).toBe('Straight');
  });
});

describe('readBoard', () => {
  const texture = (board: string) => readBoard(cards(board));
  it('grades wetness', () => {
    expect(texture('Kh7c2d')).toMatchObject({ wetness: 'dry', suits: 'rainbow', paired: false, connected: false, label: 'Dry, rainbow, king-high' });
    expect(texture('Ah7h2d').wetness).toBe('dry');
    expect(texture('JhTc4d').wetness).toBe('medium');
    expect(texture('JhTh4d').wetness).toBe('wet');
    expect(texture('9h8h7d')).toMatchObject({ wetness: 'wet', suits: 'twoTone', connected: true });
    expect(texture('Kh8h3h')).toMatchObject({ suits: 'monotone' });
    expect(texture('7h7c2d')).toMatchObject({ wetness: 'dry', paired: true });
  });
  it('looks at what is possible on the river', () => {
    expect(texture('Kh8h3h2c7d').suits).toBe('monotone');
    expect(texture('Kh8h3c2c7d').suits).toBe('rainbow');
  });
});
