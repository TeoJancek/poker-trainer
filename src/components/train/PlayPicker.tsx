import { useState } from 'react';
import { Badge, Card, ListIcon, ListRow, SectionHeader, StatTile, type Tone } from '../../design';
import { BOT_STYLES, BOT_STYLE_INFO, type BotStyle } from '../../bots/types';
import { HANDS_PER_LEVEL, MIN_HANDS_FOR_RATE, SNG_STACK, cashStats, cashResult, sngStats } from '../../play/session';
import type { PlayGame } from '../../play/types';
import { href, openHref } from '../../router';
import { startPlay, updateSettings, useAppData } from '../../state/store';
import { playHref } from '../../train/train';
import { ChipsIcon, TrophyIcon } from '../icons';
import { OptionCard } from '../OptionCard';
import { OptionGroup } from '../OptionGroup';
import { PLAY_LABELS, openPlaySessions, playSessionOf } from '../play/sessions';
import { PlayOptions } from '../play/PlayOptions';
import { GiveUpSheet } from '../play/TableSheets';
import { formatAmount } from '../table/describe';
import { ResumeList, StartBar } from './parts';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatAmount(Math.abs(n))}`;
const toneOf = (n: number | null) => (!n ? undefined : n > 0 ? ('success' as const) : ('danger' as const));

/** Like the tags on the seats. */
const STYLE_TONE: Record<BotStyle, Tone> = { nit: 'info', tag: 'mint', lag: 'danger', station: 'warning' };

/** The Play section of the Train hub: cash game or Sit & Go. */
export function PlayPicker() {
  const data = useAppData();
  const { train } = data.settings;
  const { cash, sng, cashLog, sngLog, hands } = data.play;
  const game = train.play;
  const [replacing, setReplacing] = useState(false);

  const running = playSessionOf(data, game);
  const cashTotals = cashStats(cash ? [...cashLog, cashResult(cash, 0)] : cashLog);
  const sngTotals = sngStats(sngLog);

  const start = () => {
    startPlay(game);
    openHref(playHref(game));
  };
  const startOver = () => (game === 'sng' && sng && !sng.place && sng.hands > 0 ? setReplacing(true) : start());

  const footers: Record<PlayGame, string> = {
    cash: cashTotals.hands ? `${signed(cashTotals.net)}bb in ${cashTotals.hands.toLocaleString('en-US')} hands` : 'Not played yet',
    sng: sngTotals.played ? `${sngTotals.cashed} of ${sngTotals.played} in the money` : 'Not played yet',
  };

  return (
    <>
      <ResumeList sessions={openPlaySessions(data)} hrefFor={(key) => playHref(key as PlayGame)} label="Tables in progress" />

      <section aria-labelledby="train-game">
        <SectionHeader id="train-game" title="Game" subtitle="Six at the table: you and five bots." />
        <OptionGroup label="Game" className="grid gap-2.5 sm:grid-cols-2">
          {(['cash', 'sng'] as const).map((id) => (
            <OptionCard
              key={id}
              title={PLAY_LABELS[id]}
              description={
                id === 'cash'
                  ? '100bb each, fixed blinds. Rebuy as often as you like and leave when you want.'
                  : `${SNG_STACK.toLocaleString('en-US')} chips, blinds up every ${HANDS_PER_LEVEL} hands. Play until one is left; the top 2 get paid.`
              }
              icon={id === 'cash' ? ChipsIcon : TrophyIcon}
              selected={game === id}
              onSelect={() => updateSettings({ train: { ...train, play: id } })}
              footer={<span className="mt-auto pt-2.5 text-caption tabular text-faint">{footers[id]}</span>}
            />
          ))}
        </OptionGroup>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="train-table">
          <SectionHeader id="train-table" title="At the table" />
          <Card>
            <PlayOptions />
          </Card>
        </section>

        <section aria-labelledby="train-bots">
          <SectionHeader id="train-bots" title="Who you’ll meet" />
          <Card padding="sm">
            <ul className="divide-y divide-line-subtle">
              {BOT_STYLES.map((style) => {
                const { tag, label, description } = BOT_STYLE_INFO[style];
                return (
                  <li key={style} className="flex items-start gap-3 px-1.5 py-2.5 first:pt-1 last:pb-1">
                    <span className="flex w-16 shrink-0 justify-start pt-0.5">
                      <Badge size="sm" tone={STYLE_TONE[style]}>
                        {tag}
                      </Badge>
                    </span>
                    <span className="min-w-0 text-caption text-muted">
                      {label !== tag && <span className="font-semibold text-ink">{label}. </span>}
                      {description}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      </div>

      <section aria-labelledby="train-results">
        <SectionHeader id="train-results" title="Your results" subtitle="Play money. Bad luck evens out over thousands of hands, so watch your decisions first." />
        <div className="grid gap-4 lg:grid-cols-2">
          <Results
            title={PLAY_LABELS.cash}
            tiles={[
              ['Hands', cashTotals.hands.toLocaleString('en-US')],
              ['bb won', cashTotals.hands ? signed(cashTotals.net) : '—', toneOf(cashTotals.net)],
              ['bb/100', cashTotals.per100 === null || cashTotals.hands < MIN_HANDS_FOR_RATE ? '—' : signed(Math.round(cashTotals.per100 * 10) / 10), toneOf(cashTotals.hands < MIN_HANDS_FOR_RATE ? null : cashTotals.per100)],
            ]}
          />
          <Results
            title={PLAY_LABELS.sng}
            tiles={[
              ['Played', sngTotals.played],
              ['Wins', sngTotals.wins],
              ['In the money', sngTotals.cashed],
              ['Average place', sngTotals.averagePlace === null ? '—' : formatAmount(sngTotals.averagePlace)],
            ]}
          />
        </div>
        {hands.length > 0 && (
          <Card padding="sm" className="mt-4">
            <ListRow icon={ListIcon} title="Hand review" subtitle={`Your last ${hands.length === 1 ? 'hand' : `${hands.length} hands`}, step by step, with grades`} href={href('/hands')} />
          </Card>
        )}
      </section>

      <StartBar
        title={PLAY_LABELS[game]}
        detail={game === 'cash' ? '6-max, 100bb, play money' : '6 players, top 2 paid, play money'}
        resume={running ? { session: running, href: playHref(game) } : undefined}
        onStart={running ? startOver : start}
      />
      {replacing && (
        <GiveUpSheet
          hands={sng?.hands ?? 0}
          confirm="Start a new one"
          onClose={() => setReplacing(false)}
          onConfirm={() => {
            setReplacing(false);
            start();
          }}
        />
      )}
    </>
  );
}

type Tile = [label: string, value: string | number, tone?: 'success' | 'danger'];

function Results({ title, tiles }: { title: string; tiles: Tile[] }) {
  return (
    <div>
      <h3 className="mb-2 text-heading text-ink">{title}</h3>
      <div className={tiles.length === 4 ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4' : 'grid grid-cols-3 gap-2.5'}>
        {tiles.map(([label, value, tone]) => (
          <StatTile key={label} label={label} value={value} tone={tone} size="sm" className="px-3!" />
        ))}
      </div>
    </div>
  );
}
