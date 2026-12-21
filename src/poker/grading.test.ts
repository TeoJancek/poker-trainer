import { describe, expect, it } from 'vitest';
import { frequencyText, grade } from './grading';
import { getSpot } from './spots';
import type { ActionFrequencies } from './ranges';

const spot = getSpot('vsOpen:BTN:CO')!;
const f = (raise: number, call: number): ActionFrequencies => ({ raise, call, fold: 100 - raise - call, allin: 0, check: 0 });

describe('grading', () => {
  it('0% → mistake', () => {
    expect(grade(spot, f(100, 0), 'fold')).toBe('mistake');
    expect(grade(spot, f(0, 0), 'call')).toBe('mistake');
  });
  it('highest-frequency action → correct', () => {
    expect(grade(spot, f(100, 0), 'raise')).toBe('correct');
    expect(grade(spot, f(40, 35), 'raise')).toBe('correct');
  });
  it('≥ 50% → correct, even when tied', () => {
    expect(grade(spot, f(50, 50), 'call')).toBe('correct');
    expect(grade(spot, f(50, 0), 'fold')).toBe('correct');
  });
  it('played sometimes but not the main action → mixed', () => {
    expect(grade(spot, f(25, 75), 'raise')).toBe('mixed');
    expect(grade(spot, f(40, 35), 'call')).toBe('mixed');
  });
  it('formats frequencies', () => {
    expect(frequencyText(spot, f(70, 0))).toBe('3-bet 70% / Fold 30%');
  });
});
