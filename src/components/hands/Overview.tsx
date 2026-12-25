/** The review's first page: what cost you most, how the session went, and every hand. */
import { useMemo, useState } from 'react';
import type { LocalDate } from '../../coach/types';
import { Card, SectionHeader } from '../../design/Card';
import { BarChart } from '../../design/charts/BarChart';
import { LineChart } from '../../design/charts/LineChart';
import { Chip, SegmentedControl } from '../../design/Controls';
import { EmptyState, ListRow } from '../../design/Layout';
import { ProgressRing } from '../../design/Progress';
import { MIN_HANDS_FOR_RATE, SNG_STACK } from '../../play/session';
import { HERO_SEAT, type HandRecord, type PlayData } from '../../play/types';
import { CheckCircleIcon, CheckIcon, ChevronDownIcon, ChipsIcon, SearchIcon, TrophyIcon } from '../icons';
import { plural } from '../report/format';
import { Sheet } from '../Sheet';
import { formatAmount } from '../table/describe';
import { accuracyTone, cx } from '../theme';
import { GradeMark, GradePill } from './DecisionCard';
import { HandList } from './HandList';
import { MiniCards } from './MiniCards';
import {
  GAME_LABELS,
  biggestMistakes,
  gradeAccuracy,
  gradeTotal,
  handsInScope,
  handsInView,
  placeText,
  resultLine,
  sessionsOf,
  stackLine,
  streetAccuracy,
  summarize,
  whenText,
  type GradedDecision,
  type HandFilter,
  type HandsSummary,
  type SessionInfo,
} from './handStats';
import { REPLAY_STREET_LABELS, actionText, replayOf, signedBb, stepOfAction } from './replay';
import { handHref } from './Replayer';

const GAME_ICONS = { cash: ChipsIcon, sng: TrophyIcon } as const;

export interface OverviewProps {
  play: PlayData;
  filter: HandFilter;
  onFilter: (filter: HandFilter) => void;
  /** The filters as link parameters. */
  params: Record<string, string>;
  today: LocalDate;
  fourColor: boolean;
}

export function Overview({ play, filter, onFilter, params, today, fourColor }: OverviewProps) {
  const scope = useMemo(() => handsInScope(play.hands, filter), [play.hands, filter]);
  const hands = useMemo(() => handsInView(scope, filter.view).reverse(), [scope, filter.view]);
  const summary = useMemo(() => summarize(scope, play), [scope, play]);
  const biggest = useMemo(() => biggestMistakes(scope), [scope]);
  const sessions = useMemo(() => sessionsOf(play.hands), [play.hands]);
  const single = filter.session === 'all' ? undefined : sessions.find((s) => s.id === scope[0]?.sessionId);

  return (
    <>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SessionPicker sessions={sessions} filter={filter} current={single} today={today} onFilter={onFilter} />
        <SegmentedControl
          label="Game"
          size="sm"
          value={filter.game}
          // A session belongs to one game: another game starts again at its latest session.
          onChange={(game) => onFilter({ ...filter, game, session: filter.session === 'all' ? 'all' : 'latest' })}
          options={[
            { value: 'all', label: 'All games' },
            { value: 'cash', label: 'Cash' },
            { value: 'sng', label: 'Sit & Go' },
          ]}
          className="sm:max-w-80"
        />
      </div>

      {scope.length === 0 ? (
        <Card className="mt-4">
          <EmptyState icon={SearchIcon} tone="neutral" title="No saved hands here" text="Only your last 200 hands are kept. Pick another session or game." />
        </Card>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:gap-5">
            <BiggestMistakes list={biggest} graded={gradeTotal(summary.grades)} params={params} fourColor={fourColor} />
            <div className="flex flex-col gap-4 lg:gap-5">
              <SummaryCard summary={summary} session={single} />
              <StreetChart summary={summary} />
            </div>
          </div>
          <ProgressLine scope={scope} isSng={single?.game === 'sng'} />

          <section className="mt-8" aria-labelledby="hand-list">
            <SectionHeader id="hand-list" variant="heading" title="Hands" subtitle={`${plural(hands.length, 'hand')}, newest first`} />
            <div role="group" aria-label="Show" className="mb-3 flex flex-wrap gap-2">
              <Chip selected={filter.view === 'all'} onClick={() => onFilter({ ...filter, view: 'all' })}>
                All hands
              </Chip>
              <Chip selected={filter.view === 'mistakes'} onClick={() => onFilter({ ...filter, view: 'mistakes' })}>
                With mistakes
              </Chip>
              <Chip selected={filter.view === 'big'} onClick={() => onFilter({ ...filter, view: 'big' })}>
                Big pots
              </Chip>
            </div>
            {hands.length ? (
              <HandList hands={hands} sessions={sessions} params={params} today={today} fourColor={fourColor} />
            ) : (
              <Card>
                {filter.view === 'mistakes' ? (
                  <EmptyState compact icon={CheckCircleIcon} tone="success" title="No mistakes here" text="The coach found no clear mistakes in these hands." />
                ) : (
                  <EmptyState compact icon={ChipsIcon} tone="neutral" title="No big pots here" text="Pots of 20bb or more that you put chips in show up here." />
                )}
              </Card>
            )}
          </section>
        </>
      )}
    </>
  );
}

