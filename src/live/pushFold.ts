/** Short stacks: which hands go all-in or call an all-in, from the tables in pushFoldData.ts. */
import { ALL_HANDS, type HandClass } from '../poker/cards';
import { CALL_LIMITS, SHOVE_LIMITS } from './pushFoldData';

/** Up to this many big blinds the only good first moves are all-in and fold. */
export const PUSH_FOLD_BB = 15;
/** Stacks above this aren't in the tables. */
export const MAX_TABLE_BB = 20;

export type Caller = 'BB' | 'SB' | 'other';

const letter = (code: number) => (code >= 97 ? code - 71 : code - 65);
const decode = (table: string) => Float64Array.from(table, (_, i) => letter(table.charCodeAt(i)) / 2);

const shove = SHOVE_LIMITS.map(decode);
const call = CALL_LIMITS.map((row) => row.map((t) => (t ? decode(t) : null)));

const row = (behind: number) => Math.min(5, Math.max(1, behind)) - 1;

/** Per starting hand (order of ALL_HANDS): the largest stack in bb it goes all-in with, first in. 0 = never. */
export const shoveLimits = (behind: number): Float64Array => shove[row(behind)];

/** Per starting hand: the largest stack it calls the first all-in with, by how many players that all-in had to get through. */
export function callLimits(behind: number, caller: Caller): Float64Array {
  const [bb, sb, other] = call[row(behind)];
  return (caller === 'BB' ? bb : caller === 'SB' ? (sb ?? bb) : (other ?? sb ?? bb))!;
}

export const shoveLimit = (hand: HandClass, behind: number): number => shoveLimits(behind)[ALL_HANDS.indexOf(hand)];
export const callLimit = (hand: HandClass, behind: number, caller: Caller): number => callLimits(behind, caller)[ALL_HANDS.indexOf(hand)];
