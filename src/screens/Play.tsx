/**
 * #/play?game=cash|sng: the table against bots. Opens the session in progress, or starts one. Going back
 * keeps it; leaving the table ends it.
 */
import { useEffect, useRef, useState } from 'react';
import { useFocusMode } from '../components/focus';
import { PlayRoom } from '../components/play/PlayRoom';
import { CashEnd } from '../components/play/SessionEnd';
import { PLAY_GAMES, type CashResult, type PlayGame } from '../play/types';
import { openHref, useRoute } from '../router';
import { getAppData, leavePlay, startPlay, useAppData } from '../state/store';
import { hubHref } from '../train/train';

const isGame = (game: string | null): game is PlayGame => (PLAY_GAMES as readonly (string | null)[]).includes(game);

export function PlayScreen() {
  const { path, params } = useRoute();
  const game = params.get('game');
  const known = isGame(game);
  useEffect(() => {
    if (path === '/play' && !known) window.location.replace(hubHref('play'));
  }, [path, known]);
  return known ? <Play key={game} game={game} /> : null;
}

function Play({ game }: { game: PlayGame }) {
  const session = useAppData().play[game];
  /** Set once hero has left: the cash result, or null when there is nothing to show. */
  const [left, setLeft] = useState<CashResult | null>();
  const opened = useRef(false);

  useEffect(() => {
    if (left !== undefined || getAppData().play[game]) {
      opened.current = true;
      return;
    }
    // Opened without a session: sit down. If it disappears later, another tab left the table.
    if (opened.current) openHref(hubHref('play'));
    else startPlay(game);
    opened.current = true;
  }, [game, session, left]);

  const leave = () => {
    const id = session?.id;
    leavePlay(game);
    const result = getAppData().play.cashLog.find((r) => r.id === id);
    setLeft(result ?? null);
    if (!result) openHref(hubHref('play'));
  };
  const again = () => {
    startPlay(game);
    setLeft(undefined);
  };

  useFocusMode(left === undefined);
  if (left) return <CashEnd result={left} onAgain={again} />;
  if (!session || left === null) return <div className="min-h-[60dvh]" aria-busy="true" />;
  return <PlayRoom key={session.id} session={session} onLeave={leave} onAgain={again} />;
}
