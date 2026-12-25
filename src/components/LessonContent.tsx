/** Rendering helpers for lessons: rich text (paragraphs, bullets, **bold**) and the diagrams. */
import { Fragment, type ReactNode } from 'react';
import type { LessonVisual } from '../learn/lessons';
import { SUITS, cardToString, handAt, isRank, parseHandClass, type Card } from '../poker/cards';
import { getRange } from '../poker/ranges';
import {
  ALL_IN,
  bbRaiseVsLimpSize,
  cold4BetSize,
  describeAction,
  formatBb,
  fourBetSize,
  getSpot,
  isoRaiseSize,
  openSize,
  squeezeSize,
  threeBetSize,
} from '../poker/spots';
import { readBoard } from '../postflop/reading';
import { BET_FRACTIONS, cardToId } from '../postflop/scenario';
import { useSettings } from '../state/store';
import { PlayingCard } from './PlayingCard';
import { PokerTable } from './PokerTable';
import { RangeGrid, RangeLegend } from './RangeGrid';
import { cx } from './theme';

/** "a **b** c" → ["a ", <strong>b</strong>, " c"] */
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-ink">
        {part}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Blank line = new paragraph, "- " = bullet, **bold** = key term. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  text.split(/\n\s*\n/).forEach((block, b) => {
    let bullets: string[] = [];
    let para: string[] = [];
    const flush = () => {
      if (para.length) {
        blocks.push(<p key={`${b}p${blocks.length}`}>{inline(para.join(' '))}</p>);
        para = [];
      }
      if (bullets.length) {
        blocks.push(
          <ul key={`${b}u${blocks.length}`} className="space-y-1.5 pl-1">
            {bullets.map((item, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-mint" aria-hidden />
                <span>{inline(item)}</span>
              </li>
            ))}
          </ul>,
        );
        bullets = [];
      }
    };
    for (const raw of block.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('- ')) {
        if (para.length) flush();
        bullets.push(line.slice(2));
      } else {
        if (bullets.length) flush();
        para.push(line);
      }
    }
    flush();
  });
  return <div className={cx('space-y-3.5 text-[15.5px] leading-[1.65] text-ink/85', className)}>{blocks}</div>;
}

// ───────────────────────────── Diagrams ─────────────────────────────

const ANATOMY = {
  pair: {
    color: '#2b7d61',
    label: 'Pairs',
    detail: '13 hands · 6 combos each',
  },
  suited: {
    color: '#2d5f94',
    label: 'Suited',
    detail: '78 hands · 4 combos each',
  },
  offsuit: {
    color: '#3b4440',
    label: 'Offsuit',
    detail: '78 hands · 12 combos each',
  },
} as const;

/** The 13×13 grid coloured by hand type (pairs / suited / offsuit). */
export function GridAnatomy() {
  const cells = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      const hand = handAt(row, col);
      const { pair, suited } = parseHandClass(hand);
      const kind = pair ? 'pair' : suited ? 'suited' : 'offsuit';
      cells.push(
        <div
          key={hand}
          className="flex aspect-square items-center justify-center rounded-[3px] text-[clamp(6px,3cqw,12px)] font-semibold leading-none text-white/90 sm:rounded-[5px]"
          style={{ background: ANATOMY[kind].color }}
        >
          {hand}
        </div>,
      );
    }
  }
  return (
    <div>
      <div
        className="@container grid select-none grid-cols-13 gap-[2px] sm:gap-[3px]"
        role="img"
        aria-label="Hand grid: pairs on the diagonal, suited hands above it, offsuit hands below it"
      >
        {cells}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-caption text-muted">
        {Object.values(ANATOMY).map((a) => (
          <span key={a.label} className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[3px]" style={{ background: a.color }} />
            <b className="font-semibold text-ink">{a.label}</b> {a.detail}
          </span>
        ))}
      </div>
    </div>
  );
}

const bb = (n: number) => `${formatBb(n)}bb`;

