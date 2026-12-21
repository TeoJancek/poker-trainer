/** Rendering helpers for lessons: rich text (paragraphs, bullets, **bold**) and the diagrams. */
import { Fragment, type ReactNode } from 'react';
import type { LessonVisual } from '../learn/lessons';
import { handAt, parseHandClass } from '../poker/cards';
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
  return (
    <div className="overflow-hidden rounded-tile border border-line">
      <table className="w-full text-left text-sm">
        <thead className="eyebrow bg-surface-2 text-muted">
          <tr>
            <th className="px-3 py-2.5 font-semibold">Action</th>
            <th className="px-3 py-2.5 font-semibold">Size</th>
            <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Example</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {SIZE_ROWS.map((r) => (
            <tr key={r.action} className="align-top">
              <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{r.action}</td>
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
  }
}
