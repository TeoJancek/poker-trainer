import { describe, expect, it } from 'vitest';
import { ALL_HANDS } from '../poker/cards';
import { handGroup, handsInGroup } from './handGroups';
import { HAND_GROUPS } from './types';

describe('hand groups', () => {
  it('puts every hand class in exactly one group', () => {
    const total = HAND_GROUPS.reduce((n, g) => n + handsInGroup(g).length, 0);
    expect(total).toBe(ALL_HANDS.length);
  });

  it('classifies the boundaries', () => {
    expect(['22', '66'].map(handGroup)).toEqual(['pairSmall', 'pairSmall']);
    expect(['77', 'TT'].map(handGroup)).toEqual(['pairMedium', 'pairMedium']);
    expect(['JJ', 'AA'].map(handGroup)).toEqual(['pairBig', 'pairBig']);
    expect(['A2s', 'AKs'].map(handGroup)).toEqual(['suitedAce', 'suitedAce']);
    expect(['K2s', 'QJs'].map(handGroup)).toEqual(['suitedKingQueen', 'suitedKingQueen']);
    expect(['JTs', 'J8s', '32s', '96s'].map(handGroup)).toEqual(Array(4).fill('suitedConnector'));
    expect(['J7s', '72s'].map(handGroup)).toEqual(['junk', 'junk']);
    expect(['AKo', 'ATo', 'KTo', 'JTo'].map(handGroup)).toEqual(Array(4).fill('offsuitBroadway'));
    expect(['A9o', 'A2o'].map(handGroup)).toEqual(['offsuitAce', 'offsuitAce']);
    expect(['K9o', 'T9o', '72o'].map(handGroup)).toEqual(['junk', 'junk', 'junk']);
  });
});
