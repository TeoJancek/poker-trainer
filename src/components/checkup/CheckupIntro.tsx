/** Checkup intro: pick the length and scope, see the last result, start. */
import { useState, type ReactNode } from 'react';
import { CHECKUP_LENGTH, type CheckupKind, type CheckupScope } from '../../coach/types';
import { useToday } from '../../coach/useToday';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  Badge,
  Button,
  Card,
  CheckIcon,
  ClipboardIcon,
  ClockIcon,
  EyeOffIcon,
  IconBadge,
  PageHeader,
  ProgressRing,
  SectionHeader,
  SegmentedControl,
  TargetIcon,
  cx,
  stagger,
  type IconComponent,
} from '../../design';
import { DEFAULT_DEPTH, type Depth } from '../../poker/sizes';
import { CORE_SPOT_TYPES, SPOT_TYPE_LABELS, spotTypesAt } from '../../poker/spots';
import { href } from '../../router';
import { startCheckup, useAppData } from '../../state/store';
import { StackPicker } from '../StackPicker';
import { agoText, depthText, formatDate, KIND_LABEL, LEAK_STATE_TONE, leakState, leakSummary } from '../report/format';

const LENGTHS: { kind: CheckupKind; title: string; minutes: number; note: ReactNode }[] = [
  { kind: 'full', title: 'Full', minutes: 10, note: 'The most reliable report' },
  {
    kind: 'quick',
    title: 'Quick',
    minutes: 5,
    note: (
      <span className="inline-flex items-center gap-1 text-warning">
        <AlertCircleIcon width={14} height={14} strokeWidth={2.2} className="shrink-0" />
        Less reliable report
      </span>
    ),
  },
];

const STEPS: { icon: IconComponent; title: string; text: string }[] = [
  { icon: EyeOffIcon, title: 'No feedback during the test', text: 'You won’t see answers, colours or rating changes — so nothing teaches you mid-test.' },
  { icon: TargetIcon, title: 'Play it like a real hand', text: 'Go with your gut. Close spots and range edges are dealt on purpose; trivial hands are skipped.' },
  { icon: ClipboardIcon, title: 'Get your coach’s report', text: 'Your leaks ranked by how much they cost, your strengths, and a “Fix it” drill for each leak.' },
];

