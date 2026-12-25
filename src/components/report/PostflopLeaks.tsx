/** The leak report's postflop section. Built live from postflop answers: it is separate from checkups. */
import { useMemo } from 'react';
import { spotTitle, postflopHand } from '../../coach/postflopDeck';
import { Badge, BoltIcon, BookIcon, Card, CheckCircleIcon, EmptyState, HandChip, InfoIcon, LinkButton, SectionHeader, SeverityPill, stagger } from '../../design';
import { getLesson } from '../../learn/lessons';
import { MIN_ANSWERS, analyzePostflopLeaks, summarizePostflop } from '../../postflop/leaks';
import type { PostflopDirection, PostflopLeak, PostflopRecord } from '../../postflop/types';
import { href } from '../../router';
import { hubHref, postflopHref } from '../../train/train';
import { plural } from './format';

const DIRECTIONS: Record<PostflopDirection, string> = {
  overFold: 'Folding too much',
  overCall: 'Calling too much',
  tooPassive: 'Too passive',
  tooAggressive: 'Too aggressive',
  wrongSize: 'Wrong size',
};

function LeakItem({ leak, index }: { leak: PostflopLeak; index: number }) {
  const lesson = getLesson(leak.lessonId);
  return (
    <Card as="article" className="flex animate-slide-up flex-col" style={stagger(index, 60)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <SeverityPill severity={leak.severity} />
        <Badge variant="outline">{DIRECTIONS[leak.direction]}</Badge>
      </div>
      <h3 className="mt-3 text-heading text-ink">{leak.title}</h3>
      <p className="mt-1.5 text-body text-muted">{leak.sentence}</p>
      {leak.examples.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {leak.examples.map((e) => (
            <HandChip key={e.scenarioId} hand={postflopHand(e.scenarioId)!.hand} tone={e.result === 'mistake' ? 'danger' : 'warning'} showLabel>
              {spotTitle(e.scenarioId)}
            </HandChip>
          ))}
        </div>
      )}
      <div className="mt-auto flex flex-col gap-1.5 pt-5">
        <LinkButton href={postflopHref(leak.drill)} variant="primary" leadingIcon={<BoltIcon />} fullWidth>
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

export function PostflopLeaks({ records }: { records: readonly PostflopRecord[] }) {
  const leaks = useMemo(() => analyzePostflopLeaks(records), [records]);
  const summary = useMemo(() => summarizePostflop(records), [records]);
  return (
    <section className="mt-8" aria-labelledby="postflop-leaks">
      <SectionHeader
        id="postflop-leaks"
        variant="heading"
        title={leaks.length ? `Postflop leaks · ${leaks.length}` : 'Postflop'}
        subtitle={
          summary.total
            ? `${Math.round(summary.accuracy)}% over ${plural(summary.total, 'hand')}. Coach advice, not solver output, so it doesn’t count towards your checkup score.`
            : 'From your postflop drills, separate from checkups.'
        }
      />
      {leaks.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
          {leaks.map((leak, i) => (
            <LeakItem key={leak.id} leak={leak} index={i} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            compact
            icon={summary.total >= MIN_ANSWERS * 3 ? CheckCircleIcon : InfoIcon}
            tone={summary.total >= MIN_ANSWERS * 3 ? 'success' : 'info'}
            title={summary.total >= MIN_ANSWERS * 3 ? 'No postflop leak stands out' : 'Not enough postflop hands yet'}
            text={`A leak needs at least ${MIN_ANSWERS} answers in the same kind of spot from the last 30 days.`}
            action={
              <LinkButton href={hubHref('postflop')} variant="secondary">
                Postflop drills
              </LinkButton>
            }
          />
        </Card>
      )}
    </section>
  );
}
