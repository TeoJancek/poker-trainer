import { sound } from '../sound';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Result } from '../poker/grading';
import { cx } from '../components/theme';
import { usePrefersReducedMotion } from './motion';

// ─── Celebration ─────────────────────────────────────────────────────────────

const CONFETTI_COLORS = ['#3ee6a8', '#22d394', '#f3b33d', '#ffffff', '#5ea8ff', '#ff9f2e'];

/** Small deterministic PRNG so pieces look random but render the same in StrictMode. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One-shot celebration for completion screens (~1.1s), purely decorative (aria-hidden, no pointer events).
 * Place inside a `relative` container: <div className="relative"><Celebration /> …</div>
 * Re-run by changing `playKey`. With reduced motion it shows only a soft static glow (variant glow)
 * or nothing (confetti).
 */
export function Celebration({
  variant = 'confetti',
  playKey = 0,
  pieces = 26,
  duration = 1100,
  className,
}: {
  variant?: 'confetti' | 'glow';
  playKey?: number | string;
  pieces?: number;
  duration?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    setPlaying(true);
    sound.play('celebrate');
    const t = window.setTimeout(() => setPlaying(false), duration + 400);
    return () => window.clearTimeout(t);
  }, [playKey, duration]);

  const bits = useMemo(() => {
    const rnd = mulberry32(String(playKey).length * 7919 + Number(playKey || 1) * 104729);
    return Array.from({ length: pieces }, (_, i) => {
      const angle = (i / pieces) * Math.PI * 2 + rnd() * 0.5;
      const dist = 90 + rnd() * 120;
      return {
        left: 50 + (rnd() - 0.5) * 16,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist * 0.7 + 80 + rnd() * 60,
        r: (rnd() - 0.5) * 720,
        w: 5 + rnd() * 5,
        h: 8 + rnd() * 6,
        round: rnd() > 0.7,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        delay: rnd() * 120,
        dur: duration * (0.75 + rnd() * 0.35),
      };
    });
  }, [pieces, playKey, duration]);

  if (reduced) {
    if (variant !== 'glow') return null;
    return (
      <div aria-hidden="true" className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)}>
        <div className="absolute top-1/3 left-1/2 size-64 -translate-1/2 rounded-full bg-mint/15 blur-3xl" />
      </div>
    );
  }
  if (!playing) return null;

  return (
    <div aria-hidden="true" className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)} key={playKey}>
      <div className="absolute top-[30%] left-1/2 -mt-32 -ml-32 size-64 animate-glow-burst rounded-full bg-[radial-gradient(circle,rgb(62_230_168/0.45),transparent_65%)]" />
      {variant === 'confetti' &&
        bits.map((b, i) => (
          <span
            key={i}
            className="absolute top-[30%] block animate-confetti"
            style={
              {
                left: `${b.left}%`,
                width: b.w,
                height: b.round ? b.w : b.h,
                borderRadius: b.round ? '50%' : 2,
                background: b.color,
                animationDelay: `${b.delay}ms`,
                '--confetti-x': `${b.x}px`,
                '--confetti-y': `${b.y}px`,
                '--confetti-r': `${b.r}deg`,
                '--confetti-dur': `${b.dur}ms`,
              } as CSSProperties
            }
          />
        ))}
    </div>
  );
}

// ─── Result feedback ("haptic-like") ─────────────────────────────────────────

const RESULT_ANIMATION: Record<Result, string> = {
  correct: 'animate-correct',
  mixed: 'animate-mixed',
  mistake: 'animate-wrong',
};

/** The animation class for a result (for elements you style yourself). */
export const resultAnimationClass = (result: Result | null | undefined): string => (result ? RESULT_ANIMATION[result] : '');

/**
 * Wrap the thing the user just answered on (the action bar, a card, a quiz option).
 * Each time `trigger` changes while `result` is set, it plays once: a green pulse for correct,
 * a small nudge for mixed, a subtle shake for a mistake — without remounting the children.
 * Purely visual: still show a ResultPill / text label for the result itself.
 *
 * <ResultFeedback result={answer?.result} trigger={handIndex}>…</ResultFeedback>
 */
export function ResultFeedback({
  result,
  trigger,
  className,
  children,
}: {
  result: Result | null | undefined;
  trigger: unknown;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !result) return;
    const cls = RESULT_ANIMATION[result];
    const all = Object.values(RESULT_ANIMATION);
    el.classList.remove(...all);
    void el.offsetWidth; // restart the animation
    el.classList.add(cls);
    // Children's own animations bubble up too — only react to ours.
    const done = (e: AnimationEvent) => {
      if (e.target === el) el.classList.remove(cls);
    };
    el.addEventListener('animationend', done);
    return () => el.removeEventListener('animationend', done);
  }, [result, trigger]);
  return (
    <div ref={ref} className={cx('rounded-[inherit]', className)}>
      {children}
    </div>
  );
}
