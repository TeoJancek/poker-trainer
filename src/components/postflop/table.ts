/** A postflop scenario as the UI shows it: the table model, the action history in words and the action buttons. Pure. */
import { POSITIONS, type Position } from '../../poker/positions';
import { OPEN_SIZE, STACK_BB, formatBb } from '../../poker/spots';
import { bettingTotal, flopPot, idToCard, matchupPositions, situationOf } from '../../postflop/scenario';
import type { PostflopChoice, PostflopOption, PostflopScenario, PostflopStreet } from '../../postflop/types';
import type { BarAction, TableModel, TableSeat } from '../table/types';

const STREETS: PostflopStreet[] = ['flop', 'turn', 'river'];
export const STREET_NAMES: Record<PostflopStreet, string> = { flop: 'Flop', turn: 'Turn', river: 'River' };

const round1 = (x: number) => Math.round(x * 10) / 10;
export const bb = (amount: number) => `${formatBb(round1(amount))}bb`;

export interface LineAction {
  street: PostflopStreet;
  actor: Position;
  choice: PostflopChoice;
  /** The actor's total on this street after the action (bb). */
  to: number;
  /** Chips added by the action (bb). */
  adds: number;
  /** An all-in that raises a bet (rather than opening the betting). */
  raises: boolean;
}

/** Every action before hero's decision, with its chips (same maths as situationOf). */
export function lineActions(s: PostflopScenario): LineAction[] {
  const { hero, villain, heroInPosition } = situationOf(s);
  const order: [Position, Position] = heroInPosition ? [villain, hero] : [hero, villain];
  const stacks = [STACK_BB - OPEN_SIZE, STACK_BB - OPEN_SIZE];
  let middle = flopPot(s.matchup);
  const actions: LineAction[] = [];
  s.line.forEach((choices, i) => {
    const bets = [0, 0];
    choices.forEach((choice, k) => {
      const me = k % 2;
      const facing = bets[1 - me];
      const raises = facing > 0;
      const before = bets[me];
      if (choice === 'call') bets[me] = round1(before + Math.min(facing - before, stacks[me]));
      else if (choice !== 'check' && choice !== 'fold') bets[me] = bettingTotal(choice, middle, facing, before, stacks[me]);
      const adds = round1(bets[me] - before);
      stacks[me] = round1(stacks[me] - adds);
      actions.push({ street: STREETS[i], actor: order[me], choice, to: bets[me], adds, raises });
    });
    middle = round1(middle + bets[0] + bets[1]);
  });
  return actions;
}

// ───────────── History line ─────────────

function phrase(a: LineAction, you: boolean): string {
  const verb = (first: string, third: string) => (you ? `you ${first}` : `${a.actor} ${third}`);
  switch (a.choice) {
    case 'check':
      return verb('check', 'checks');
    case 'call':
      return verb('call', 'calls');
    case 'raise':
      return `${verb('raise', 'raises')} to ${bb(a.to)}`;
    case 'allin':
      return `${verb('go', 'goes')} all-in for ${bb(a.to)}`;
    case 'fold':
      return verb('fold', 'folds');
    default:
      return `${verb('bet', 'bets')} ${bb(a.to)}`;
  }
}

/** "BTN opened, BB called. Flop: BB checks, you bet 1.8bb, BB calls. Turn: BB checks." */
export function historyParts(s: PostflopScenario): { street: PostflopStreet | null; text: string }[] {
  const { hero } = situationOf(s);
  const { pfr, caller } = matchupPositions(s.matchup);
  const actions = lineActions(s);
  const parts: { street: PostflopStreet | null; text: string }[] = [{ street: null, text: `${pfr} opened, ${caller} called.` }];
  s.line.forEach((_, i) => {
    const street = STREETS[i];
    const said = actions.filter((a) => a.street === street).map((a) => phrase(a, a.actor === hero));
    parts.push({ street, text: `${said.length ? said.join(', ') : 'you act first'}.` });
  });
  return parts;
}

