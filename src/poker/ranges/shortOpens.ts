/**
 * Opening ranges with 40, 25 and 15 big blinds, written by hand.
 *
 * APPROXIMATIONS for 6-max with blinds 0.5/1 and no ante (the blinds of the app's Sit & Go). NOT solver output.
 * The shorter the stack, the more high cards count and the less small pairs and suited connectors do.
 *
 *   40bb and 25bb: raise or fold.
 *   15bb: raise = a small raise, allin = everything at once. The very best hands raise small because they want a
 *         call; a few raise small to fold against an all-in; hands that hate a call but hate folding more go all-in.
 *         A hand is only all-in here when the push/fold table (src/live/pushFoldData.ts) makes money with it.
 *
 * scripts/short-ranges.mjs builds the answers to these raises: run it again after a change here.
 */
import type { RangeSource } from './types';

export const SHORT_OPENS: Record<string, RangeSource> = {
  // ───────────────────────────── 40bb ─────────────────────────────
  'RFI:UTG@40': {
    raise: '55+, 44:50, 33:25, 22:25, A3s+, A2s:75, KTs+, K9s:75, QTs+, Q9s:50, JTs, J9s:50, T9s:75, 98s:25, 87s:25, AJo+, ATo:75, KQo, KJo:50',
  },
  'RFI:HJ@40': {
    raise: '44+, 33:75, 22:50, A2s+, K9s+, K8s:50, K7s:25, Q9s+, J9s+, T9s, T8s:50, 98s:75, 87s:50, 76s:50, 65s:25, ATo+, A9o:25, KJo+, KTo:50, QJo:50',
  },
  'RFI:CO@40': {
    raise: '22+, A2s+, K6s+, K5s:75, K4s:25, Q8s+, Q7s:25, J8s+, T8s+, T7s:50, 98s, 97s:75, 87s, 86s:50, 76s, 75s:25, 65s:75, 54s:75, A9o+, A8o:75, A7o:25, A5o:50, KTo+, K9o:25, QTo+, JTo',
  },
  'RFI:BTN@40': {
    raise:
      '22+, A2s+, K2s+, Q5s+, Q4s:75, Q3s:50, Q2s:25, J7s+, J6s:75, J5s:25, T7s+, T6s:75, 96s+, 95s:25, 85s+, 75s+, 74s:50, 64s+, 53s+, 43s:50, A3o+, A2o:75, K9o+, K8o:75, K7o:50, Q9o+, Q8o:50, J9o+, J8o:50, T9o, T8o:75, 98o:50',
  },
  'RFI:SB@40': {
    raise:
      '22+, A2s+, K2s+, Q4s+, Q3s:50, Q2s:50, J7s+, J6s:50, J5s:25, T7s+, T6s:50, 97s+, 96s:50, 86s+, 85s:50, 75s+, 64s+, 54s, 53s:50, A2o+, K8o+, K7o:50, K6o:25, Q9o+, Q8o:50, J9o+, J8o:25, T9o, T8o:50, 98o:50',
  },

  // ───────────────────────────── 25bb ─────────────────────────────
  'RFI:UTG@25': {
    raise: '55+, 44:50, A7s+, A6s:50, A5s, A4s:75, A3s:50, A2s:25, KTs+, K9s:75, QTs+, Q9s:50, JTs, J9s:25, T9s:75, ATo+, KQo, KJo:50',
  },
  'RFI:HJ@25': {
    raise: '44+, 33:50, 22:25, A2s+, K9s+, K8s:50, Q9s+, J9s+, T9s, T8s:25, 98s:50, 87s:25, ATo+, A9o:50, KJo+, KTo:50, QJo:75',
  },
  'RFI:CO@25': {
    raise: '22+, A2s+, K7s+, K6s:75, K5s:50, Q8s+, J8s+, T8s+, T7s:25, 98s, 97s:25, 87s:75, 76s:50, 65s:50, A8o+, A7o:75, A5o:75, KTo+, K9o:25, QTo+, JTo',
  },
  'RFI:BTN@25': {
    raise:
      '22+, A2s+, K2s+, Q5s+, Q4s:50, J7s+, J6s:25, T7s+, T6s:25, 97s+, 96s:50, 86s+, 75s+, 65s, 64s:25, 54s, A2o+, K8o+, K7o:75, K6o:25, Q9o+, Q8o:25, J9o+, T9o, T8o:25, 98o:25',
  },
  'RFI:SB@25': {
    raise: '22+, A2s+, K2s+, Q3s+, Q2s:50, J7s+, J6s:50, T7s+, 97s+, 86s+, 76s, 75s:50, 65s, 54s:50, A2o+, K7o+, K6o:75, K5o:50, Q9o+, Q8o:50, J9o+, T9o, T8o:25',
  },

  // ───────────────────────────── 15bb: raise small, all-in or fold ─────────────────────────────
  'RFI:UTG@15': {
    raise: 'TT+, AQs+, AJs:25, A9s:75, A8s:75, A5s:75, A4s:50, KQs:50, KJs:25, QTs:50, JTs:75, AKo, AQo:50, ATo:75, KQo, KJo:25',
    allin: '99-66, AJs:75, ATs, KQs:50, KJs:75, KTs, QJs, AQo:50, AJo',
  },
  'RFI:HJ@15': {
    raise: 'TT+, AQs+, AJs:25, A7s, A5s, A4s, A3s:75, KQs:50, K9s:50, Q9s:50, J9s:50, T9s:75, AKo, AQo:50, ATo:25, A9o:50, KQo:50, KJo, KTo:25, QJo:50',
    allin: '99-44, AJs:75, ATs-A8s, KQs:50, KJs, KTs, K9s:50, QTs+, JTs, AQo:50, AJo, ATo:75, KQo:50',
  },
  'RFI:CO@15': {
    raise: 'JJ+, TT:50, AQs+, AJs:25, A3s, A2s, KQs:50, K8s:50, K7s:75, K6s:50, Q9s:50, Q8s:75, J9s:50, J8s:75, T8s:75, 98s:50, AKo, AQo:50, A9o:75, A8o:75, A7o:50, KQo:25, KJo:50, KTo:75, QTo:75, JTo:50',
    allin: 'TT:50, 99-22, AJs:75, ATs-A4s, KQs:50, KJs-K9s, K8s:50, QTs+, Q9s:50, JTs, J9s:50, T9s, AQo:50, AJo, ATo, KQo:75, KJo:50, KTo:25, QJo',
  },
  'RFI:BTN@15': {
    raise:
      'JJ+, TT:50, AQs+, AJs:25, KQs:50, K8s:50, K7s, K6s, K5s-K2s:75, Q9s:50, Q8s:50, Q7s:75, Q6s:50, J8s:50, J7s:75, T7s:75, 97s:75, 87s:75, 76s:50, 65s:25, AKo, AQo:50, A9o:25, A8o:25, A6o, A4o, A3o, A2o:75, KQo:50, KTo:25, K9o, K8o:50, Q9o:75, J9o:50, T9o:50',
    allin: 'TT:50, 99-22, AJs:75, ATs-A2s, KQs:50, KJs-K9s, K8s:50, QTs+, Q9s:50, Q8s:50, J9s+, J8s:50, T8s+, 98s, AQo:50, AJo, ATo, A9o:75, A8o:75, A7o, A5o, KQo:50, KJo, KTo:75, QTo+, JTo',
  },
  'RFI:SB@15': {
    raise:
      'QQ+, JJ:50, AKs, AQs:50, A9s:25, KQs:25, K4s-K2s:50, Q7s-Q4s:50, Q3s:75, Q2s:75, J7s:25, J6s:50, J4s:75, T6s:50, 95s:50, 85s:50, 74s:50, AKo:75, AQo:25, A9o:25, A3o:25, KQo:25, K9o:25, K6o:50, K5o:75, K4o:75, K3o:50, Q9o:25, Q8o:75, J8o:75, T8o:50, 87o:50',
    allin:
      'JJ:50, TT-22, AQs:50, AJs, ATs, A9s:75, A8s-A2s, KQs:75, KJs-K5s, K4s-K2s:50, Q8s+, Q7s-Q4s:50, J8s+, J7s:75, J6s:50, T7s+, T6s:50, 96s+, 86s+, 85s:50, 75s+, 64s+, 54s, AKo:25, AQo:75, AJo, ATo, A9o:75, A8o-A4o, A3o:75, A2o, KQo:75, KJo, KTo, K9o:75, K8o, K7o, K6o:50, QTo+, Q9o:75, J9o+, T9o, T8o:50, 98o',
  },
};
