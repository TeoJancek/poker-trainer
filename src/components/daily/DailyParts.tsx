/** Pieces of the Daily Drill screen: what a hand targets, the run's make-up, the hand-by-hand recap. */
import type { DeckItem, DeckRun } from '../../coach/types';
import { getSpot } from '../../poker/spots';
import { Badge, HandChip, ResultPill, ReviewIcon, TargetIcon, BoltIcon, type IconComponent, type Tone } from '../../design';

/** Chip text for the hand on screen: "Review card", "Leak: Suited kings · BB defense", "Weak spot: BTN vs CO". */
export function originLabel(item: DeckItem): string {
  if (item.origin === 'review') return 'Review card';
  if (item.origin === 'leak') return `Leak: ${item.target ?? 'your top leak'}`;
  if (!item.target || item.target === 'Warm-up') return 'Warm-up';
  return `Weak spot: ${item.target}`;
}

export interface RunPart {
  key: string;
  label: string;
  count: number;
  icon: IconComponent;
  tone: Tone;
}

/** What the run is made of, in order: review cards, then each leak / weak spot / warm-up. */
export function runParts(run: DeckRun): RunPart[] {
  const parts = new Map<string, RunPart>();
  for (const item of run.items) {
    const key = item.origin === 'review' ? 'review' : `${item.origin}:${item.target ?? ''}`;
    const existing = parts.get(key);
    if (existing) {
      existing.count++;
      continue;
    }
    const label = item.origin === 'review' ? 'Review cards' : item.origin === 'leak' ? (item.target ?? 'Your top leak') : (item.target ?? 'Warm-up');
    const icon = item.origin === 'review' ? ReviewIcon : item.origin === 'leak' ? TargetIcon : BoltIcon;
    const tone: Tone = item.origin === 'review' ? 'info' : item.origin === 'leak' ? 'warning' : 'mint';
    parts.set(key, { key, label, count: 1, icon, tone });
  }
  return [...parts.values()];
}

/** "10 hands · 4 review cards · 6 from your leaks". */
export function runComposition(run: DeckRun): string {
  const review = run.items.filter((i) => i.origin === 'review').length;
  const leak = run.items.filter((i) => i.origin === 'leak').length;
  const weak = run.items.filter((i) => i.origin === 'weak' && i.target && i.target !== 'Warm-up').length;
  const warm = run.items.length - review - leak - weak;
  const bits = [`${run.items.length} hands`];
  if (review) bits.push(`${review} review ${review === 1 ? 'card' : 'cards'}`);
  if (leak) bits.push(`${leak} from your leaks`);
  if (weak) bits.push(`${weak} from your weak spots`);
  if (warm) bits.push(`${warm} warm-up`);
  return bits.join(' · ');
}

/** The drill's make-up as a compact list. */
export function RunPartsList({ run }: { run: DeckRun }) {
  return (
    <ul className="space-y-2">
      {runParts(run).map((p) => {
        const Icon = p.icon;
        return (
          <li key={p.key} className="flex min-h-11 items-center gap-3 rounded-tile bg-surface-2/70 px-3 py-2">
            <Icon width={18} height={18} className={p.tone === 'info' ? 'text-info' : p.tone === 'warning' ? 'text-warning' : 'text-mint'} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{p.label}</span>
            <Badge size="sm" tone="neutral">
              {p.count} {p.count === 1 ? 'hand' : 'hands'}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** Hand-by-hand results of a finished run. */
export function RunRecap({ run, fourColor }: { run: DeckRun; fourColor?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {run.items.map((item, i) => {
        const answer = run.answers[i];
        const spot = getSpot(item.spotId);
        return (
          <li key={`${item.spotId}-${item.hand}-${i}`} className="flex min-h-14 items-center gap-3 py-2">
            <span className="num w-5 shrink-0 text-right text-caption text-faint">{i + 1}</span>
            <HandChip hand={item.hand} size="sm" fourColor={fourColor} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-ink">{spot?.title ?? item.spotId}</span>
              <span className="block truncate text-caption text-faint">
                {item.origin === 'weak' ? (item.target && item.target !== 'Warm-up' ? 'Weak spot' : 'Warm-up') : originLabel(item)}
              </span>
            </span>
            {answer ? <ResultPill result={answer.result} size="sm" /> : <span className="text-caption text-faint">—</span>}
          </li>
        );
      })}
    </ol>
  );
}