export function CheckupIntro() {
  const data = useAppData();
  const today = useToday();
  const [kind, setKind] = useState<CheckupKind>('full');
  const [scope, setScope] = useState<CheckupScope>('core');
  const [stack, setStack] = useState<Depth>(DEFAULT_DEPTH);
  const deep = stack === DEFAULT_DEPTH;
  const last = data.reports[data.reports.length - 1];
  const hands = CHECKUP_LENGTH[kind];

  const start = () => {
    startCheckup(kind, deep ? scope : 'all', stack);
    window.scrollTo(0, 0);
  };

  return (
    <div className="pb-6">
      <PageHeader eyebrow="Coach" title="Checkup" subtitle={`${hands} hands, no answers until the end — find your real leaks.`} backHref={href('/')} backLabel="Home" />

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-5">
        <Card padding="lg" className="animate-slide-up space-y-6">
          <fieldset>
            <legend className="eyebrow mb-3 text-muted">Length</legend>
            <div role="radiogroup" aria-label="Checkup length" className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {LENGTHS.map((l) => {
                const on = kind === l.kind;
                return (
                  <button
                    key={l.kind}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setKind(l.kind)}
                    className={cx(
                      'relative flex min-h-[7.5rem] flex-col items-start rounded-tile border p-3.5 text-left transition-[border-color,background-color,scale] duration-150 ease-snappy active:scale-[0.98] sm:p-4',
                      on ? 'border-mint/70 bg-mint-soft shadow-[inset_0_0_0_1px_var(--color-mint)]' : 'border-line bg-surface-2 can-hover:hover:border-line-strong',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        'absolute top-3 right-3 flex size-5 items-center justify-center rounded-full border transition-colors duration-150',
                        on ? 'border-mint bg-mint text-mint-ink' : 'border-line-strong',
                      )}
                    >
                      {on && <CheckIcon width={13} height={13} strokeWidth={3} />}
                    </span>
                    <span className="text-heading text-ink">{l.title}</span>
                    <span className="num mt-1 text-[1.75rem] leading-none font-bold text-ink">
                      {CHECKUP_LENGTH[l.kind]}
                      <span className="ml-1 text-caption font-semibold text-muted">hands</span>
                    </span>
                    <span className="mt-auto flex flex-col gap-0.5 pt-3 text-caption text-muted">
                      <span className="inline-flex items-center gap-1 tabular">
                        <ClockIcon width={14} height={14} className="shrink-0 text-faint" />~{l.minutes} min
                      </span>
                      <span>{l.note}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="eyebrow mb-3 text-muted">Stack</legend>
            <StackPicker value={stack} onChange={setStack} />
          </fieldset>

          <fieldset>
            <legend className="eyebrow mb-3 text-muted">Spots</legend>
            {deep && (
              <SegmentedControl
                label="Spot types"
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'core', label: 'Core spots' },
                  { value: 'all', label: 'All spot types' },
                ]}
              />
            )}
            <p className={cx('text-caption text-muted', deep && 'mt-2.5')}>
              {!deep
                ? `${spotTypesAt(stack).map((t) => SPOT_TYPE_LABELS[t]).join(' · ')}: every spot with ${stack}bb.`
                : scope === 'core'
                ? `${CORE_SPOT_TYPES.map((t) => SPOT_TYPE_LABELS[t]).join(' · ')} — the spots that come up most.`
                : 'Every spot type, including limpers, squeezes and 4-bets. Each type gets fewer hands.'}
            </p>
          </fieldset>

          <div className="space-y-2.5">
            <Button variant="primary" size="lg" fullWidth onClick={start} trailingIcon={<ArrowRightIcon strokeWidth={2.4} />} className="h-auto min-h-14 py-3 whitespace-normal">
              Start {kind === 'full' ? 'full' : 'quick'} checkup · {hands} hands
            </Button>
            <p className="text-center text-caption text-faint">Pause any time — every answer is saved.</p>
          </div>
        </Card>

        <div className="space-y-4">
          {last && (
            <Card href={href('/report', { id: last.id })} className="animate-slide-up" style={stagger(1, 60)} aria-label={`Last checkup: ${last.score}%, view report`}>
              <div className="flex items-center gap-4">
                <ProgressRing value={last.score} size={60} stroke={6} tone="auto" label="Last checkup score" animate={false}>
                  <span className="num text-[1.0625rem] font-bold">{last.score}</span>
                </ProgressRing>
                <div className="min-w-0 flex-1">
                  <div className="eyebrow text-faint">Last checkup · {agoText(last.date, today)}</div>
                  <div className="mt-1 truncate text-[0.9375rem] font-semibold text-ink">
                    {formatDate(last.date, today)} · {last.score}% score
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge size="sm">{KIND_LABEL[last.kind]}{depthText(last)}</Badge>
                    <Badge size="sm" tone={LEAK_STATE_TONE[leakState(last)]}>
                      {leakSummary(last)}
                    </Badge>
                  </div>
                </div>
                <ArrowRightIcon width={18} height={18} className="shrink-0 text-faint" />
              </div>
            </Card>
          )}

          <Card className="animate-slide-up" style={stagger(last ? 2 : 1, 60)}>
            <SectionHeader title="How it works" />
            <ol className="space-y-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <IconBadge icon={s.icon} tone={i === 2 ? 'mint' : 'neutral'} size="md" />
                  <div className="min-w-0 pt-0.5">
                    <div className="text-[0.9375rem] font-semibold text-ink">{s.title}</div>
                    <p className="mt-0.5 text-caption text-muted">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