export const historyText = (s: PostflopScenario): string =>
  historyParts(s)
    .map((p) => (p.street ? `${STREET_NAMES[p.street]}: ${p.text}` : p.text))
    .join(' ');

// ───────────── Table ─────────────

const seatAction = (a: LineAction): string =>
  a.choice === 'check' ? 'Check' : a.choice === 'call' ? 'Call' : a.choice === 'allin' ? 'All-in' : a.choice === 'raise' ? 'Raise' : 'Bet';

/** The table for a scenario: a heads-up pot at a 6-max table, everyone else folded. */
export function tableModelFor(scenario: PostflopScenario): TableModel {
  const situation = situationOf(scenario);
  const actions = lineActions(scenario).filter((a) => a.street === situation.street);
  const seats = POSITIONS.map((position): TableSeat => {
    const isHero = position === situation.hero;
    if (!isHero && position !== situation.villain) {
      const posted = position === 'SB' ? 0.5 : position === 'BB' ? 1 : 0;
      return { id: position, label: position, stack: STACK_BB - posted, bet: 0, folded: true };
    }
    const last = actions.filter((a) => a.actor === position).pop();
    const seat: TableSeat = {
      id: position,
      label: position,
      stack: isHero ? situation.heroStack : situation.villainStack,
      bet: isHero ? situation.heroBet : situation.villainBet,
      folded: false,
    };
    if (isHero) seat.active = true;
    if (last) {
      seat.action = seatAction(last);
      seat.actionTone = last.choice === 'check' || last.choice === 'call' ? 'passive' : 'aggressive';
    }
    return seat;
  });
  const model: TableModel = {
    seats,
    heroId: situation.hero,
    dealerId: 'BTN',
    pot: situation.potBeforeStreet,
    board: scenario.board.map(idToCard),
    // The flop is dealt in; on later streets only the newest card is.
    boardSeen: situation.street === 'flop' ? 0 : scenario.board.length - 1,
    unit: 'bb',
  };
  if (situation.pot > situation.potBeforeStreet) model.totalPot = situation.pot;
  return model;
}

// ───────────── Buttons ─────────────

const SHORTCUTS: Record<PostflopChoice, string> = {
  fold: 'F',
  check: 'C',
  call: 'C',
  b33: '1',
  b50: '2',
  b75: '3',
  b100: '4',
  raise: 'R',
  allin: 'A',
};

const TONES: Record<PostflopChoice, BarAction['tone']> = {
  fold: 'fold',
  check: 'check',
  call: 'call',
  b33: 'raise',
  b50: 'raise',
  b75: 'raise',
  b100: 'raise',
  raise: 'raise',
  allin: 'allin',
};

export const shortcutFor = (choice: PostflopChoice): string => SHORTCUTS[choice];

/** "Bet 33% (1.8bb)", "Call 2.8bb", "Raise to 8.4bb": an option named in full. */
export function optionText(option: PostflopOption): string {
  switch (option.choice) {
    case 'fold':
    case 'check':
      return option.label;
    case 'call':
      return `Call ${bb(option.adds)}`;
    case 'raise':
      return `Raise to ${bb(option.to)}`;
    default:
      return `${option.label} (${bb(option.to)})`;
  }
}

export function barActionsFor(options: readonly PostflopOption[]): BarAction[] {
  const facingBet = options.some((o) => o.choice === 'call');
  return options.map((o): BarAction => {
    const base = { id: o.choice, tone: TONES[o.choice], shortcut: SHORTCUTS[o.choice] };
    switch (o.choice) {
      case 'fold':
      case 'check':
        return { ...base, label: o.label };
      case 'call':
        return { ...base, label: `Call ${bb(o.adds)}` };
      case 'raise':
        return { ...base, label: `Raise to ${bb(o.to)}`, detail: `adds ${bb(o.adds)}`, ariaLabel: `Raise to ${bb(o.to)}, adds ${bb(o.adds)}` };
      default: {
        const detail = facingBet ? `adds ${bb(o.adds)}` : bb(o.to);
        return { ...base, label: o.label, detail, ariaLabel: `${o.label}, ${detail}` };
      }
    }
  });
}
