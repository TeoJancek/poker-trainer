/** The sounds of a hand: one for each thing the table shows, and only the ending when the rest was skipped. */
import { useEffect, useRef } from 'react';
import { sound } from '../../sound';
import { actionSound } from '../../sound/useSounds';
import { HERO_SEAT } from '../../play/types';
import { nextBeat } from './scene';
import type { PlayTable } from './usePlayHand';

export function usePlaySounds({ hand, state, shown, heroTurn }: PlayTable, coach: boolean): void {
  const seen = useRef<{ id: string; shown: number } | null>(null);
  const handId = hand?.id;

  useEffect(() => {
    const before = seen.current;
    if (!handId || !state) return;
    seen.current = { id: handId, shown };
    if (before?.id !== handId) {
      if (shown > 0) return; // opened in the middle of a hand
      for (const delayMs of [0, 90, 180, 270]) sound.play('deal', { delayMs });
      return;
    }
    if (shown <= before.shown) return;
    const { events } = state;
    const skipped = shown > nextBeat(events, before.shown);
    for (const event of events.slice(before.shown, shown)) {
      if (event.type === 'win') {
        const heroWins = (state.result?.winnings[HERO_SEAT] ?? 0) > 0;
        sound.play(heroWins ? 'win' : 'chip', { delayMs: 200 });
        break;
      }
      if (skipped) continue;
      if (event.type === 'action') sound.play(actionSound(event.action));
      if (event.type === 'street') event.cards.forEach((_, i) => sound.play('flip', { delayMs: 260 + i * 90 }));
    }
  }, [handId, state, shown]);

  // "Your turn", after the cards that came just before it.
  const asked = useRef('');
  const key = heroTurn ? `${handId}:${hand?.actions}` : '';
  useEffect(() => {
    if (!key || asked.current === key) return;
    asked.current = key;
    sound.play('turn', { delayMs: state?.events[shown - 1]?.type === 'street' ? 520 : 0 });
  }, [key, state, shown]);

  // Only a mistake makes a sound: a jingle after every good decision would be noise.
  const mistakes = coach ? (hand?.decisions.filter((d) => d.grade.result === 'mistake').length ?? 0) : 0;
  const heard = useRef({ id: handId, mistakes });
  useEffect(() => {
    if (heard.current.id === handId && mistakes > heard.current.mistakes) sound.play('mistake', { delayMs: 170 });
    heard.current = { id: handId, mistakes };
  }, [handId, mistakes]);
}
