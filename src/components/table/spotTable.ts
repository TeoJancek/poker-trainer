/** Preflop spot → table model and action buttons. Pure. */
import { formatBb, seatStates, type ActionKind, type LineVerb, type Spot } from '../../poker/spots';
import type { BarAction, TableModel } from './types';

const VERB: Record<LineVerb, string> = { limp: 'Limp', open: 'Raise', call: 'Call', '3bet': '3-bet', '4bet': '4-bet', allin: 'All-in' };

/** Preflop there is no board, and the pot in the middle counts every bet and blind. */
export function spotToTable(spot: Spot): TableModel {
  const seats = seatStates(spot);
  return {
    seats: seats.map((s) => ({
      id: s.position,
      label: s.position,
      stack: spot.stack - s.bet,
      bet: s.bet,
      folded: s.folded,
      action: s.folded ? 'Fold' : s.lastVerb && VERB[s.lastVerb],
      actionTone: s.folded || !s.lastVerb ? undefined : s.lastVerb === 'limp' || s.lastVerb === 'call' ? 'passive' : 'aggressive',
      active: s.position === spot.hero,
    })),
    heroId: spot.hero,
    dealerId: 'BTN',
    pot: seats.reduce((sum, s) => sum + s.bet, 0),
    unit: 'bb',
  };
}

/** Keyboard shortcuts. A spot never offers both call and check, so both use C. */
export const ACTION_KEYS: Record<ActionKind, string> = { fold: 'F', check: 'C', call: 'C', raise: 'R', allin: 'A' };

/**
 * Sizes are "raise to" totals, so every button also says how much hero actually adds: the total minus
 * the blind or the earlier bet already in front of hero.
 */
export function spotBarActions(spot: Spot): BarAction[] {
  const posted = seatStates(spot).find((s) => s.position === spot.hero)?.bet ?? 0;
  return spot.actions.map(({ kind, label, sizeBb }) => {
    const base = { id: kind, tone: kind, shortcut: ACTION_KEYS[kind] };
    if (kind === 'fold' || kind === 'check') return { ...base, label };
    const total = formatBb(sizeBb);
    const adds = formatBb(sizeBb - posted);
    // No-break space: when the label wraps, it breaks before "to 10bb".
    const text = kind === 'call' ? label : kind === 'allin' ? `${label} ${total}bb` : `${label} to\u00a0${total}bb`;
    return { ...base, label: text, detail: `adds ${adds}bb`, ariaLabel: `${text.replace('\u00a0', ' ')}, adds ${adds}bb` };
  });
}