/** The sizes used by the trainer, computed from the same functions that build the spots. */
const SIZE_ROWS: { action: string; rule: string; example: string }[] = [
  {
    action: 'Open',
    rule: `${bb(openSize('BTN'))} (${bb(openSize('SB'))} from the SB)`,
    example: `BTN opens ${bb(openSize('BTN'))}`,
  },
  {
    action: '3-bet',
    rule: '3x in position · 10bb from the blinds',
    example: `BTN vs CO: ${bb(threeBetSize('CO', 'BTN'))}`,
  },
  {
    action: '4-bet',
    rule: '~2.2x in position · ~2.5x out of position',
    example: `CO vs BTN 3-bet: ${bb(fourBetSize('CO', 'BTN'))}`,
  },
  { action: '5-bet', rule: 'All-in', example: bb(ALL_IN) },
  {
    action: 'Iso-raise',
    rule: '3.5bb + 1bb per extra limper (+1bb from the SB)',
    example: `BTN vs 2 limpers: ${bb(isoRaiseSize('BTN', 2))}`,
  },
  {
    action: 'BB raise vs limps',
    rule: '4bb + 1bb per extra limper',
    example: `vs 1 limper: ${bb(bbRaiseVsLimpSize(1))}`,
  },
  {
    action: 'Squeeze',
    rule: 'Normal 3-bet + one open per caller',
    example: `BTN vs open + call: ${bb(squeezeSize('CO', 'BTN', 1))}`,
  },
  {
    action: 'Cold 4-bet',
    rule: '~2.5x the 3-bet in position · ~2.8x out of position',
    example: `BB vs BTN 3-bet: ${bb(cold4BetSize('CO', 'BTN', 'BB'))}`,
  },
];

