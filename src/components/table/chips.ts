/** Which chips to draw for an amount: a picture of the bet, not exact change. */

export const CHIP_VALUES = [100, 25, 5, 1, 0.5] as const;
export type ChipValue = (typeof CHIP_VALUES)[number];

export const MAX_STACK = 5;

/** Up to `maxStacks` small stacks (bottom chip first, biggest chips first). Rounded to 0.5; any bet shows at least one chip. */
export function chipStacks(amount: number, maxStacks: 1 | 2 = 2): ChipValue[][] {
  if (!(amount > 0)) return [];
  let rest = Math.max(1, Math.round(amount * 2)) / 2;
  const chips: ChipValue[] = [];
  for (const value of CHIP_VALUES) {
    while (rest >= value && chips.length < MAX_STACK * maxStacks) {
      chips.push(value);
      rest -= value;
    }
  }
  if (chips.length <= MAX_STACK) return [chips];
  // Split where the colour changes, as close to the middle as possible, so stacks look sorted.
  const middle = chips.length / 2;
  let split = Math.ceil(middle);
  let best = Infinity;
  for (let i = chips.length - MAX_STACK; i <= MAX_STACK; i++) {
    const distance = Math.abs(i - middle);
    if (chips[i] !== chips[i - 1] && distance < best) {
      best = distance;
      split = i;
    }
  }
  return [chips.slice(0, split), chips.slice(split)];
}
