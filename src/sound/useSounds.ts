/** React wiring: app-wide setup, and the sounds of one question on the table. */
import { useEffect, useRef } from 'react';
import type { Result } from '../poker/grading';
import type { SoundName, SoundSettings } from './types';
import { sound } from './index';

const RESULT_SOUND: Record<Result, SoundName> = { correct: 'correct', mixed: 'ok', mistake: 'mistake' };
/** The result follows the action sound instead of covering it. */
const RESULT_DELAY_MS = 170;

/** Mount once. Buttons and links tap softly, except those inside [data-sound="own"] (they play an action sound). */
export function useAppSound(settings: SoundSettings): void {
  useEffect(() => sound.configure(settings), [settings]);
  useEffect(() => sound.install(), []);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('button, a[href], [role="switch"], [role="radio"], summary') && !target.closest('[data-sound="own"]')) sound.play('tap');
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
}

/** Deals when `dealKey` changes, then the action and (unless undefined) its result. Silent for a question that opens already answered. */
export function useQuestionSounds({ dealKey, action, result, newBoardCards = 0 }: { dealKey: string | number; action: SoundName | null; result?: Result; newBoardCards?: number }): void {
  const answeredKey = useRef<string | number | null>(null);
  const resultKey = useRef<string | number | null>(null);
  const answered = action !== null;

  useEffect(() => {
    if (answered) {
      answeredKey.current = resultKey.current = dealKey;
      return;
    }
    sound.play('deal');
    sound.play('deal', { delayMs: 70 });
    for (let i = 0; i < newBoardCards; i++) sound.play('flip', { delayMs: 200 + i * 80 });
    // Only a new deal makes these sounds, not answering it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealKey]);

  useEffect(() => {
    if (action === null || answeredKey.current === dealKey) return;
    answeredKey.current = dealKey;
    sound.play(action);
  }, [action, dealKey]);

  useEffect(() => {
    if (!result || resultKey.current === dealKey) return;
    resultKey.current = dealKey;
    sound.play(RESULT_SOUND[result], { delayMs: RESULT_DELAY_MS });
  }, [result, dealKey]);
}

/** The sound of an action: fold, check, or chips going in. */
export const actionSound = (action: string): SoundName => (action === 'fold' || action === 'check' ? action : 'chip');
