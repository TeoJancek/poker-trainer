/** Dev-only: the table, the cards and the action bar in every state a hand can reach. */
import { useState } from 'react';
import { PlayingCard } from '../components/PlayingCard';
import { ActionBar } from '../components/table/ActionBar';
import { TableView } from '../components/table/TableView';
import type { BarAction, TableModel, TableSeat } from '../components/table/types';
import { RANKS, SUITS, type Card as PokerCard } from '../poker/cards';
import { Button } from './Button';
import { Card, SectionHeader } from './Card';
import { Chip, Switch } from './Controls';

const cards = (codes: string): PokerCard[] =>
  codes.split(' ').map((c) => ({ rank: RANKS.find((r) => r === c[0])!, suit: SUITS.find((s) => s === c[1])! }));

const seat = (id: string, stack: number, bet = 0, rest: Partial<TableSeat> = {}): TableSeat => ({ id, label: id, stack, bet, folded: false, ...rest });
const folded = (id: string, stack = 100) => seat(id, stack, 0, { folded: true, action: 'Fold' });
const bet: Partial<TableSeat> = { action: 'Bet', actionTone: 'aggressive' };
const raise: Partial<TableSeat> = { action: 'Raise', actionTone: 'aggressive' };

type Example = 'pre' | 'flop' | 'turn' | 'river' | 'allin' | 'live';

