/** Web Worker around brain.ts, so thinking never blocks the table. Talks only to client.ts. */
import type { GameAction } from '../engine/types';
import { botMove, gradeMove } from './brain';
import type { HandRecord, LiveGrade } from './types';

export type PlayRequest = { id: number; hand: HandRecord; grade?: number };
export type PlayResponse = { id: number; answer?: GameAction | LiveGrade; error?: string };

self.addEventListener('message', (event: MessageEvent<PlayRequest>) => {
  const { id, hand, grade } = event.data;
  let response: PlayResponse;
  try {
    response = { id, answer: grade === undefined ? botMove(hand) : gradeMove(hand, grade) };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
