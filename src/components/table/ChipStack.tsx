import { chipStacks, type ChipValue } from './chips';

/** [top, side, edge marks] */
const COLORS: Record<ChipValue, [string, string, string]> = {
  100: ['#34373f', '#17191d', '#e9c46a'],
  25: ['#2fbf7b', '#157a4a', '#ffffff'],
  5: ['#e5484d', '#a52429', '#ffffff'],
  1: ['#f6f4ee', '#c9c5b9', '#3b6fb5'],
  0.5: ['#4c8df0', '#2459ad', '#ffffff'],
};

const RX = 11;
const RY = 5;
const THICK = 4.4;
const WIDTH = 24;

function Stack({ chips, x, base }: { chips: ChipValue[]; x: number; base: number }) {
  const top = base - chips.length * THICK;
  const [face, , mark] = COLORS[chips[chips.length - 1]];
  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx={0} cy={base + 1.4} rx={RX + 0.8} ry={RY} fill="#000" opacity={0.35} />
      {chips.map((value, i) => {
        const y = base - i * THICK;
        const [, side, edge] = COLORS[value];
        return (
          <g key={i}>
            <path
              d={`M${-RX} ${y - THICK}v${THICK}a${RX} ${RY} 0 0 0 ${2 * RX} 0v${-THICK}a${RX} ${RY} 0 0 1 ${-2 * RX} 0Z`}
              fill={side}
              stroke="#000"
              strokeOpacity={0.45}
              strokeWidth={0.7}
            />
            <path
              d={`M-2.4 ${y + RY - 0.2}v${-THICK + 0.6}h4.8v${THICK - 0.6}ZM-9.6 ${y + RY * 0.48}v${-THICK + 0.7}l2.6 1.4v${THICK - 0.7}ZM9.6 ${y + RY * 0.48}v${-THICK + 0.7}l-2.6 1.4v${THICK - 0.7}Z`}
              fill={edge}
              opacity={0.92}
            />
          </g>
        );
      })}
      <ellipse cx={0} cy={top} rx={RX} ry={RY} fill={face} stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} />
      <ellipse cx={0} cy={top} rx={RX - 1.7} ry={RY - 0.9} fill="none" stroke={mark} strokeWidth={1.7} strokeDasharray="3.4 4.1" opacity={0.95} />
      <ellipse cx={0} cy={top} rx={5.6} ry={2.4} fill="#fff" opacity={0.2} />
    </g>
  );
}

/** One or two small chip stacks for an amount. 1em = the width of one stack. */
export function ChipStack({ amount, maxStacks, className }: { amount: number; maxStacks?: 1 | 2; className?: string }) {
  const stacks = chipStacks(amount, maxStacks);
  if (!stacks.length) return null;
  const height = Math.max(...stacks.map((s) => s.length)) * THICK + RY * 2 + 2.4;
  const width = stacks.length * WIDTH;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: `${width / WIDTH}em`, height: `${height / WIDTH}em` }}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {stacks.map((chips, i) => (
        <Stack key={i} chips={chips} x={WIDTH * (i + 0.5)} base={height - RY - 1.8} />
      ))}
    </svg>
  );
}
