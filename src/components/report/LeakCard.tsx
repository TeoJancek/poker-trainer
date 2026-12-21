/** One leak in the report: severity, what's wrong in plain English, where in the grid, examples, Fix it. */
import { handsInGroup, HAND_GROUP_LABELS } from '../../coach/handGroups';
import { DIRECTION_LABELS } from '../../coach/meta';
import type { Leak, LeakExample } from '../../coach/types';
import { getLesson } from '../../learn/lessons';
import {
  Badge,
  BoltIcon,
  BookIcon,
  Card,
  HandChip,
  LinkButton,
  MiniHandGrid,
  ProgressBar,
  SEVERITY_META,
  SeverityPill,
  stagger,
  type Tone,
} from '../../design';
import { drillToParams } from '../../poker/drill';
import { getSpot } from '../../poker/spots';
import { href } from '../../router';

/** "vs CO · Fold" — the example's spot (short) and what you did. */
function exampleCaption(e: LeakExample): string {
  const spot = getSpot(e.spotId);
  if (!spot) return e.action;
  const did = spot.actions.find((a) => a.kind === e.action)?.label ?? e.action;
  const where = spot.villain ? `${spot.hero} vs ${spot.villain}` : spot.hero;
  return `${where} · ${did}`;
}

function AccuracyRow({ label, value, tone }: { label: string; value: number; tone: Tone }) {
  return (
    <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_2.75rem] items-center gap-3">
      <span className="truncate text-caption text-muted">{label}</span>
      <ProgressBar value={value} tone={tone} minVisible={2} label={`${label} accuracy`} />
      <span className="num text-right text-[0.9375rem] font-bold text-ink">{Math.round(value)}%</span>
    </div>
  );
}

export function LeakCard({ leak, overall, index, onExample }: { leak: Leak; overall: number; index: number; onExample: (e: LeakExample) => void }) {
  const meta = SEVERITY_META[leak.severity];
  const group = leak.filter.handGroup;
  const exampleHands = leak.examples.map((e) => e.hand);
  const highlight = group ? handsInGroup(group) : exampleHands;
  const lesson = leak.lessonId ? getLesson(leak.lessonId) : undefined;
  const titleId = `leak-${index}`;
  const gap = Math.round(leak.gap);

  return (
    <Card as="article" aria-labelledby={titleId} className="flex animate-slide-up flex-col" style={stagger(index, 60)}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityPill severity={leak.severity} />
            {/* A mixed leak has no majority direction — its sentence says "You misplay …", so no direction badge. */}
            <Badge variant="outline" size="md" title={leak.mixed ? 'No single direction holds most of the misses' : undefined}>
              {leak.mixed ? 'Mixed' : DIRECTION_LABELS[leak.direction].label}
            </Badge>
          </div>
          <h3 id={titleId} className="mt-3 text-heading text-ink">
            {leak.title}
          </h3>
          <p className="mt-1.5 text-body text-muted">{leak.sentence}</p>
        </div>
        <figure className="w-[5.5rem] shrink-0 sm:w-28">
          <MiniHandGrid highlight={highlight} emphasis={exampleHands} tone={meta.tone} labels={false} label={group ? HAND_GROUP_LABELS[group].label : 'the hands you missed'} />
          <figcaption className="mt-1.5 text-center text-[0.6875rem] leading-tight text-faint">{group ? HAND_GROUP_LABELS[group].range : 'Hands missed'}</figcaption>
        </figure>
      </div>

      <div className="mt-4 space-y-2 rounded-tile bg-surface-2 px-3.5 py-3">
        <AccuracyRow label="Here" value={leak.accuracy} tone={meta.tone} />
        <AccuracyRow label="Overall" value={overall} tone="neutral" />
        <p className="num pt-0.5 text-caption text-faint">
          {gap} pts below your overall level (checkup + training)
          <span className="block">{Math.round(leak.hands)} hands · mixed answers count ½</span>
        </p>
      </div>

      {leak.examples.length > 0 && (
        <div className="mt-4">
          <div className="eyebrow mb-2 text-faint">Hands you missed</div>
          <div className="flex flex-wrap gap-2">
            {leak.examples.map((e) => (
              <HandChip
                key={`${e.spotId}|${e.hand}`}
                hand={e.hand}
                tone={e.result === 'mistake' ? 'danger' : 'warning'}
                showLabel
                onClick={() => onExample(e)}
              >
                {exampleCaption(e)}
              </HandChip>
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-1.5 pt-5">
        <LinkButton href={href('/train', drillToParams(leak.drill))} variant="primary" leadingIcon={<BoltIcon />} fullWidth>
          Fix it
        </LinkButton>
        {lesson && (
          <LinkButton href={href('/learn', { lesson: lesson.id, from: 'coach' })} variant="ghost" size="sm" leadingIcon={<BookIcon />} fullWidth className="h-auto min-h-10 min-w-0 py-2 whitespace-normal text-muted">
            <span className="min-w-0 text-left">Lesson: {lesson.title}</span>
          </LinkButton>
        )}
      </div>
    </Card>
  );
}