const EXAMPLES: Record<Example, { model: TableModel; actions: BarAction[] }> = {
  pre: {
    model: {
      seats: [folded('UTG'), seat('HJ', 97.5, 2.5, raise), seat('CO', 97.5, 2.5, { action: 'Call', actionTone: 'passive' }), folded('BTN'), folded('SB', 99.5), seat('BB', 99, 1, { active: true })],
      heroId: 'BB',
      dealerId: 'BTN',
      pot: 6.5,
    },
    actions: [
      { id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' },
      { id: 'call', label: 'Call', detail: 'adds 1.5bb', tone: 'call', shortcut: 'C' },
      { id: 'raise', label: 'Squeeze to\u00a012.5bb', detail: 'adds 11.5bb', tone: 'raise', shortcut: 'R' },
    ],
  },
  flop: {
    model: {
      seats: [folded('UTG'), folded('HJ'), folded('CO'), seat('BTN', 97.5, 0, { active: true }), folded('SB', 99.5), seat('BB', 97.5, 0, { action: 'Check', actionTone: 'passive' })],
      heroId: 'BTN',
      dealerId: 'BTN',
      pot: 5.5,
      board: cards('Ah 7c 2d'),
    },
    actions: [
      { id: 'check', label: 'Check', tone: 'check', shortcut: 'C' },
      { id: 'b33', label: 'Bet 33%', detail: '1.8bb', tone: 'raise', shortcut: '1' },
      { id: 'b50', label: 'Bet 50%', detail: '2.8bb', tone: 'raise', shortcut: '2' },
      { id: 'b75', label: 'Bet 75%', detail: '4.1bb', tone: 'raise', shortcut: '3' },
      { id: 'b100', label: 'Bet pot', detail: '5.5bb', tone: 'raise', shortcut: '4' },
      { id: 'allin', label: 'All-in', detail: '97.5bb', tone: 'allin', shortcut: 'A' },
    ],
  },
  turn: {
    model: {
      seats: [folded('UTG'), folded('HJ'), folded('CO'), seat('BTN', 88.8, 6.9, bet), folded('SB', 99.5), seat('BB', 95.7, 0, { active: true })],
      heroId: 'BB',
      dealerId: 'BTN',
      pot: 9.1,
      totalPot: 16,
      board: cards('Qs 7h 2c 9d'),
      boardSeen: 3,
    },
    actions: [
      { id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' },
      { id: 'call', label: 'Call', detail: 'adds 6.9bb', tone: 'call', shortcut: 'C' },
      { id: 'raise', label: 'Raise to\u00a020.7bb', detail: 'adds 20.7bb', tone: 'raise', shortcut: 'R' },
      { id: 'allin', label: 'All-in 95.7bb', detail: 'adds 95.7bb', tone: 'allin', shortcut: 'A' },
    ],
  },
  river: {
    model: {
      seats: [folded('UTG'), folded('HJ'), seat('CO', 58.9, 34.2, raise), folded('BTN'), folded('SB', 99.5), seat('BB', 81.7, 11.4, { ...bet, active: true })],
      heroId: 'BB',
      dealerId: 'BTN',
      pot: 22.7,
      totalPot: 68.3,
      board: cards('Ts Th 9c Jd 4s'),
      boardSeen: 4,
    },
    actions: [
      { id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' },
      { id: 'call', label: 'Call', detail: 'adds 22.8bb', tone: 'call', shortcut: 'C' },
      { id: 'allin', label: 'All-in 93.1bb', detail: 'adds 81.7bb', tone: 'allin', shortcut: 'A' },
    ],
  },
  allin: {
    model: {
      seats: [
        seat('UTG', 0, 88.8, { action: 'All-in', actionTone: 'aggressive' }),
        seat('HJ', 0, 88.8, { action: 'Call', actionTone: 'passive' }),
        seat('CO', 0, 88.8, { action: 'Call', actionTone: 'passive' }),
        seat('BTN', 0, 88.8, { action: 'All-in', actionTone: 'aggressive' }),
        seat('SB', 0, 88.8, { action: 'All-in', actionTone: 'aggressive' }),
        seat('BB', 88.8, 0, { active: true }),
      ],
      heroId: 'BB',
      dealerId: 'UTG',
      pot: 122.5,
      totalPot: 566.5,
      board: cards('Kd Qd Td 9d 3h'),
      boardSeen: 5,
    },
    actions: [
      { id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' },
      { id: 'call', label: 'Call', detail: 'all-in, adds 88.8bb', tone: 'call', shortcut: 'C' },
    ],
  },
  live: {
    model: {
      seats: [
        seat('BB', 1480, 0, { name: 'You' }),
        seat('BTN', 2140, 120, { name: 'Magdalena', tag: 'Loose', ...bet }),
        seat('SB', 960, 0, { name: 'Viktor', tag: 'Tight', active: true }),
      ],
      heroId: 'BB',
      dealerId: 'BTN',
      pot: 240,
      totalPot: 360,
      board: cards('8c 8d Ks'),
      unit: '',
    },
    actions: [
      { id: 'fold', label: 'Fold', tone: 'fold' },
      { id: 'call', label: 'Call 120', tone: 'call' },
      { id: 'r1', label: 'Raise to 360', tone: 'raise' },
      { id: 'r2', label: 'Raise to 600', tone: 'raise' },
      { id: 'allin', label: 'All-in 1,480', tone: 'allin' },
    ],
  },
};

const LABELS: [Example, string][] = [
  ['pre', 'Preflop'],
  ['flop', 'Flop'],
  ['turn', 'Turn'],
  ['river', 'River'],
  ['allin', 'All-in'],
  ['live', 'Live'],
];

export function TableShowcase() {
  const [example, setExample] = useState<Example>('river');
  const [fourColor, setFourColor] = useState(false);
  const [deal, setDeal] = useState(0);
  const { model, actions } = EXAMPLES[example];
  return (
    <Card>
      <SectionHeader title="Table" subtitle="TableView + ActionBar" />
      <div className="flex flex-wrap gap-2">
        {LABELS.map(([value, label]) => (
          <Chip key={value} selected={value === example} onClick={() => setExample(value)}>
            {label}
          </Chip>
        ))}
      </div>
      <div className="-mx-3 mt-4 [--table-max-h:44vh] short:[--table-max-h:80vh] sm:mx-0">
        <TableView key={example} model={model} fourColor={fourColor} dealKey={deal} />
      </div>
      <div className="mt-4">
        <ActionBar actions={actions} onAction={() => setDeal((d) => d + 1)} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button size="sm" onClick={() => setDeal((d) => d + 1)}>
          Deal again
        </Button>
        <label className="flex items-center gap-3 text-caption text-muted">
          4-colour deck <Switch checked={fourColor} onChange={setFourColor} label="4-colour deck" />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        {cards('As Kh').map((c, i) => (
          <PlayingCard key={c.suit} card={c} index={i} fourColor={fourColor} />
        ))}
        {cards('Td Qc 6h').map((c, i) => (
          <PlayingCard key={c.suit} card={c} index={i} size="md" fourColor={fourColor} />
        ))}
        {cards('Js 9h 8d 2c').map((c, i) => (
          <PlayingCard key={c.suit} card={c} index={i % 2} size="sm" fourColor={fourColor} />
        ))}
      </div>
    </Card>
  );
}