// ───────────── Session ─────────────

function SessionPicker({ sessions, filter, current, today, onFilter }: { sessions: SessionInfo[]; filter: HandFilter; current?: SessionInfo; today: LocalDate; onFilter: (f: HandFilter) => void }) {
  const [open, setOpen] = useState(false);
  const inGame = sessions.filter((s) => filter.game === 'all' || s.game === filter.game);
  const pick = (session: string) => {
    onFilter({ ...filter, session });
    setOpen(false);
  };
  const Icon = current ? GAME_ICONS[current.game] : ChipsIcon;
  const title = filter.session === 'all' ? 'All sessions' : current ? `${GAME_LABELS[current.game]}, ${whenText(current.ts, today)}` : 'Session not saved';
  const label = filter.session === 'all' ? `${plural(inGame.length, 'session')}` : current && current.id === inGame[0]?.id ? 'Latest session' : 'Session';
  const picked = <CheckIcon width={18} height={18} strokeWidth={2.4} className="text-mint" />;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex min-h-13 min-w-0 flex-1 items-center gap-3 rounded-tile border border-line bg-surface-2 px-3.5 py-1.5 text-left transition-[border-color,scale] duration-150 active:scale-[0.99] can-hover:hover:border-line-strong"
      >
        <Icon width={20} height={20} className="shrink-0 text-mint" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] leading-tight font-semibold text-faint">{label}</span>
          <span className="block truncate text-[0.9375rem] leading-snug font-semibold text-ink">{title}</span>
        </span>
        <ChevronDownIcon width={18} height={18} strokeWidth={2.2} className="shrink-0 text-muted" />
      </button>
      {open && (
        <Sheet title="Choose a session" onClose={() => setOpen(false)}>
          <ul className="-mx-2">
            <li>
              <ListRow icon={ChipsIcon} title="All sessions" subtitle={`The last ${plural(inGame.reduce((sum, s) => sum + s.count, 0), 'hand')}`} onClick={() => pick('all')} chevron={false} trailing={filter.session === 'all' && picked} />
            </li>
            {inGame.map((s, i) => (
              <li key={s.id}>
                <ListRow
                  icon={GAME_ICONS[s.game]}
                  iconTone="neutral"
                  title={`${GAME_LABELS[s.game]}, ${whenText(s.ts, today)}`}
                  subtitle={`${plural(s.count, 'hand')}${i === 0 ? ', latest session' : ''}`}
                  onClick={() => pick(i === 0 ? 'latest' : s.id)}
                  chevron={false}
                  trailing={filter.session !== 'all' && s.id === current?.id && picked}
                />
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

// ───────────── Biggest mistakes ─────────────

function MistakeRow({ item: { hand, decision }, params, fourColor }: { item: GradedDecision; params: Record<string, string>; fourColor: boolean }) {
  const replay = replayOf(hand)!;
  const action = replay.steps[stepOfAction(replay, decision.index)].action;
  if (!action) return null;
  const { best, cost, result } = decision.grade;
  return (
    <a href={handHref(hand, params, decision.index + 1)} className="group flex items-center gap-3 rounded-tile px-2.5 py-2.5 transition-[background-color,scale] duration-150 active:scale-[0.99] active:bg-surface-2 can-hover:hover:bg-surface-2">
      <MiniCards size="md" cards={hand.cards.slice(0, 2)} fourColor={fourColor} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-caption text-muted">
          <GradeMark result={result} size={16} />
          <span className="truncate">
            {replay.positions[HERO_SEAT]}, {REPLAY_STREET_LABELS[decision.street].toLowerCase()}
          </span>
        </span>
        <span className="mt-0.5 block text-[0.9375rem] leading-snug font-semibold text-ink">{actionText(hand, action)}</span>
        {best && (
          <span className="block text-caption text-muted">
            Coach: <span className="font-semibold text-success">{best}</span>
          </span>
        )}
      </span>
      {cost > 0 && (
        <span className={cx('num shrink-0 text-[1.0625rem] font-bold', result === 'mistake' ? 'text-danger' : 'text-warning')}>−{formatAmount(cost)}bb</span>
      )}
    </a>
  );
}

function BiggestMistakes({ list, graded, params, fourColor }: { list: GradedDecision[]; graded: number; params: Record<string, string>; fourColor: boolean }) {
  return (
    <Card aria-labelledby="biggest" className="flex animate-slide-up flex-col">
      <h2 id="biggest" className="text-heading text-ink">
        Biggest mistakes
      </h2>
      {list.length ? (
        <>
          <ol className="-mx-2.5 mt-2 divide-y divide-line-subtle">
            {list.map((item) => (
              <li key={`${item.hand.id}:${item.decision.index}`}>
                <MistakeRow item={item} params={params} fourColor={fourColor} />
              </li>
            ))}
          </ol>
          <p className="mt-auto pt-3 text-caption text-faint">Coach advice, not solver output. Costs are estimates.</p>
        </>
      ) : (
        <EmptyState
          compact
          icon={CheckCircleIcon}
          tone={graded ? 'success' : 'neutral'}
          title={graded ? 'No big mistakes' : 'Nothing graded yet'}
          text={graded ? 'The coach found nothing that cost you much here.' : 'The coach grades your decisions while you play.'}
          className="my-auto"
        />
      )}
    </Card>
  );
}

// ───────────── Summary ─────────────

function resultTile({ cash, sngs }: HandsSummary): { value: string; hint: string; tone: string } {
  if (cash) {
    const per100 = cash.hands < MIN_HANDS_FOR_RATE ? 'Cash game' : `${signedBb(cash.per100)} per 100 hands`;
    return { value: signedBb(cash.net), hint: sngs.length ? `${per100}, cash games only` : per100, tone: cash.net > 0 ? 'text-success' : cash.net < 0 ? 'text-danger' : 'text-ink' };
  }
  if (sngs.length === 1) {
    const [{ place, prize, playing }] = sngs;
    if (!place) return { value: playing ? 'Playing' : 'Left', hint: playing ? 'Still in the tournament' : 'Not played to the end', tone: 'text-ink' };
    return { value: `${placeText(place)} place`, hint: prize ? `Prize ${formatAmount(prize)} in play money` : 'Top 2 are paid', tone: prize ? 'text-success' : 'text-ink' };
  }
  const paid = sngs.filter((s) => s.prize).length;
  return { value: `${paid} of ${sngs.length}`, hint: 'Sit & Gos in the money', tone: paid ? 'text-success' : 'text-ink' };
}

function SummaryCard({ summary, session }: { summary: HandsSummary; session?: SessionInfo }) {
  const accuracy = gradeAccuracy(summary.grades);
  const result = resultTile(summary);
  const missing = session && session.played > session.count;
  return (
    <Card tone="accent" aria-label="Summary" className="flex animate-slide-up flex-col justify-center" style={{ animationDelay: '60ms' }}>
      <div className="flex items-center gap-4 sm:gap-5">
        <ProgressRing value={accuracy ?? 0} size={112} stroke={9} tone={accuracy === null ? 'neutral' : accuracyTone(accuracy)} label="Decision accuracy" valueText={accuracy === null ? 'No decisions yet' : `${Math.round(accuracy)}%`}>
          <span className="num text-[1.75rem] leading-none font-bold">{accuracy === null ? '–' : `${Math.round(accuracy)}%`}</span>
          <span className="mt-1 text-[11.5px] font-semibold text-muted">accuracy</span>
        </ProgressRing>
        <dl className="min-w-0 flex-1 space-y-3">
          <div>
            <dt className="text-caption text-muted">Result</dt>
            <dd>
              <span className={cx('num block text-stat', result.tone)}>{result.value}</span>
              <span className="mt-0.5 block text-caption text-faint">{result.hint}</span>
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Hands</dt>
            <dd className="num text-[1.25rem] leading-tight font-bold text-ink">
              {summary.hands}
              {missing && <span className="ml-2 text-caption font-medium text-faint">saved of {session.played}</span>}
            </dd>
          </div>
        </dl>
      </div>
      <GradeSplit counts={summary.grades} />
    </Card>
  );
}

/** Good / OK / Mistake as one bar with its numbers below. */
function GradeSplit({ counts }: { counts: HandsSummary['grades'] }) {
  const total = gradeTotal(counts);
  if (!total) return null;
  const parts = [
    { result: 'correct', color: 'bg-success' },
    { result: 'mixed', color: 'bg-warning' },
    { result: 'mistake', color: 'bg-danger' },
  ] as const;
  return (
    <div className="mt-5">
      <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {parts.map(({ result, color }) => counts[result] > 0 && <span key={result} className={cx('min-w-1', color)} style={{ flexGrow: counts[result], flexBasis: 0 }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label={plural(total, 'graded decision')}>
        {parts.map(({ result }) => (
          <li key={result} className="flex items-center gap-1.5">
            <GradePill result={result} /> <b className="num text-[0.9375rem]">{counts[result]}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

const pct = (v: number) => `${Math.round(v)}%`;

function StreetChart({ summary }: { summary: HandsSummary }) {
  if (!gradeTotal(summary.grades)) return null;
  return (
    <Card aria-labelledby="by-street" className="flex-1">
      <h2 id="by-street" className="mb-3 text-heading text-ink">
        Accuracy by street
      </h2>
      <BarChart
        ariaLabel="Decision accuracy by street"
        orientation="horizontal"
        max={100}
        format={pct}
        series={[{ label: 'Accuracy' }]}
        data={streetAccuracy(summary).map((s) => ({ label: `${REPLAY_STREET_LABELS[s.street]} (${s.count})`, values: [s.accuracy] }))}
      />
      <p className="mt-2 px-1.5 text-caption text-faint">Graded decisions in brackets. OK counts half.</p>
    </Card>
  );
}

const CHIPS_DOMAIN: [number, 'auto'] = [0, 'auto'];

/** The session as a line: bb won in a cash game, chips in a Sit & Go. Nothing for one or two hands. */
function ProgressLine({ scope, isSng }: { scope: HandRecord[]; isSng: boolean }) {
  const line = useMemo(() => (isSng ? stackLine(scope) : resultLine(scope)), [isSng, scope]);
  if (line.length < 4) return null;
  return (
    <Card aria-labelledby="result-line" className="mt-4 lg:mt-5">
      <h2 id="result-line" className="mb-1 text-heading text-ink">
        {isSng ? 'Your chips' : 'Result over time'}
      </h2>
      <LineChart
        data={line}
        height={190}
        ariaLabel={isSng ? 'Your chips after each hand' : 'Your running result in big blinds'}
        valueName={isSng ? 'chips' : undefined}
        formatX={(x) => (x === 0 ? 'Start' : `Hand ${x}`)}
        formatY={(y) => (isSng ? formatAmount(y) : signedBb(y))}
        reference={{ y: isSng ? SNG_STACK : 0 }}
        yDomain={isSng ? CHIPS_DOMAIN : undefined}
        // A filled area only makes sense above zero.
        area={isSng}
        dots={false}
      />
    </Card>
  );
}
