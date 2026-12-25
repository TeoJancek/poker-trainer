/** Who sits at the table. */
import { BOT_STYLES, type BotStyle } from '../bots/types';
import type { RandomFn } from '../poker/cards';
import type { PlaySeat } from './types';

export const BOT_NAMES = ['Ava', 'Bruno', 'Cleo', 'Dex', 'Elif', 'Finn', 'Gita', 'Hugo', 'Iris', 'Jonas', 'Kira', 'Leo', 'Maya', 'Nico', 'Olga', 'Pavel', 'Quinn', 'Rosa', 'Sami', 'Tess', 'Umar', 'Vera', 'Wade', 'Yuki', 'Zoe'] as const;

function shuffled<T>(list: readonly T[], random: RandomFn): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const bot = (name: string, style: BotStyle, stack: number): PlaySeat => ({ id: name.toLowerCase(), name, style, stack });

/** Every style at least once, plus random extras. */
export function newBots(count: number, stack: number, random: RandomFn): PlaySeat[] {
  const extra = Array.from({ length: Math.max(0, count - BOT_STYLES.length) }, () => BOT_STYLES[Math.floor(random() * BOT_STYLES.length)]);
  const styles = shuffled([...BOT_STYLES, ...extra], random);
  const names = shuffled(BOT_NAMES, random);
  return Array.from({ length: count }, (_, i) => bot(names[i], styles[i], stack));
}

/** Somebody new for an empty seat, of a style the table is short of. */
export function replacementBot(seats: readonly PlaySeat[], leaving: PlaySeat, stack: number, random: RandomFn): PlaySeat {
  const stay = seats.filter((s) => s.id !== leaving.id);
  const names = BOT_NAMES.filter((n) => !seats.some((s) => s.name === n));
  const missing = BOT_STYLES.filter((style) => !stay.some((s) => s.style === style));
  const styles = missing.length ? missing : BOT_STYLES;
  return bot(names[Math.floor(random() * names.length)], styles[Math.floor(random() * styles.length)], stack);
}
