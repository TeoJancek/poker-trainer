/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  ALL PREFLOP RANGES LIVE IN THIS FILE.                                   │
 * │                                                                          │
 * │  These are APPROXIMATIONS of widely used simplified GTO-style 6-max      │
 * │  100bb cash ranges (2.5bb opens, 3bb from the SB). They are NOT solver   │
 * │  output. Replace them with your own charts whenever you like.            │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Format: one entry per spot id → a notation string for each non-fold action.
 *   raise = the aggressive action of the spot: open (RFI), 3-bet (vs open / BB defense),
 *           4-bet (vs 3-bet), iso-raise (vs limpers), raise (BB vs limpers),
 *           squeeze, cold 4-bet
 *   call  = flat call / overlimp
 *   allin = 5-bet all-in (vs 4-bet)
 *   fold  = whatever is left (100 − raise − call − allin).
 *           In BB vs limpers the leftover is CHECK instead of fold.
 *
 * Notation (comma separated, ":NN" = frequency in %, default 100):
 *   AA  77+  99-66  AKs  ATs+  A5s-A2s  KJo+  A5s:50
 * Later tokens override earlier ones, e.g. "A2s+, A6s:75".
 *
 * Spot id format:
 *   RFI:<hero>                   e.g. RFI:CO
 *   vsOpen:<hero>:<opener>       e.g. vsOpen:BTN:CO
 *   bbDefense:BB:<opener>        e.g. bbDefense:BB:BTN
 *   vs3bet:<hero>:<3-bettor>     e.g. vs3bet:UTG:BB   (hero opened)
 *   vsLimp:<hero>:<limper>[+<limper>]          e.g. vsLimp:BTN:UTG+HJ
 *   bbVsLimp:BB:<limper>[+<limper>]            e.g. bbVsLimp:BB:SB
 *   squeeze:<hero>:<opener>+<caller>           e.g. squeeze:BTN:HJ+CO
 *   vs4bet:<hero>:<4-bettor>     e.g. vs4bet:BTN:CO   (hero 3-bet, the opener 4-bet)
 *   cold4bet:<hero>:<opener>+<3-bettor>        e.g. cold4bet:BTN:HJ+CO
 * The list of scenarios lives in spots.ts (LIMP_SPOTS, SQUEEZE_SPOTS, …).
 *
 * `npm test` checks that every spot exists, every hand sums to 100% and the
 * ranges are sane (UTG tighter than BTN, etc.).
 */
import type { RangeSource } from './types';

