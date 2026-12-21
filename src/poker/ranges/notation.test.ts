import { describe, expect, it } from 'vitest';
import { expandToken, parseRange } from './notation';

describe('range notation', () => {
  it('expands pairs', () => {
    expect(expandToken('QQ+')).toEqual(['AA', 'KK', 'QQ']);
    expect(expandToken('99-77')).toEqual(['99', '88', '77']);
    expect(expandToken('55')).toEqual(['55']);
  });

  it('expands suited and offsuit ranges', () => {
    expect(expandToken('ATs+')).toEqual(['AKs', 'AQs', 'AJs', 'ATs']);
    expect(expandToken('KJo+')).toEqual(['KQo', 'KJo']);
    expect(expandToken('A5s-A2s')).toEqual(['A5s', 'A4s', 'A3s', 'A2s']);
    expect(expandToken('AKo')).toEqual(['AKo']);
  });

  it('parses frequencies and lets later tokens override earlier ones', () => {
    const r = parseRange('A2s+, A6s:75, 22:50');
    expect(r.get('A6s')).toBe(75);
    expect(r.get('A7s')).toBe(100);
    expect(r.get('22')).toBe(50);
    expect(r.size).toBe(13);
  });

  it('rejects bad input', () => {
    expect(() => parseRange('AKx')).toThrow();
    expect(() => parseRange('KAs')).toThrow();
    expect(() => parseRange('AKs:150')).toThrow();
    expect(() => parseRange('A5s-K2s')).toThrow();
  });
});