export function SizesTable() {
  const raiseTo = bbRaiseVsLimpSize(1);
  return (
    <div className="space-y-3">
      <RaiseToExample to={raiseTo} posted={1} />
      <div className="overflow-hidden rounded-tile border border-line">
        <table className="w-full text-left text-sm">
          <thead className="eyebrow bg-surface-2 text-muted">
            <tr>
              <th className="w-24 px-3 py-2.5 font-semibold sm:w-auto">Action</th>
              <th className="px-3 py-2.5 font-semibold">Size</th>
              <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Example</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {SIZE_ROWS.map((r) => (
              <tr key={r.action} className="align-top">
                <td className="px-3 py-2.5 font-semibold sm:whitespace-nowrap">{r.action}</td>
                <td className="px-3 py-2.5 text-ink/85">
                  {r.rule}
                  <div className="mt-0.5 text-caption text-muted sm:hidden">{r.example}</div>
                </td>
                <td className="hidden px-3 py-2.5 whitespace-nowrap text-muted sm:table-cell">{r.example}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** "Raise to 4bb" = the 1bb already posted + the 3bb you add, one block per big blind. */
function RaiseToExample({ to, posted }: { to: number; posted: number }) {
  return (
    <div className="rounded-tile border border-line bg-surface-2 p-3.5">
      <div className="text-heading">
        Raise to {bb(to)} <span className="font-medium text-muted">(adds {bb(to - posted)})</span>
      </div>
      <p className="mt-0.5 text-caption text-muted">You’re in the big blind and one player limps.</p>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {Array.from({ length: to }, (_, i) => (
          <span key={i} className={cx('h-3 flex-1 rounded-full', i < posted ? 'bg-info' : 'bg-act-raise')} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-info" aria-hidden="true" /> {bb(posted)} blind, already in
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-act-raise" aria-hidden="true" /> {bb(to - posted)} you add
        </span>
      </div>
    </div>
  );
}

/** "Ah7c2d" → cards (lesson content is checked by a test, so bad codes simply don't show). */
export function boardCards(codes: string): Card[] {
  return (codes.match(/../g) ?? [])
    .map(([rank, suit]) => ({ rank, suit }))
    .filter((c): c is Card => isRank(c.rank) && (SUITS as readonly string[]).includes(c.suit));
}

/** Example flops and turns, each with its texture in words. */
function BoardExamples({ boards }: { boards: string[] }) {
  const { fourColorDeck } = useSettings();
  return (
    <ul className="divide-y divide-line-subtle">
      {boards.map((codes) => {
        const cards = boardCards(codes);
        const texture = readBoard(cards.map(cardToId));
        return (
          <li key={codes} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
            <span className="flex shrink-0 gap-1.5 [--card-w:42px]">
              {cards.map((card) => (
                <PlayingCard key={cardToString(card)} card={card} size="md" fourColor={fourColorDeck} animate={false} />
              ))}
            </span>
            <span className="min-w-[110px] flex-1 text-sm font-semibold text-ink">{texture.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

const POT_ODDS_ROWS = (
  [
    ['b33', 'A third of the pot'],
    ['b50', 'Half the pot'],
    ['b75', 'Three quarters'],
    ['b100', 'Full pot'],
  ] as const
).map(([choice, label]) => {
  const bet = BET_FRACTIONS[choice] ?? 0;
  return { label, percent: Math.round((bet / (1 + 2 * bet)) * 100) };
});

/** Equity needed to call each bet size. */
function PotOddsChart() {
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <span className="eyebrow text-muted">They bet</span>
        <span className="eyebrow text-muted">You need</span>
      </div>
      <dl className="space-y-3">
        {POT_ODDS_ROWS.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5">
            <dt className="text-sm font-semibold">{r.label}</dt>
            <dd className="num text-lg leading-none font-bold text-mint">{r.percent}%</dd>
            {/* Bars share one scale: the full width is 50% equity. */}
            <div aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-mint" style={{ width: `${r.percent * 2}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 rounded-tile bg-surface-2 px-3.5 py-2.5 text-center text-sm text-ink/90">
        Call ÷ (pot + their bet + your call) = <b className="font-semibold text-ink">equity needed</b>
      </p>
    </div>
  );
}

function Figure({ caption, children }: { caption?: string; children: ReactNode }) {
  return (
    <figure className="ds-card ds-card-pad-md animate-fade-in">
      {children}
      {caption && <figcaption className="mt-3 text-caption text-muted">{caption}</figcaption>}
    </figure>
  );
}

export function LessonVisualView({ visual }: { visual: LessonVisual }) {
  switch (visual.kind) {
    case 'table': {
      const spot = getSpot(visual.spotId);
      if (!spot) return null;
      return (
        <Figure caption={visual.caption}>
          <div className="[--table-max-h:34vh]">
            <PokerTable spot={spot} />
          </div>
          <p className="mt-1 text-center text-caption font-semibold text-muted">{describeAction(spot)}</p>
        </Figure>
      );
    }
    case 'grid': {
      const spots = visual.spotIds.map(getSpot).filter((s) => s !== undefined);
      const kinds = (i: number) => spots[i].actions.map((a) => a.kind).join();
      const sameLegend = spots.every((_, i) => kinds(i) === kinds(0));
      return (
        <Figure caption={visual.caption}>
          <div className={cx('grid gap-4', spots.length > 1 && 'sm:grid-cols-2 lg:grid-cols-1')}>
            {spots.map((spot) => (
              <div key={spot.id}>
                <div className="eyebrow mb-2 text-muted">{spot.title}</div>
                <RangeGrid range={getRange(spot.id)} />
                {!sameLegend && <RangeLegend spot={spot} className="mt-3" />}
              </div>
            ))}
          </div>
          {sameLegend && spots[0] && <RangeLegend spot={spots[0]} className="mt-3" />}
        </Figure>
      );
    }
    case 'anatomy':
      return (
        <Figure caption={visual.caption}>
          <GridAnatomy />
        </Figure>
      );
    case 'sizes':
      return (
        <Figure caption={visual.caption}>
          <SizesTable />
        </Figure>
      );
    case 'boards':
      return (
        <Figure caption={visual.caption}>
          <BoardExamples boards={visual.boards} />
        </Figure>
      );
    case 'potOdds':
      return (
        <Figure caption={visual.caption}>
          <PotOddsChart />
        </Figure>
      );
  }
}