export const RANGE_DATA: Record<string, RangeSource> = {
  // ───────────────────────────── Raise first in ─────────────────────────────
  'RFI:UTG': {
    raise:
      '55+, 44:75, 33:50, 22:50, A2s+, A6s:75, KTs+, K9s:75, K8s:25, QTs+, Q9s:50, JTs, J9s:50, T9s:75, 98s:50, 87s:25, 76s:25, 65s:25, AJo+, ATo:75, KQo, KJo:50',
  },
  'RFI:HJ': {
    raise:
      '33+, 22:75, A2s+, K8s+, K7s:50, K6s:25, Q9s+, Q8s:50, J9s+, J8s:25, T9s, T8s:75, 98s, 97s:50, 87s:75, 76s:50, 65s:50, 54s:25, ATo+, A9o:25, KJo+, KTo:50, QJo:50',
  },
  'RFI:CO': {
    raise:
      '22+, A2s+, K5s+, K4s:50, K3s:25, K2s:25, Q8s+, Q7s:50, Q6s:25, J8s+, J7s:50, T7s+, 97s+, 96s:25, 86s+, 75s+, 65s, 64s:50, 54s, 53s:25, A8o+, A7o:50, A5o:50, KTo+, K9o:50, QTo+, JTo',
  },
  'RFI:BTN': {
    raise:
      '22+, A2s+, K2s+, Q4s+, Q3s:75, Q2s:75, J5s+, J4s:75, J3s:50, T6s+, T5s:50, 96s+, 95s:50, 85s+, 84s:25, 74s+, 64s+, 63s:50, 53s+, 43s, A4o+, A3o:75, A2o:75, K8o+, K7o:75, K6o:50, Q9o+, Q8o:75, J8o+, J7o:25, T8o+, 98o, 87o:50',
  },
  'RFI:SB': {
    raise:
      '22+, A2s+, K2s+, Q4s+, Q3s:50, Q2s:50, J6s+, J5s:50, J4s:25, T6s+, 96s+, 95s:25, 85s+, 75s+, 74s:25, 64s+, 54s, 53s:50, 43s:50, A2o+, K9o+, K8o:75, K7o:50, K6o:25, Q9o+, Q8o:50, J9o+, J8o:25, T9o, T8o:25, 98o:50, 87o:25',
  },

  // ───────────────────────────── Facing an open ─────────────────────────────
  'vsOpen:HJ:UTG': {
    raise: 'QQ+, JJ:25, AKs, AKo:75, AQs:25, A5s:50, A4s:50, KQs:25, AQo:25',
    call: 'JJ:75, TT, 99, 88:50, 77:25, AQs:75, AJs:75, ATs:50, KQs:50, KJs:50, QJs:25, JTs:25, AKo:25, AQo:25',
  },
  'vsOpen:CO:UTG': {
    raise: 'QQ+, JJ:25, AKs, AKo:75, AQs:25, A5s:50, A4s:50, A3s:25, KQs:25, AQo:25',
    call: 'JJ:75, TT, 99, 88:75, 77:50, 66:25, AQs:75, AJs, ATs:75, KQs:75, KJs:50, KTs:25, QJs:50, JTs:50, T9s:25, AKo:25, AQo:25',
  },
  'vsOpen:CO:HJ': {
    raise: 'QQ+, JJ:50, TT:25, AKs, AQs:50, AJs:25, AKo, AQo:50, A5s:75, A4s:50, A3s:25, KQs:50, KJs:25, QJs:25',
    call: 'JJ:50, TT:75, 99, 88, 77:50, 66:50, 55:25, AQs:50, AJs:75, ATs, A9s:25, KQs:50, KJs:75, KTs:50, QJs:75, QTs:25, JTs:75, T9s:50, 98s:25, AQo:25, AJo:25, KQo:25',
  },
  'vsOpen:BTN:UTG': {
    raise: 'QQ+, JJ:25, AKs, AKo:75, AQs:25, A5s:50, A4s:25, KQs:25, AQo:25',
    call: 'JJ:75, TT-55, 44:50, 33:50, 22:50, AQs:75, AJs, ATs, A9s:25, KQs:75, KJs, KTs:50, QJs, QTs:50, JTs, T9s:75, 98s:50, 87s:50, 76s:50, 65s:25, AKo:25, AQo:50, AJo:25, KQo:50',
  },
  'vsOpen:BTN:HJ': {
    raise: 'QQ+, JJ:50, AKs, AQs:50, AJs:25, AKo, AQo:50, A5s:75, A4s:50, A3s:25, KQs:50, KJs:25, K9s:25, QJs:25, 76s:25',
    call: 'JJ:50, TT-44, 33:75, 22:75, AQs:50, AJs:75, ATs, A9s:50, A8s:25, KQs:50, KJs:75, KTs, K9s:25, QJs:75, QTs, Q9s:25, JTs, J9s:50, T9s, 98s:75, 87s:75, 76s:50, 65s:50, 54s:25, AQo:50, AJo:50, ATo:25, KQo:75, KJo:25',
  },
  'vsOpen:BTN:CO': {
    raise: 'TT+, 99:25, AKs, AQs, AJs:50, ATs:25, AKo, AQo:75, AJo:25, A5s, A4s:75, A3s:50, A2s:25, KQs:75, KJs:50, KTs:25, K9s:25, QJs:50, QTs:25, JTs:25, T9s:25, 98s:25, 76s:25, 65s:25, KQo:25',
    call: '99:75, 88-22, AJs:50, ATs:75, A9s:75, A8s:50, A7s:25, A6s:25, KQs:25, KJs:50, KTs:75, K9s:50, K8s:25, QJs:50, QTs:75, Q9s:50, JTs:75, J9s:75, T9s:75, T8s:50, 98s:75, 97s:25, 87s, 86s:25, 76s:75, 65s:75, 54s:50, AQo:25, AJo:75, ATo:50, KQo:75, KJo:50, QJo:25',
  },
  // From the SB we play (almost) pure 3-bet-or-fold: flatting OOP invites BB squeezes.
  'vsOpen:SB:UTG': {
    raise: 'TT+, 99:50, AKs, AQs, AJs:50, ATs:25, AKo, AQo:50, A5s:50, A4s:50, KQs:75, KJs:25, QJs:25',
  },
  'vsOpen:SB:HJ': {
    raise: '99+, 88:50, AKs, AQs, AJs, ATs:50, A9s:25, AKo, AQo, AJo:25, A5s:75, A4s:50, A3s:25, KQs, KJs:50, KTs:25, QJs:50, JTs:25',
  },
  'vsOpen:SB:CO': {
    raise: '88+, 77:50, 66:25, A9s+, A8s:50, A7s:25, A5s, A4s:75, A3s:50, A2s:25, AJo+, ATo:50, KTs+, K9s:25, QTs+, Q9s:25, JTs, J9s:25, T9s:50, 98s:25, 87s:25, KQo, KJo:25',
  },
  'vsOpen:SB:BTN': {
    raise: '66+, 55:50, 44:25, A7s+, A6s:50, A5s-A2s, AJo+, ATo:75, A9o:25, K9s+, K8s:50, Q9s+, J9s+, T9s, T8s:50, 98s, 87s:75, 76s:50, 65s:50, KJo+, KTo:50, QJo:50',
  },

  // ───────────────────────────── BB defense ─────────────────────────────────
  'bbDefense:BB:UTG': {
    raise: 'QQ+, JJ:25, AKs, AKo:75, AQs:25, A5s:50, A4s:25, KQs:25',
    call: 'JJ:75, TT-22, AQs:75, AJs-A6s, A5s:50, A4s:75, A3s, A2s, KJs+, KQs:75, KTs, K9s, K8s:50, QTs+, Q9s, JTs, J9s, T9s, T8s:50, 98s, 97s:25, 87s, 76s, 65s, 54s:50, AKo:25, AQo, AJo, ATo:50, KQo, KJo:50, QJo:25',
  },
  'bbDefense:BB:HJ': {
    raise: 'QQ+, JJ:50, AKs, AQs:50, AKo, AQo:25, A5s:50, A4s:50, A3s:25, KQs:25, 76s:25, 65s:25',
    call: 'JJ:50, TT-22, AQs:50, AJs-A6s, A5s:50, A4s:50, A3s:75, A2s, KJs, KQs:75, KTs, K9s, K8s:75, K7s:50, K6s:25, QTs+, Q9s, Q8s:50, JTs, J9s, J8s:50, T9s, T8s, 97s+, 87s, 86s:50, 76s:75, 75s:25, 65s:75, 54s, AQo:75, AJo, ATo, A9o:25, KQo, KJo, KTo:50, QJo, QTo:25, JTo:25',
  },
  'bbDefense:BB:CO': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo:50, A5s, A4s:50, A3s:25, KQs:50, KJs:25, K9s:25, Q9s:25, J9s:25, T8s:25, 76s:25, 65s:25, 54s:25',
    call: 'TT:50, 99-22, AJs:50, ATs-A6s, A4s:50, A3s:75, A2s, KQs:50, KJs:75, KTs, K9s:75, K8s, K7s, K6s:50, K5s:50, K4s:25, QJs, QTs, Q9s:75, Q8s, Q7s:25, JTs, J9s:75, J8s, J7s:25, T9s, T8s:75, T7s:50, 98s, 97s, 96s:25, 87s, 86s, 85s:25, 76s:75, 75s, 65s:75, 64s:50, 54s:75, 53s:25, AQo:50, AJo, ATo, A9o:75, A8o:25, KQo, KJo, KTo, K9o:25, QJo, QTo:75, JTo:75, T9o:25',
  },
  'bbDefense:BB:BTN': {
    raise: 'TT+, 99:50, AJs+, ATs:50, A5s, A4s, A3s:50, AQo+, AJo:50, KQs, KJs:50, K9s:25, K8s:25, Q9s:25, J9s:25, T8s:25, 97s:25, 86s:25, 75s:25, 64s:25, 53s:25, KQo:25',
    call: '99:50, 88-22, ATs:50, A9s-A6s, A3s:50, A2s, KJs:50, KTs, K9s:75, K8s:75, K7s-K2s, QJs, QTs, Q9s:75, Q8s, Q7s, Q6s, Q5s:75, Q4s:50, Q3s:25, Q2s:25, JTs, J9s:75, J8s, J7s, J6s:50, J5s:25, T9s, T8s:75, T7s, T6s:50, 98s, 97s:75, 96s, 95s:25, 87s, 86s:75, 85s, 84s:25, 76s, 75s:75, 74s:50, 65s, 64s:75, 63s:25, 54s, 53s:75, 43s, AJo:50, ATo, A9o-A2o, KQo:75, KJo, KTo, K9o, K8o:75, K7o:50, K6o:25, QJo, QTo, Q9o, Q8o:50, JTo, J9o, J8o:50, T9o, T8o:75, 98o, 97o:25, 87o:75, 76o:25',
  },
  'bbDefense:BB:SB': {
    raise: 'TT+, 99:50, AJs+, ATs:50, A5s, A4s:50, AQo+, AJo:50, KQs, KJs:50, K9s:25, Q9s:25, J9s:25, T8s:25, 97s:25, 86s:25, 75s:25, 64s:25, KQo:50, K9o:25, Q9o:25',
    call: '99:50, 88-22, ATs:50, A9s-A6s, A4s:50, A3s, A2s, KJs:50, KTs, K9s:75, K8s-K2s, QJs, QTs, Q9s:75, Q8s-Q2s, JTs, J9s:75, J8s-J4s, J3s:50, J2s:25, T9s, T8s:75, T7s-T5s, T4s:25, 98s, 97s:75, 96s, 95s:50, 87s, 86s:75, 85s, 84s:50, 76s, 75s:75, 74s, 65s, 64s:75, 63s:50, 54s, 53s, 43s, 42s:25, AJo:50, ATo-A2o, KQo:50, KJo-K8o, K9o:75, K7o:75, K6o:50, K5o:25, QJo-Q8o, Q9o:75, Q7o:25, JTo-J8o, J7o:25, T9o, T8o, T7o:25, 98o, 97o:50, 87o, 86o:25, 76o:50, 65o:25',
  },

  // ───────────────────────────── Facing a 3-bet (hero opened) ───────────────
  'vs3bet:UTG:HJ': {
    raise: 'KK+, QQ:25, AKs, AKo:50, A5s:50, A4s:25',
    call: 'QQ:75, JJ, TT, 99:50, 88:25, AKo:50, AQs, AJs:50, KQs:75, KJs:25, QJs:25, JTs:25',
  },
  'vs3bet:UTG:CO': {
    raise: 'KK+, QQ:25, AKs, AKo:50, A5s:50, A4s:25',
    call: 'QQ:75, JJ, TT, 99:50, 88:25, AKo:50, AQs, AJs:50, ATs:25, KQs:75, KJs:25, QJs:25, JTs:25',
  },
  'vs3bet:UTG:BTN': {
    raise: 'KK+, QQ:25, AKs, AKo:50, A5s:50, A4s:50',
    call: 'QQ:75, JJ, TT, 99:75, 88:50, 77:25, AKo:50, AQs, AJs:75, ATs:25, KQs:75, KJs:50, QJs:50, JTs:50, T9s:25',
  },
  'vs3bet:UTG:SB': {
    raise: 'KK+, QQ:50, AKs, AKo:75, A5s:50, A4s:25',
    call: 'QQ:50, JJ, TT, 99, 88:75, 77:50, 66:25, AKo:25, AQs, AJs, ATs:50, KQs, KJs:50, QJs:50, JTs:75, T9s:25, AQo:25',
  },
  'vs3bet:UTG:BB': {
    raise: 'KK+, QQ:50, AKs, AKo:75, A5s:50, A4s:50',
    call: 'QQ:50, JJ, TT, 99, 88:75, 77:50, 66:50, 55:25, AKo:25, AQs, AJs, ATs:75, A9s:25, KQs, KJs:75, KTs:25, QJs:75, QTs:25, JTs:75, T9s:50, 98s:25, AQo:25',
  },
  'vs3bet:HJ:CO': {
    raise: 'KK+, QQ:50, AKs, AKo:75, A5s:50, A4s:50, A3s:25',
    call: 'QQ:50, JJ, TT, 99:75, 88:50, 77:25, AKo:25, AQs, AJs:75, ATs:50, KQs, KJs:50, KTs:25, QJs:50, JTs:50, T9s:25, AQo:25',
  },
  'vs3bet:HJ:BTN': {
    raise: 'KK+, QQ:50, AKs, AKo:75, AQs:25, A5s:75, A4s:50, A3s:25',
    call: 'QQ:50, JJ, TT, 99, 88:75, 77:50, 66:25, AKo:25, AQs:75, AJs, ATs:75, A9s:25, KQs, KJs:75, KTs:50, QJs:75, QTs:25, JTs:75, T9s:50, 98s:25, AQo:50',
  },
  'vs3bet:HJ:SB': {
    raise: 'QQ+, JJ:25, AKs, AKo, AQs:25, A5s:75, A4s:50, A3s:25',
    call: 'JJ:75, TT-77, 66:75, 55:50, 44:25, AQs:75, AJs, ATs, A9s:50, A8s:25, KQs, KJs, KTs:75, K9s:25, QJs, QTs:50, JTs, J9s:25, T9s:75, 98s:50, 87s:25, AQo:50, AJo:25, KQo:25',
  },
  'vs3bet:HJ:BB': {
    raise: 'QQ+, JJ:25, AKs, AKo, AQs:25, A5s:75, A4s:75, A3s:25',
    call: 'JJ:75, TT-66, 55:50, 44:50, 33:25, AQs:75, AJs, ATs, A9s:50, A8s:25, KQs, KJs, KTs, K9s:25, QJs, QTs:75, JTs, J9s:25, T9s, 98s:50, 87s:50, 76s:25, AQo:50, AJo:25, KQo:50',
  },
  'vs3bet:CO:BTN': {
    raise: 'QQ+, JJ:25, AKs, AQs:25, AKo, AQo:25, A5s, A4s:50, A3s:25, KJs:25, K9s:25',
    call: 'JJ:75, TT, 99, 88, 77:75, 66:50, 55:25, AQs:75, AJs, ATs, A9s:50, A8s:25, KQs, KJs:75, KTs:75, QJs, QTs:50, JTs, J9s:25, T9s:75, 98s:50, 87s:25, AQo:50, AJo:25, KQo:50',
  },
  'vs3bet:CO:SB': {
    raise: 'QQ+, JJ:50, AKs, AQs:50, AKo, AQo:50, A5s, A4s:75, A3s:50, K9s:25, Q9s:25',
    call: 'JJ:50, TT-66, 55:75, 44:50, 33:25, 22:25, AQs:50, AJs, ATs, A9s, A8s:50, A7s:25, A6s:25, KQs, KJs, KTs, K9s:50, QJs, QTs, Q9s:25, JTs, J9s:50, T9s, T8s:25, 98s:75, 87s:50, 76s:50, 65s:25, AQo:50, AJo:50, ATo:25, KQo:75, KJo:25',
  },
  'vs3bet:CO:BB': {
    raise: 'QQ+, JJ:50, AKs, AQs:50, AKo, AQo:50, A5s, A4s:75, A3s:50, A2s:25, K9s:25, Q9s:25',
    call: 'JJ:50, TT-55, 44:75, 33:50, 22:50, AQs:50, AJs, ATs, A9s, A8s:75, A7s:50, A6s:25, KQs, KJs, KTs, K9s:75, K8s:25, QJs, QTs, Q9s:50, JTs, J9s:75, T9s, T8s:50, 98s, 97s:25, 87s:75, 76s:75, 65s:50, 54s:25, AQo:50, AJo:75, ATo:25, KQo, KJo:50',
  },
  'vs3bet:BTN:SB': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo, AJo:25, A5s, A4s, A3s:50, A2s:25, K9s:50, K8s:25, Q9s:25, J9s:25, T8s:25, KJo:25',
    call: 'TT:50, 99-22, AJs:50, ATs-A6s, A3s:50, A2s:50, KQs, KJs, KTs, K9s:50, K8s:50, K7s:25, QJs, QTs, Q9s:75, Q8s:25, JTs, J9s:75, J8s:25, T9s, T8s:75, 98s, 97s:50, 87s, 86s:25, 76s, 65s:75, 54s:50, AJo:75, ATo:75, A9o:25, KQo, KJo:75, KTo:25, QJo:50, JTo:25, K7s:50, K6s:25, Q8s:50, J8s:50, T7s:25, 97s:75, 86s:50, 75s:25, 64s:25, A9o:50, KTo:50, QJo:75, QTo:25, JTo:50',
  },
  'vs3bet:BTN:BB': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo, AJo:25, A5s, A4s, A3s:50, A2s:25, K9s:50, K8s:25, Q9s:25, J9s:25, T8s:25, 97s:25, KJo:25',
    call: 'TT:50, 99-22, AJs:50, ATs-A6s, A3s:50, A2s:75, KQs, KJs, KTs, K9s:50, K8s:75, K7s:25, QJs, QTs, Q9s:75, Q8s:50, JTs, J9s:75, J8s:50, T9s, T8s:75, 98s, 97s:75, 87s, 86s:50, 76s, 75s:25, 65s, 54s:75, AJo:75, ATo, A9o:25, KQo, KJo:75, KTo:50, QJo:50, JTo:50, K7s:50, K6s:50, K5s:25, Q8s:75, J8s:75, T7s:50, 96s:50, 86s:75, 75s:50, 64s:50, 53s:25, 43s:25, A9o:50, A8o:25, KTo:75, QJo:75, QTo:50, JTo:75, T9o:25',
  },
  'vs3bet:SB:BB': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo, A5s, A4s:75, A3s:50, A2s:25, K9s:25, K8s:25, Q9s:25, J9s:25, KJo:25, KTo:25',
    call: 'TT:50, 99-22, AJs:50, ATs-A6s, A4s:25, A3s:50, A2s:75, KQs, KJs, KTs, K9s:75, K8s:50, K7s:25, QJs, QTs, Q9s:75, Q8s:25, JTs, J9s:75, J8s:25, T9s, T8s:75, 98s, 97s:50, 87s, 86s:25, 76s, 65s:75, 54s:50, AJo, ATo, A9o:50, KQo, KJo:75, KTo:50, QJo:75, QTo:25, JTo:50',
  },

  // ───────────────────────────── v2: vs limpers ─────────────────────────────
  // APPROXIMATIONS. Iso-raise ≈ your opening range (a bit tighter vs 2 limpers);
  // overlimp ("call") only with small pairs and suited aces/connectors that like multiway pots.
  'vsLimp:HJ:UTG': {
    raise: '55+, 44:50, A2s+, K8s+, Q9s+, J9s+, T9s, 98s:50, ATo+, KJo+, KTo:50, QJo:50',
    call: '44:50, 33:50, 22:50, 87s:25, 76s:25, 65s:25',
  },
  'vsLimp:CO:UTG': {
    raise: '44+, 33:50, A2s+, K7s+, K6s:50, Q9s+, Q8s:50, J9s+, T9s, T8s:50, 98s, 87s:50, A9o+, KTo+, QTo+, JTo:50',
    call: '33:50, 22, 87s:50, 76s, 65s, 54s:50, 97s:25',
  },
  'vsLimp:BTN:UTG': {
    raise: '22+, A2s+, K2s+, Q6s+, J7s+, T7s+, 97s+, 87s, 76s, 65s:50, A4o+, K9o+, Q9o+, J9o+, T9o',
    call: '65s:50, 54s:50, 86s:25, 75s:25, 64s:25',
  },
  'vsLimp:BTN:CO': {
    raise: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 86s+, 75s+, 65s, 54s:50, A2o+, K8o+, Q9o+, J9o+, T9o, 98o:50',
    call: '54s:50, 64s:50, 53s:50, 43s:25',
  },
  'vsLimp:SB:UTG': {
    raise: '66+, 55:50, A8s+, A5s, A4s:50, KTs+, QTs+, JTs, AJo+, KQo',
    call: '55:50, 44-22, A7s-A6s, A4s:50, A3s, A2s, J9s:50, T9s, 98s, 87s, 76s, 65s, 54s:50',
  },
  'vsLimp:SB:BTN': {
    raise: '55+, A7s+, A5s, A4s:50, K9s+, QTs+, JTs, ATo+, KJo+, QJo:50',
    call: '44-22, A6s, A4s:50, A3s, A2s, J9s:50, T9s, T8s:50, 98s, 97s:50, 87s, 76s, 65s, 54s',
  },
  'vsLimp:CO:UTG+HJ': {
    raise: '66+, AJs+, ATs:75, A5s:50, KQs, KJs:75, AQo+, AJo:50, KQo:50',
    call: '55-22, A9s-A6s:50, A5s:50, A4s-A2s:75, JTs, T9s, 98s, 87s, 76s, 65s:50',
  },
  'vsLimp:BTN:UTG+HJ': {
    raise: '55+, ATs+, A5s:50, KJs+, QJs:50, AJo+, KQo',
    call: '44-22, A9s-A2s, A5s:50, QJs:50, JTs, T9s, 98s, 87s, 76s, 65s, 54s:50',
  },
  'vsLimp:BTN:HJ+CO': {
    raise: '55+, A9s+, A5s:50, KTs+, QTs+, JTs:50, ATo+, KJo+',
    call: '44-22, A8s-A6s, A5s:50, A4s-A2s, JTs:50, T9s, 98s, 87s, 76s, 65s, 54s',
  },
  'vsLimp:SB:UTG+BTN': {
    raise: '77+, AJs+, A5s:25, KQs, AQo+',
    call: '66-22, ATs-A6s, A5s:75, A4s-A2s, QJs, JTs, T9s, 98s, 87s, 76s, 65s, 54s',
  },

  // ───────────────────────────── v2: BB vs limpers ──────────────────────────
  // APPROXIMATIONS. "raise" = raise for value (+ a few bluffs); everything else CHECKS.
  'bbVsLimp:BB:UTG': {
    raise: 'TT+, 99:50, AQs+, AJs:50, AKo, AQo:50, KQs:50, A5s:25',
  },
  'bbVsLimp:BB:CO': {
    raise: '99+, 88:50, AJs+, ATs:50, AQo+, AJo:50, KQs, KJs:50, KQo:50, A5s:50, A4s:25, 76s:25, 65s:25',
  },
  'bbVsLimp:BB:BTN': {
    raise: '88+, 77:50, ATs+, A9s:50, AJo+, ATo:50, KJs+, KTs:50, QJs:50, KQo, KJo:50, A5s:50, A4s:50, 87s:25, 76s:25, 65s:25',
  },
  'bbVsLimp:BB:SB': {
    raise: '77+, 66:50, A8s+, A5s-A2s:50, A9o+, A8o:50, K9s+, KTo+, Q9s+, QJo, J9s+, T9s, 98s:50, 87s:50, 76s:50, K5s:25, Q6s:25, J7s:25, T7s:25, 96s:25, 85s:25',
  },
  'bbVsLimp:BB:UTG+BTN': {
    raise: 'JJ+, TT:50, AQs+, AKo, AQo:50',
  },
  'bbVsLimp:BB:CO+SB': {
    raise: 'TT+, 99:50, AJs+, AQo+, KQs:50, A5s:25',
  },

  // ───────────────────────────── v2: squeeze ────────────────────────────────
  // APPROXIMATIONS. Tighter than vs a single open (two players can have a hand), polar-ish.
  'squeeze:CO:UTG+HJ': {
    raise: 'QQ+, JJ:25, AKs, AKo:75, A5s:50, A4s:25',
    call: 'JJ:75, TT, 99:50, 88:25, 77:25, AQs:50, AJs:50, KQs:50, QJs:25, JTs:50, T9s:25',
  },
  'squeeze:BTN:UTG+CO': {
    raise: 'QQ+, JJ:50, AKs, AKo, AQs:50, A5s:50, A4s:50, KQs:25',
    call: 'JJ:50, TT-77, 66:50, 55:50, AQs:50, AJs, ATs:50, KQs:75, KJs:50, QJs:75, JTs, T9s:75, 98s:50, 87s:50, 76s:50',
  },
  'squeeze:BTN:HJ+CO': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo:50, A5s, A4s:50, KQs:50, KJs:25, 76s:25, 65s:25',
    call: 'TT:50, 99-55, 44:50, 33:50, AJs:50, ATs, A9s:50, KQs:50, KJs:75, KTs:50, QJs, QTs:50, JTs, T9s, 98s:75, 87s:75, 76s:50, 65s:50, AQo:25',
  },
  'squeeze:SB:HJ+BTN': {
    raise: 'JJ+, TT:50, AKs, AQs, AJs:50, AKo, AQo:50, A5s:75, A4s:50, KQs:50',
    call: 'TT:25, 99:25, 88:25, 77:25, AJs:25, KQs:25, T9s:25',
  },
  'squeeze:SB:CO+BTN': {
    raise: 'TT+, 99:50, AKs, AQs, AJs, ATs:50, AKo, AQo, AJo:25, A5s, A4s:75, A3s:50, KQs, KJs:50, QJs:25, 98s:25, 87s:25',
    call: '99:25, 88:50, 77:50, 66:25, ATs:25, KJs:25, JTs:50, T9s:50, 98s:25',
  },
  'squeeze:BB:CO+BTN': {
    raise: 'TT+, AKs, AQs, AJs:50, AKo, AQo:50, A5s, A4s:50, KQs:50, K9s:25, 76s:25, 65s:25',
    call: '99-22, AJs:50, ATs-A6s, A4s:50, A3s, A2s, KQs:50, KJs, KTs, K9s:75, QJs, QTs, Q9s:50, JTs, J9s, T9s, T8s:50, 98s, 97s:50, 87s, 86s:25, 76s:75, 65s:75, 54s:75, AQo:50, AJo, ATo:50, KQo, KJo:50, QJo:50',
  },
  'squeeze:BB:BTN+SB': {
    raise: 'TT+, 99:50, AJs+, ATs:50, AKo, AQo, AJo:25, A5s, A4s:75, A3s:50, KQs, KJs:50, K9s:25, Q9s:25, 87s:25, 76s:25',
    call: '99:50, 88-22, ATs:50, A9s-A6s, A4s:25, A3s:50, A2s, KJs:50, KTs, K9s:75, K8s:50, QJs, QTs, Q9s:75, JTs, J9s, T9s, T8s, 98s, 97s, 87s:75, 86s:50, 76s:75, 75s:50, 65s, 54s, AJo:75, ATo, A9o:50, KQo, KJo, KTo:50, QJo, QTo:50, JTo:50',
  },

  // ───────────────────────────── v2: facing a 4-bet (hero 3-bet) ────────────
  // APPROXIMATIONS. At 100bb you mostly jam or fold; flat only hands that play well.
  // Only hands in hero's 3-bet range (vsOpen / bbDefense "raise") may continue.
  'vs4bet:CO:HJ': {
    allin: 'KK+, AKs, AKo:50, QQ:25',
    call: 'QQ:75, JJ:75, TT:25, AQs:50, AKo:50, KQs:25',
  },
  'vs4bet:BTN:HJ': {
    allin: 'KK+, AKs, AKo:50, QQ:25',
    call: 'QQ:75, JJ, AQs, AKo:50, KQs:50, A5s:25',
  },
  'vs4bet:BTN:CO': {
    allin: 'KK+, QQ:50, AKs, AKo:75, A5s:25',
    call: 'QQ:50, JJ, TT:75, AQs:75, AKo:25, KQs:50, AJs:25',
  },
  'vs4bet:SB:CO': {
    allin: 'KK+, QQ:75, AKs, AKo, A5s:25',
    call: 'QQ:25, JJ:75, TT:50, AQs:50, KQs:25, AJs:25',
  },
  'vs4bet:SB:BTN': {
    allin: 'QQ+, JJ:50, AKs, AKo, AQs:50, A5s:25, A4s:25',
    call: 'JJ:50, TT:75, 99:25, AQs:50, AJs:25, KQs:50, QJs:25, JTs:25',
  },
  'vs4bet:BB:BTN': {
    allin: 'QQ+, JJ:50, AKs, AKo, A5s:25',
    call: 'JJ:50, TT:75, 99:25, AQs, AJs:50, KQs:50, AQo:25',
  },
  'vs4bet:BB:SB': {
    allin: 'QQ+, JJ:50, AKs, AKo, A5s:25',
    call: 'JJ:50, TT, 99:50, AQs, AJs:75, ATs:25, KQs:75, KJs:25, AQo:50, AJo:25, 86s:25',
  },

  // ───────────────────────────── v2: cold 4-bet ─────────────────────────────
  // APPROXIMATIONS. Kept simple: cold 4-bet or fold (no flats). Very tight + a few A5s/A4s bluffs.
  'cold4bet:CO:UTG+HJ': {
    raise: 'KK+, AKs, QQ:25, AKo:50, A5s:25',
  },
  'cold4bet:BTN:UTG+CO': {
    raise: 'KK+, AKs, AKo:50, QQ:25, A5s:25',
  },
  'cold4bet:BTN:HJ+CO': {
    raise: 'QQ+, AKs, AKo:75, JJ:25, A5s:50, A4s:25',
  },
  'cold4bet:SB:CO+BTN': {
    raise: 'QQ+, JJ:50, AKs, AKo, AQs:50, A5s:50, A4s:50',
  },
  'cold4bet:BB:CO+BTN': {
    raise: 'QQ+, JJ:50, AKs, AKo, AQs:50, A5s:50, A4s:25',
  },
  'cold4bet:BB:BTN+SB': {
    raise: 'QQ+, JJ:50, TT:25, AKs, AQs, AKo, AQo:25, A5s:75, A4s:50, KQs:25',
  },
};
