/** The tables in progress, as the Train hub and Home show them. */
import { CASH_BIG_BLIND, blindLevel, cashNet } from '../../play/session';
import { PLAY_GAMES, type PlayGame } from '../../play/types';
import type { AppData } from '../../state/types';
import { signed } from './text';

export const PLAY_LABELS: Record<PlayGame, string> = { cash: 'Cash game', sng: 'Sit & Go' };

export interface OpenTable {
  snapshot: { key: PlayGame };
  label: string;
  hands: number;
  /** "12 hands · +8.5bb", "Level 2 · 5 players left" */
  detail: string;
}

/** Null when there is none; a Sit & Go that has been decided isn't in progress any more. */
export function playSessionOf(data: AppData, game: PlayGame): OpenTable | null {
  const session = data.play[game];
  if (!session || (session.game === 'sng' && session.place)) return null;
  const { hands } = session;
  const played = `${hands} ${hands === 1 ? 'hand' : 'hands'}`;
  const detail =
    session.game === 'cash'
      ? `${played} · ${signed(cashNet(session), { game, bigBlind: CASH_BIG_BLIND })}`
      : `Level ${blindLevel(hands).level} · ${session.seats.filter((s) => s.stack > 0).length} players left`;
  return { snapshot: { key: game }, label: PLAY_LABELS[game], hands, detail: hands || session.game === 'sng' ? detail : 'Your first hand is waiting' };
}

/** The one played last first. */
export const openPlaySessions = (data: AppData): OpenTable[] =>
  [...PLAY_GAMES]
    .sort((a, b) => (data.play[b]?.updatedAt ?? 0) - (data.play[a]?.updatedAt ?? 0))
    .map((game) => playSessionOf(data, game))
    .filter((s) => s !== null);
