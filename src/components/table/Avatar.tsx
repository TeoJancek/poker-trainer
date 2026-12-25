/** Drawn faces for the bots: the name decides the colours, the hair and what they wear, so a player always looks the same. */
import { useId, type ReactNode } from 'react';
import { seedFrom, seededRng } from '../../postflop/random';
import { SUIT_PATH } from '../PlayingCard';

const SKIN = ['#f6d3b3', '#e9b48c', '#c98d62', '#9c6640', '#6f4529'];
const HAIR = ['#1d1a1c', '#3b2417', '#7a4a21', '#c78b3c', '#8d8f96', '#a83f2a'];
/** Hats, one for each hair colour. */
const CLOTH = ['#20262b', '#2f6bd8', '#f3efe4', '#d9483b', '#7a3fd0', '#1f8f63'];
/** [light, dark] of the background, and the shirt. Kept away from the greens of the table. */
const COLORS: [string, string, string][] = [
  ['#5b8def', '#27418a', '#dfe8ff'],
  ['#b07cf0', '#57318f', '#2a1a44'],
  ['#f08a5d', '#94401f', '#33190e'],
  ['#f2b84b', '#94651a', '#fff3d6'],
  ['#ec6f8b', '#8a2b46', '#3d1420'],
  ['#4fc3d9', '#1b6478', '#0d2f39'],
  ['#9aa7b8', '#4a5667', '#1f262f'],
];

/** Behind the head / in front of it. Head: centred on 50,46, 34 wide. */
const HAIRCUTS: ((hair: string, cloth: string) => { back?: ReactNode; front: ReactNode })[] = [
  // Short and neat
  (c) => ({ front: <path d="M31 45c-3-20 8-28 20-28s22 8 18 28c-2-8-5-12-9-14-8 4-19 4-24 1-3 3-4 7-5 13Z" fill={c} /> }),
  // Bob
  (c) => ({ back: <path d="M27 66V42c0-17 11-25 23-25s23 8 23 25v24c-7 4-39 4-46 0Z" fill={c} />, front: <path d="M32 42c2-9 8-14 18-14s17 5 18 14c1-14-6-22-18-22s-19 8-18 22Z" fill={c} /> }),
  // Curls
  (c) => ({ front: <g fill={c}>{[[33, 36, 8], [40, 26, 8.5], [51, 22, 9], [61, 27, 8.5], [67, 37, 7.5], [31, 45, 5], [69, 46, 5]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g> }),
  // Swept to the side
  (c) => ({ front: <path d="M31 44c-5-18 6-29 22-28 13 1 20 10 17 27-2-7-5-10-10-12-12 1-20-1-24-4-3 5-4 10-5 17Z" fill={c} /> }),
  // Bun
  (c) => ({ back: <circle cx="50" cy="14" r="8.5" fill={c} />, front: <path d="M31 44c-2-17 7-25 19-25s21 8 19 25c-3-9-9-13-19-13s-16 4-19 13Z" fill={c} /> }),
  // Beanie
  (_, cloth) => ({ front: <g><path d="M30 37c0-14 9-21 20-21s20 7 20 21Z" fill={cloth} /><rect x="28.5" y="33" width="43" height="7.5" rx="3.7" fill={cloth} /><rect x="28.5" y="33" width="43" height="7.5" rx="3.7" fill="#fff" opacity="0.18" /></g> }),
  // Cap
  (c, cloth) => ({ front: <g><path d="M32 46c-1-5-1-9 0-12h36c1 3 1 7 0 12-1-3-2-5-3-6H35c-1 1-2 3-3 6Z" fill={c} /><path d="M31 36c0-13 9-19 19-19s19 6 19 19Z" fill={cloth} /><path d="M30 34h30c9 0 16 1 18 5-14 1-34 2-48 1Z" fill={cloth} /><path d="M30 34h30c9 0 16 1 18 5-14 1-34 2-48 1Z" fill="#000" opacity="0.25" /></g> }),
  // Shaved, with a beard
  (c) => ({ front: <path d="M33 48c1 6 3 7 7 6 4-3 16-3 20 0 4 1 6 0 7-6 2 15-6 21-17 21s-19-6-17-21Z" fill={c} /> }),
];

const EXTRAS: ReactNode[] = [
  null,
  null,
  <g key="glasses" fill="rgb(255 255 255 / 0.18)" stroke="#23262b" strokeWidth="2">
    <circle cx="42" cy="46" r="6.2" />
    <circle cx="58" cy="46" r="6.2" />
    <path d="M48.2 45.500q1.8-1.5 3.6 0" fill="none" />
  </g>,
  <g key="shades">
    <path d="M34 42h14.500v4c0 4-2.5 6-6.5 6s-8-2-8-7ZM51.5 42H66v3c0 5-4 7-8 7s-6.5-2-6.5-6Z" fill="#14171b" />
    <path d="M48 42.800h4" stroke="#14171b" strokeWidth="2" />
  </g>,
  <g key="phones">
    <path d="M29.5 46c-1-17 8-27 20.5-27s21.5 10 20.5 27" fill="none" stroke="#e8ecee" strokeWidth="3.2" />
    <rect x="25.5" y="42" width="7.5" height="14" rx="3.5" fill="#e8ecee" />
    <rect x="67" y="42" width="7.5" height="14" rx="3.5" fill="#e8ecee" />
  </g>,
];

/** Which looks a name gets. The salt is one that spreads the bots' names well: no two of them look alike. */
export function avatarLook(name: string, salt = SALT) {
  const random = seededRng(seedFrom(`${name}${salt}`));
  const pick = (length: number) => Math.floor(random() * length);
  return { colors: pick(COLORS.length), skin: pick(SKIN.length), cut: pick(HAIRCUTS.length), hair: pick(HAIR.length), extra: pick(EXTRAS.length), smile: pick(3) > 0 };
}
const SALT = 74759;

export function Avatar({ name, className }: { name: string; className?: string }) {
  const id = useId();
  const look = avatarLook(name);
  const [light, dark, shirt] = COLORS[look.colors];
  const skin = SKIN[look.skin];
  const { back, front } = HAIRCUTS[look.cut](HAIR[look.hair], CLOTH[look.hair]);
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id} cx="50%" cy="22%" r="85%">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
        <clipPath id={`${id}c`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="100" height="100" fill={`url(#${id})`} />
        {back}
        <path d="M14 106c0-22 14-30 36-30s36 8 36 30Z" fill={shirt} />
        <path d="M41 62h18v13c0 5-4 8-9 8s-9-3-9-8Z" fill={skin} />
        <path d="M41 66c5 5 13 5 18 0v5c-5 4-13 4-18 0Z" fill="#000" opacity="0.14" />
        <circle cx="32.5" cy="48" r="4" fill={skin} />
        <circle cx="67.5" cy="48" r="4" fill={skin} />
        <path d="M33 42c0-12 7-18 17-18s17 6 17 18v7c0 12-8 19-17 19s-17-7-17-19Z" fill={skin} />
        <circle cx="42.5" cy="46.5" r="2.3" fill="#22201f" />
        <circle cx="57.5" cy="46.5" r="2.3" fill="#22201f" />
        <path d={look.smile ? 'M44 57.500q6 4 12 0' : 'M44.5 58.500h11'} stroke="rgb(48 14 10 / 0.72)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        {front}
        {EXTRAS[look.extra]}
      </g>
    </svg>
  );
}

/** Your own seat: the app's spade. */
export function HeroAvatar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="50" fill="#3ee6a8" />
      <path d={SUIT_PATH.s} transform="translate(25 23) scale(0.5)" fill="#04140d" />
    </svg>
  );
}
