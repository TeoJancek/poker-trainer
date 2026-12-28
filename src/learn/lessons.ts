/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  LESSON CONTENT — one object per lesson. The Short stacks and Postflop   │
 * │  tracks have their own files: shortStackLessons.ts, postflopLessons.ts.  │
 * │  Edit or add lessons freely; ids must stay unique (progress is saved     │
 * │  per id). tracks.ts says which track a lesson is in, and the order.      │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * body: plain text. Blank line = new paragraph, "- " = bullet, **bold** = key term. Max ~250 words.
 * visuals: optional diagrams shown under the text (grids, a table, the grid anatomy, bet sizes).
 * intro: the card shown before the quiz — title, what it covers, and 2–3 "What to focus on" points.
 * questions: exactly 5. Each one tests one of the intro's focus points (`point` = its index), and its
 *   feedback adds "Remember from the lesson: …" (`remember`, or that focus point's text).
 *   - hand:   a hand-picked hand in a spot + the correct action (tests check it against rangeData.ts)
 *   - random: a random hand from a drill (at most 2 per quiz)
 *   - choice: multiple choice; `answer` is the index of the correct option
 * practice: the drill behind "Practice this spot" (endless trainer).
 */
import type { HandClass } from '../poker/cards';
import type { DrillConfig } from '../poker/drill';
import type { ActionKind } from '../poker/spots';
import type { PostflopChoice, PostflopDrillConfig } from '../postflop/types';
import { POSTFLOP_LESSONS } from './postflopLessons';
import { SHORT_STACK_LESSONS } from './shortStackLessons';

export type LessonVisual =
  | { kind: 'table'; spotId: string; caption?: string }
  | { kind: 'grid'; spotIds: string[]; caption?: string }
  | { kind: 'anatomy'; caption?: string }
  | { kind: 'sizes'; caption?: string }
  /** Example flops (card codes such as "Ah7c2d") with their texture. */
  | { kind: 'boards'; boards: string[]; caption?: string }
  /** Pot odds per bet size. */
  | { kind: 'potOdds'; caption?: string };

export interface QuizIntro {
  title: string;
  /** One or two lines: what the quiz covers. */
  covers: string;
  /** 2–3 key points from the lesson. Every one is tested by at least one question. */
  focus: string[];
}

interface QuestionBase {
  /** Index into intro.focus: the lesson point this question tests. */
  point: number;
  /** Feedback line after "Remember from the lesson:" (defaults to the focus point). */
  remember?: string;
}

export type QuizQuestion =
  | (QuestionBase & { kind: 'hand'; spotId: string; hand: HandClass; answer: ActionKind })
  | (QuestionBase & { kind: 'random'; drill: DrillConfig })
  /** A fixed postflop scenario; the coach must grade every listed answer Good. */
  | (QuestionBase & { kind: 'postflop'; scenarioId: string; answers: PostflopChoice[] })
  | (QuestionBase & { kind: 'choice'; prompt: string; options: string[]; answer: number; explanation: string });

export interface Lesson {
  id: string;
  title: string;
  /** One line shown in the lesson list. */
  summary: string;
  body: string;
  visuals?: LessonVisual[];
  intro: QuizIntro;
  questions: QuizQuestion[];
  practice: DrillConfig;
  /** Set on postflop lessons: "Practice this spot" opens this postflop drill instead of `practice`. */
  postflopPractice?: PostflopDrillConfig;
}

export const LESSONS: Lesson[] = [
  {
    id: 'positions-grid',
    title: 'Positions and the hand grid',
    summary: 'Who acts when, and how to read a 13×13 range chart.',
    body: `A 6-max table has six **positions**. Preflop the action starts left of the big blind: **UTG** (under the gun), **HJ** (hijack), **CO** (cutoff), **BTN** (button), then the **SB** and **BB** (small and big blind). After the flop the blinds act first and the button always acts last.

Acting last is a huge edge: you see what everyone else did before you decide. That’s called being **in position**. The later your seat, the more hands you can profitably play.

There are 1,326 ways to be dealt two cards, but only **169 hand classes**. The grid shows all of them:
- The **diagonal** holds the **pairs** (AA down to 22) — 6 combos each.
- Above the diagonal are **suited** hands (AKs) — 4 combos each.
- Below it are **offsuit** hands (AKo) — 12 combos each.

Offsuit hands are three times as common as their suited version but play worse, because suited cards can make flushes.

A **range** is the set of hands you play in a spot. Throughout this app, colors show the action: **red/orange = raise**, **green = call**, **dark grey = fold**. A cell split into colors is a **mixed** hand that is played more than one way.`,
    visuals: [
      { kind: 'table', spotId: 'RFI:UTG', caption: 'The six seats. UTG acts first preflop; the button (D) acts last after the flop.' },
      { kind: 'anatomy', caption: 'Pairs on the diagonal, suited hands top-right, offsuit hands bottom-left.' },
    ],
    intro: {
      title: 'Quiz: Positions and the grid',
      covers: '5 questions: three about the seats and the hand grid, then two opening decisions with the same hand from different seats.',
      focus: [
        'The button acts last after the flop; the blinds act first',
        'Pairs sit on the diagonal, suited hands above it, offsuit hands below',
        'The later your seat, the more hands you can play',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'Which position acts last after the flop?',
        options: ['UTG', 'Big blind', 'Button', 'Small blind'],
        answer: 2,
        explanation: 'After the flop the small blind acts first and the button always acts last — that’s why it is the best seat at the table.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'Where are the suited hands (like AKs) in the 13×13 grid?',
        options: ['On the diagonal', 'Above the diagonal (top-right)', 'Below the diagonal (bottom-left)'],
        answer: 1,
        explanation: 'The diagonal holds the pairs, suited hands are in the top-right triangle and offsuit hands in the bottom-left.',
        point: 1,
      },
      {
        kind: 'choice',
        prompt: 'How many card combinations make up an offsuit hand such as AKo?',
        options: ['4', '6', '12', '16'],
        answer: 2,
        explanation: 'An offsuit hand has 12 combos, a suited hand 4 and a pair 6. Offsuit hands are three times as common as their suited version.',
        point: 1,
      },
      { kind: 'hand', spotId: 'RFI:BTN', hand: 'KTo', answer: 'raise', point: 2, remember: 'On the button only the blinds are left to act, so even KTo is an easy open.' },
      { kind: 'hand', spotId: 'RFI:UTG', hand: 'KTo', answer: 'fold', point: 2, remember: 'The same KTo that opens on the button is a fold UTG: five players are still to act behind you.' },
    ],
    practice: { spotTypes: ['RFI'], positions: [], pureOnly: true, simple: true },
  },
  {
    id: 'rfi',
    title: 'Opening when folded to you (RFI)',
    summary: 'Raise or fold — and why ranges widen toward the button.',
    body: `When everyone folds to you, you are **raising first in (RFI)**. The rule is simple: **raise or fold — don’t limp**. Raising gives you two ways to win: everyone folds, or you play the pot with the initiative.

How many hands should you open? It depends on how many players are **left to act behind you**. Each of them could wake up with a strong hand, and the blinds will often be out of position against you.
- **UTG**: five players behind → about **17%** of hands (good pairs, strong aces, suited broadways).
- **HJ**: ~21%. **CO**: ~28%.
- **BTN**: only the blinds left and you’ll have position → about **45%**.
- **SB**: only the BB left, but you’re out of position → wide, a bit tighter than the button.

Notice what gets added as you move toward the button: weaker suited aces, suited connectors, and offsuit broadways like KJo and QTo. Hands with **playability** (straights, flushes) and **high cards** are the first additions; weak offsuit hands like J7o stay folds almost everywhere.

Compare the UTG and BTN grids — same cards, very different ranges.`,
    visuals: [{ kind: 'grid', spotIds: ['RFI:UTG', 'RFI:BTN'], caption: 'Same cards, very different ranges: the button opens almost three times as many hands as UTG.' }],
    intro: {
      title: 'Quiz: Opening when folded to you',
      covers: '5 hands. It folds to you in UTG, HJ, CO or BTN — open (raise) or fold.',
      focus: [
        'Raise or fold — never limp when it folds to you',
        'Ranges get wider toward the button',
        'Suited hands are playable more often than offsuit',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'RFI:UTG', hand: 'QJo', answer: 'fold', point: 1, remember: 'UTG opens only about 17% of hands. QJo is an easy open on the button, but a fold here.' },
      { kind: 'hand', spotId: 'RFI:HJ', hand: 'A5s', answer: 'raise', point: 2, remember: 'Suited aces make flushes and wheel straights, so A5s opens from the HJ…' },
      { kind: 'hand', spotId: 'RFI:HJ', hand: 'A5o', answer: 'fold', point: 2, remember: '…while A5o, the same cards without the flush potential, is a fold.' },
      { kind: 'hand', spotId: 'RFI:UTG', hand: 'TT', answer: 'raise', point: 0, remember: 'A strong hand gets a raise, even from the first seat — never a limp.' },
      { kind: 'random', drill: { spotTypes: ['RFI'], positions: ['HJ', 'CO', 'BTN'], pureOnly: true }, point: 1 },
    ],
    practice: { spotTypes: ['RFI'], positions: [] },
  },
  {
    id: 'sizing',
    title: 'Bet sizing basics',
    summary: 'Opens, 3-bets, 4-bets and the big blind.',
    body: `Everything is measured in **big blinds (bb)**, and stacks are 100bb deep. Raise sizes are **“raise to” totals**: they include chips you already have in front of you. In the big blind, “Raise to 4bb” **adds 3bb**, because your 1bb blind counts. Each button shows both numbers.

- **Open**: 2.5bb (3bb from the SB, because you’ll be out of position and the pot is smaller relative to your raise).
- **3-bet** (a re-raise of the open): about **3x the open in position** (7.5bb) and bigger **out of position**: 10bb from the blinds, to make calling less attractive.
- **4-bet**: about **2.2x the 3-bet in position**, 2.5x out of position (roughly 19–25bb).
- A **5-bet** at 100bb is simply **all-in**.
- **Iso-raise** vs limpers: 3.5bb + 1bb per extra limper (+1bb from the SB).
- **Squeeze**: your normal 3-bet + one extra open size per caller.

Why does size matter? Bigger bets give opponents a worse price to call, but risk more when you’re wrong. Use the same size with strong hands and bluffs, so opponents can’t read your hand from your bet.

The **big blind** has already put 1bb in. When it calls an open of 2.5bb it only pays 1.5bb more, which is why it can defend so many hands (more in “Pot odds and equity basics”).`,
    visuals: [{ kind: 'sizes', caption: 'The sizes used throughout the trainer, as “raise to” totals.' }],
    intro: {
      title: 'Quiz: Bet sizing',
      covers: '5 questions: three about standard sizes and two 3-bet decisions — watch the size on each button.',
      focus: [
        'Opens are 2.5bb (3bb from the small blind)',
        '3-bets are about 3x in position and bigger (10bb) from the blinds',
        'The BB only has to add 1.5bb to call a 2.5bb open',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'It folds to you in the CO. What’s a standard open size?',
        options: ['2bb', '2.5bb', '3.5bb', '4bb'],
        answer: 1,
        explanation: 'At 100bb, 2.5bb is the standard open from every seat except the small blind (3bb).',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'The CO opens to 2.5bb. What’s a standard 3-bet size from the button?',
        options: ['5bb', '7.5bb', '10bb', '12.5bb'],
        answer: 1,
        explanation: 'In position you 3-bet about 3x the open: 3 × 2.5bb = 7.5bb.',
        point: 1,
      },
      { kind: 'hand', spotId: 'vsOpen:SB:BTN', hand: 'A9s', answer: 'raise', point: 1, remember: 'Out of position the 3-bet is bigger — 10bb from the small blind instead of 7.5bb.' },
      {
        kind: 'choice',
        prompt: 'The button opens to 2.5bb and the SB folds. How much more does the big blind have to put in to call?',
        options: ['1bb', '1.5bb', '2.5bb', '3.5bb'],
        answer: 1,
        explanation: 'The BB already has 1bb in the pot, so calling a 2.5bb open costs only 1.5bb more.',
        point: 2,
      },
      { kind: 'hand', spotId: 'vsOpen:BTN:CO', hand: 'KK', answer: 'raise', point: 1, remember: 'In position you 3-bet about 3x the open: 7.5bb here.' },
    ],
    practice: { spotTypes: ['RFI', 'vsOpen'], positions: [], pureOnly: true },
  },
  {
    id: 'pot-odds',
    title: 'Pot odds and equity basics',
    summary: 'What a call costs, and how often you need to win.',
    body: `Every call has a price. Two numbers tell you if it’s worth paying.

**Equity** is how often your hand wins if all the cards are dealt. A few before the flop:
- A **pair against two higher cards** (QQ vs AK) is close to a coin flip: a bit over **50%** for the pair.
- A **higher pair against a lower pair** (KK vs 88) wins about **80%**.
- **AK against AQ** wins about **75%**. AQ is **dominated**: it shares the ace and has the worse second card.

**Pot odds** are the price: what you pay, divided by the pot after you call. If you call 1bb and the final pot is 4bb, you need 1 ÷ 4 = **25%** equity. The cheaper the call, the less often you need to win.

The rule: call when your equity is higher than the price, fold when it’s lower.

This is why the **big blind** defends so many hands. You already have 1bb in the pot. When the button raises to 2.5bb and the small blind folds, you pay 1.5bb to play for a pot of 5.5bb, so you need about **27%**. Many weak-looking hands have that.

But price isn’t everything. You act first after the flop, so you won’t always reach the end of the hand. That’s why the worst hands are still folds, even at a good price.`,
    visuals: [
      { kind: 'potOdds', caption: 'The bigger the bet, the more equity you need to call.' },
      { kind: 'grid', spotIds: ['bbDefense:BB:BTN'], caption: 'A good price lets the big blind defend a wide range against the button.' },
    ],
    intro: {
      title: 'Quiz: Pot odds and equity',
      covers: '5 questions: three about prices and equity, then two hands in the big blind.',
      focus: [
        'Pot odds = what you pay, divided by the pot after you call',
        'Equity is how often you win; a dominated hand has little of it',
        'A good price lets you play more hands, but not every hand',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'You pay 2bb to call and the pot will then be 10bb. How much equity do you need?',
        options: ['10%', '20%', '25%', '50%'],
        answer: 1,
        explanation: 'What you pay divided by the pot after you call: 2 ÷ 10 = 20%.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'You’re all-in before the flop with QQ against AK. Roughly how often do you win?',
        options: ['About 30%', 'A bit over 50%', 'About 80%', 'About 95%'],
        answer: 1,
        explanation: 'A pair against two higher cards is close to a coin flip, with the pair slightly ahead.',
        point: 1,
      },
      {
        kind: 'choice',
        prompt: 'Which hand is in the worst shape against AK?',
        options: ['77', 'AQ', 'T9 suited', 'QQ'],
        answer: 1,
        explanation: 'AQ is dominated: when an ace comes, AK still has the better second card. It wins only about 25%, while T9 suited wins about 40% and the pairs a bit over half.',
        point: 1,
      },
      { kind: 'hand', spotId: 'bbDefense:BB:BTN', hand: '98s', answer: 'call', point: 2, remember: 'You need about 27% and a hand like 98s has more than that, even against a good range.' },
      { kind: 'hand', spotId: 'bbDefense:BB:BTN', hand: '72o', answer: 'fold', point: 2, remember: 'A good price doesn’t save the worst hands: 72o rarely makes anything you can take to the end.' },
    ],
    practice: { spotTypes: ['bbDefense'], positions: [], pureOnly: true, simple: true },
  },
  {
    id: 'vs-open',
    title: 'Facing an open',
    summary: 'Call, 3-bet or fold?',
    body: `Someone opened and it’s your turn. You have three options: **fold**, **call** (a **cold call**) or **3-bet**.

Start with **who opened**. An UTG open is strong, so you need a strong hand to continue. A CO or BTN open is wide, so you can continue — and 3-bet — much more.

Then think about **your position**:
- **In position** (e.g. on the button vs a CO open) calling is attractive: you’ll act last on every street.
- **From the small blind** you’ll be out of position and the BB can still squeeze behind you, so modern strategy is mostly **3-bet or fold**.
- From the HJ/CO there are still players behind you, so cold calling is risky — they can squeeze.

What goes where?
- **3-bet for value**: the top of your range — big pairs, AK, AQ.
- **3-bet as a bluff**: hands with **blockers** and playability, like **A5s–A4s**. The ace makes AA/AK less likely, and the wheel straight gives backup equity.
- **Call**: medium pairs, suited broadways and suited connectors that play well post-flop.
- **Fold**: weak offsuit hands and anything dominated by the opener’s range (KJo vs UTG).`,
    visuals: [{ kind: 'grid', spotIds: ['vsOpen:BTN:CO'], caption: 'Button vs a Cutoff open: 3-bet (orange), call (green), fold (grey).' }],
    intro: {
      title: 'Quiz: Facing an open',
      covers: '5 hands. Someone opened before you — fold, call or 3-bet.',
      focus: [
        'Against an early-position open you need a stronger hand',
        'In position you can call; from the small blind it’s mostly 3-bet or fold',
        '3-bet your best hands plus some suited-ace bluffs like A5s',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'vsOpen:HJ:UTG', hand: 'KQo', answer: 'fold', point: 0, remember: 'UTG’s range is strong, so KQo is often dominated (by AK, AQ, KK). Fold it.' },
      { kind: 'hand', spotId: 'vsOpen:BTN:CO', hand: '88', answer: 'call', point: 1, remember: 'On the button you’ll have position on every street, so a medium pair is a comfortable call.' },
      { kind: 'hand', spotId: 'vsOpen:SB:BTN', hand: 'KTs', answer: 'raise', point: 1, remember: 'From the small blind you’d be out of position with the BB behind you, so play 3-bet or fold.' },
      { kind: 'hand', spotId: 'vsOpen:BTN:CO', hand: 'A5s', answer: 'raise', point: 2, remember: 'A5s is the classic 3-bet bluff: the ace blocks AA/AK and it can still make a flush or a wheel.' },
      { kind: 'random', drill: { spotTypes: ['vsOpen'], positions: [], pureOnly: true }, point: 0 },
    ],
    practice: { spotTypes: ['vsOpen'], positions: [] },
  },
  {
    id: 'bb-defense',
    title: 'BB defense and pot odds',
    summary: 'Why the big blind defends so wide.',
    body: `In the big blind you have already invested **1bb**, and you **close the action** — nobody can raise behind you. That makes calling cheap.

Example: the button opens to 2.5bb and the SB folds. The pot is 2.5 + 0.5 + 1 = **4bb**, and you need to call **1.5bb**. After your call the pot is 5.5bb, so you need to win just **1.5 ÷ 5.5 ≈ 27%** of the time to break even. Those are your **pot odds**.

Most hands have more than 27% equity against a wide button range, which is why the BB defends a huge part of its range — around **half of all hands** vs a button open. Even hands like K5s, J7s or Q9o become calls.

But equity isn’t everything: you’ll be **out of position**, so you won’t realize all of it. That’s why:
- Defend **tighter vs early positions** (UTG’s range is strong) and **wider vs late positions**.
- Prefer **suited** and **connected** hands; fold the weakest offsuit junk.
- **3-bet** your best hands and some suited bluffs, to take the initiative.

Against the SB (3bb open) you even have **position**, so you defend wider still.`,
    visuals: [{ kind: 'grid', spotIds: ['bbDefense:BB:UTG', 'bbDefense:BB:BTN'], caption: 'The BB defends far wider against a button open than against UTG.' }],
    intro: {
      title: 'Quiz: BB defense and pot odds',
      covers: '5 questions: two about why the BB defends so wide, then three BB decisions against different openers.',
      focus: [
        'The BB already paid 1bb and closes the action, so calling is cheap',
        'Defend wider against late-position opens than against early ones',
        'Prefer suited and connected hands; fold offsuit junk',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'Why does the big blind defend wider than any other position?',
        options: [
          'It already has 1bb in and closes the action, so it gets a great price',
          'The big blind always has position after the flop',
          'Opens from the button are always bluffs',
          'Folding the big blind is against the rules',
        ],
        answer: 0,
        explanation: 'The BB only adds 1.5bb to a 2.5bb open and nobody can raise behind it. That cheap price makes many hands profitable calls — even though it plays out of position.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'BTN opens to 2.5bb and the SB folds. You call 1.5bb into a final pot of 5.5bb. Roughly what share of the time do you need to win to break even?',
        options: ['15%', '27%', '40%', '50%'],
        answer: 1,
        explanation: 'Pot odds: 1.5 ÷ 5.5 ≈ 27%. Most hands have more equity than that against a wide button range.',
        point: 0,
      },
      { kind: 'hand', spotId: 'bbDefense:BB:BTN', hand: 'K5s', answer: 'call', point: 1, remember: 'Against a wide button open, a suited king like K5s is a clear defend.' },
      { kind: 'hand', spotId: 'bbDefense:BB:UTG', hand: 'K5s', answer: 'fold', point: 1, remember: 'The same K5s folds against UTG: its range is much stronger, so you defend far tighter.' },
      { kind: 'hand', spotId: 'bbDefense:BB:BTN', hand: 'T6o', answer: 'fold', point: 2, remember: 'Even with a great price, weak offsuit hands like T6o realize too little of their equity out of position.' },
    ],
    practice: { spotTypes: ['bbDefense'], positions: [] },
  },
  {
    id: 'vs-3bet',
    title: 'Facing a 3-bet',
    summary: 'Defend your opens without overplaying.',
    body: `You opened and someone **3-bet**. Now you choose: **fold**, **call** or **4-bet**.

You can’t fold everything — if you did, opponents could 3-bet you with any two cards. A rough guide is to continue with **35–50%** of your opening range. But your continuing hands must be the **best part** of your range.

Key factors:
- **Your position vs the 3-bettor.** Against a 3-bet from the blinds you’ll be **in position**, so you can call more (pairs, suited broadways, suited connectors). Against a 3-bet from a later seat you’ll be **out of position**, so continue tighter.
- **Who 3-bet.** Blind 3-bets are wider than a 3-bet from the button or cutoff.
- **Your opening position.** UTG opens are strong, but its continuing range is narrow. Button opens are wide, so they fold a bigger share.

What goes where?
- **4-bet for value**: QQ+, AK.
- **4-bet bluff**: suited aces like **A5s** (blocking AA/AK).
- **Call**: hands that play well post-flop — JJ–77, AQ, AJs, KQs, suited connectors in position.
- **Fold**: weak offsuit hands, small pairs out of position, weak suited kings.`,
    visuals: [{ kind: 'grid', spotIds: ['vs3bet:BTN:BB'], caption: 'Button open vs BB 3-bet: 4-bet (orange), call (green).' }],
    intro: {
      title: 'Quiz: Facing a 3-bet',
      covers: '5 hands. You opened and got 3-bet — fold, call or 4-bet.',
      focus: [
        'Keep only the best part of your opening range',
        'Pairs and suited hands that play well call; weak offsuit hands fold',
        '4-bet your premiums, plus a few A5s-type bluffs',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'vs3bet:CO:BTN', hand: 'KJo', answer: 'fold', point: 0, remember: 'KJo was a fine open, but it’s the weak end of your range once the button 3-bets.' },
      { kind: 'hand', spotId: 'vs3bet:BTN:BB', hand: '99', answer: 'call', point: 1, remember: 'A medium pair plays well in position against a 3-bet: call and hit sets, or win against overcards.' },
      { kind: 'hand', spotId: 'vs3bet:BTN:BB', hand: 'K9o', answer: 'fold', point: 1, remember: 'Weak offsuit hands like K9o are the first folds vs a 3-bet, even from the button.' },
      { kind: 'hand', spotId: 'vs3bet:UTG:BB', hand: 'AA', answer: 'raise', point: 2, remember: 'Premiums 4-bet for value — let your opponent put more money in with worse hands.' },
      { kind: 'hand', spotId: 'vs3bet:BTN:BB', hand: 'A5s', answer: 'raise', point: 2, remember: 'A5s works as a 4-bet bluff: the ace blocks AA and AK, and it’s too weak to call.' },
    ],
    practice: { spotTypes: ['vs3bet'], positions: [] },
  },
  {
    id: 'limpers',
    title: 'Playing against limpers',
    summary: 'Iso-raise, overlimp or fold.',
    body: `At low stakes many players **limp** (just call 1bb) instead of raising. Limpers usually hold **weak, capped ranges** — with strong hands they would have raised.

Your options:
- **Iso-raise** to isolate the limper: 3.5bb + 1bb per extra limper, +1bb from the SB. You often win the pot right away, and otherwise you play heads-up, often **in position**, with the **initiative**. Your iso range is roughly your **opening range**, a bit tighter vs two limpers.
- **Overlimp** (call 1bb behind): only with hands that love cheap multiway pots — **small pairs** (set mining), **suited aces** and **suited connectors**. Never overlimp strong hands; raise them.
- **Fold**: weak offsuit hands. Limping behind with KTo just creates a multiway pot where you’re often dominated.

**In the big blind** vs limpers you can **check** and see a free flop — so **never fold**. Raise your strong hands (about 4bb + 1bb per extra limper) to punish the limpers, and check everything else.

From the **small blind** you’re out of position, so iso-raise tighter and bigger, and complete more speculative suited hands.`,
    visuals: [
      { kind: 'table', spotId: 'vsLimp:BTN:UTG+HJ', caption: 'UTG and HJ limp, it’s your turn on the button.' },
      { kind: 'grid', spotIds: ['vsLimp:BTN:UTG'], caption: 'Button vs one UTG limper: iso-raise (orange), overlimp (green).' },
    ],
    intro: {
      title: 'Quiz: Playing against limpers',
      covers: '5 hands: one or two players limped. Fold, overlimp or iso-raise — or, in the big blind, check or raise.',
      focus: [
        'Iso-raise about your opening range (a bit wider), and tighten up vs two limpers',
        'Overlimp only small pairs and suited aces or connectors, mostly multiway',
        'In the BB vs limps you never fold: raise strong hands, check the rest',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'vsLimp:BTN:UTG', hand: 'A9o', answer: 'raise', point: 0, remember: 'Limpers are usually weak. On the button, iso-raise about your opening range to play them heads-up in position.' },
      { kind: 'hand', spotId: 'vsLimp:BTN:UTG+HJ', hand: '44', answer: 'call', point: 1, remember: 'With two limpers a small pair can overlimp cheaply and hope to hit a set in a multiway pot.' },
      { kind: 'hand', spotId: 'vsLimp:BTN:UTG+HJ', hand: 'K9o', answer: 'fold', point: 0, remember: 'Against two limpers you iso tighter (and bigger), so K9o — an open when folded to you — is a fold.' },
      { kind: 'hand', spotId: 'bbVsLimp:BB:BTN', hand: 'AJo', answer: 'raise', point: 2, remember: 'Raise your strong hands in the BB to punish the limp and build a pot you’re ahead in.' },
      { kind: 'hand', spotId: 'bbVsLimp:BB:UTG', hand: '72o', answer: 'check', point: 2, remember: 'Nobody raised, so the flop is free: check — never fold the big blind vs a limp.' },
    ],
    practice: { spotTypes: ['vsLimp', 'bbVsLimp'], positions: [] },
  },
  {
    id: 'squeeze',
    title: 'Squeezes',
    summary: '3-betting after an open and a call.',
    body: `A **squeeze** is a 3-bet after someone opened and one or more players **called**. Example: HJ opens, CO calls, you 3-bet from the button.

Why it works:
- The caller’s range is **capped** — with their best hands they would have 3-bet.
- The opener is **squeezed** between you and the caller, so they must play tight.
- There’s **dead money** in the pot from the call.

Sizing: your normal 3-bet **plus one open per caller** (7.5bb + 2.5bb = 10bb in position; 12.5bb from the blinds).

But be careful: **two players** can have a strong hand, so your squeeze range is **tighter** than your 3-bet range vs a single open. Build it from:
- **Value**: QQ+, AK, often JJ/TT and AQs.
- **Bluffs**: suited aces (A5s, A4s) and a few suited connectors, which block or play well.

**Calling** (overcalling) is fine **in position** with hands that do well multiway: pairs for set value, suited connectors, suited broadways. **Out of position** in the small blind, prefer squeeze or fold. In the **big blind** you get a great price and close the action, so you can call quite wide.`,
    visuals: [
      { kind: 'table', spotId: 'squeeze:BTN:HJ+CO', caption: 'HJ opens, CO calls — a classic squeeze spot on the button.' },
      { kind: 'grid', spotIds: ['squeeze:BTN:HJ+CO'], caption: 'Squeeze (orange), call (green), fold (grey).' },
    ],
    intro: {
      title: 'Quiz: Squeezes',
      covers: '5 hands. Someone opened and someone else called — fold, call or squeeze.',
      focus: [
        'Squeeze big: your normal 3-bet plus one open per caller',
        'Squeeze strong hands and a few suited-ace bluffs — the caller’s range is capped',
        'Continue tighter than vs a single open: most hands fold',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'squeeze:BTN:HJ+CO', hand: 'A5s', answer: 'raise', point: 1, remember: 'The caller didn’t 3-bet, so they rarely have a monster. A5s makes a good squeeze bluff.' },
      { kind: 'hand', spotId: 'squeeze:BTN:HJ+CO', hand: '99', answer: 'call', point: 2, remember: 'On the button, a medium pair can call and try to hit a set in a multiway pot.' },
      { kind: 'hand', spotId: 'squeeze:BTN:HJ+CO', hand: 'AJo', answer: 'fold', point: 2, remember: 'AJo is sometimes a call vs a single HJ open, but with a caller too it’s a fold.' },
      { kind: 'hand', spotId: 'squeeze:SB:CO+BTN', hand: 'QQ', answer: 'raise', point: 0, remember: 'From the SB the squeeze is 10bb + one 2.5bb open for the caller = 12.5bb.' },
      { kind: 'random', drill: { spotTypes: ['squeeze'], positions: [], pureOnly: true }, point: 1 },
    ],
    practice: { spotTypes: ['squeeze'], positions: [] },
  },
  {
    id: '4bets',
    title: '4-bets and 5-bet all-ins',
    summary: 'High-stakes preflop wars at 100bb.',
    body: `A **4-bet** re-raises a 3-bet; at 100bb stacks the next raise — the **5-bet** — is simply **all-in**.

**Facing a 4-bet** after you 3-bet: about a fifth of your stack is already in the middle, so you are close to **pot-committed** with your best hands.
- **Jam (5-bet all-in)**: **KK+** and **AK**, sometimes QQ. A few **A5s/A4s** jams work as bluffs because the ace **blocks** AA and AK.
- **Call**: strong hands that play well post-flop and don’t want to get it in yet — QQ–TT, AQs, sometimes AKo — more often **in position**.
- **Fold**: the rest of your 3-bet range, including most bluffs. Don’t be stubborn with a 3-bet bluff.

**Cold 4-bet**: someone opened, someone else 3-bet, and you haven’t put money in yet. Two players have shown strength, so you need the **very top** of your range: **QQ+ and AK**, plus a few **A5s**-type blocker bluffs. In this trainer the option is simply **cold 4-bet or fold** — cold calling a 3-bet is rarely good at 100bb.

These spots are rare but expensive: one mistake costs a whole stack, so they’re worth knowing well.`,
    visuals: [{ kind: 'grid', spotIds: ['vs4bet:BTN:CO', 'cold4bet:BTN:HJ+CO'], caption: 'Continuing vs a 4-bet (jam, call or fold) and a cold 4-bet: both are small, premium-heavy ranges.' }],
    intro: {
      title: 'Quiz: 4-bets and 5-bet all-ins',
      covers: '5 hands: three where your 3-bet got 4-bet (fold, call or jam) and two cold 4-bet spots (fold or 4-bet).',
      focus: [
        'Vs a 4-bet, jam your best hands: KK+ and AK',
        'Call with strong hands that play well (JJ–TT, AQs) and fold the rest of your 3-bets',
        'Cold 4-bet or fold: only QQ+, AK and a few blocker bluffs',
      ],
    },
    questions: [
      { kind: 'hand', spotId: 'vs4bet:BTN:CO', hand: 'AKo', answer: 'allin', point: 0, remember: 'AK blocks AA and KK and is happy to get the money in at 100bb: jam.' },
      { kind: 'hand', spotId: 'vs4bet:BTN:CO', hand: 'JJ', answer: 'call', point: 1, remember: 'JJ is too good to fold but doesn’t want to jam into QQ+ and AK: call in position.' },
      { kind: 'hand', spotId: 'vs4bet:BTN:CO', hand: 'KJs', answer: 'fold', point: 1, remember: 'KJs was a fine 3-bet, but against a 4-bet it’s dominated far too often: fold.' },
      { kind: 'hand', spotId: 'cold4bet:BTN:HJ+CO', hand: 'KK', answer: 'raise', point: 2, remember: 'Two players have shown strength, but KK is still one of the best hands: cold 4-bet.' },
      { kind: 'hand', spotId: 'cold4bet:BTN:HJ+CO', hand: 'AQs', answer: 'fold', point: 2, remember: 'Even AQs folds facing an open and a 3-bet — there’s no flat option, and it’s not strong enough to 4-bet.' },
    ],
    practice: { spotTypes: ['vs4bet', 'cold4bet'], positions: [] },
  },
  {
    id: 'mistakes',
    title: 'Common preflop mistakes at low stakes',
    summary: 'The leaks that cost the most — and how to fix them.',
    body: `Most low-stakes money is lost before the flop. Watch out for these:

- **Open-limping.** When folded to you, raise or fold. Limping gives up the initiative and invites everyone in.
- **Playing too many hands early.** UTG is not the button. Hands like KTo, A9o and most small suited connectors are folds from early position.
- **Cold-calling too much.** Calling opens with weak offsuit hands (KTo, QJo vs UTG) gets you **dominated**. Against strong ranges, 3-bet or fold more often.
- **Folding the big blind too much.** You have great pot odds; defend wide, especially vs late-position opens.
- **Never 3-betting light.** If you only 3-bet AA–QQ and AK, observant players fold everything else. Add a few suited-ace bluffs.
- **Overvaluing offsuit aces.** A9o–A2o are often dominated and have no flush potential.
- **Calling 3-bets out of position with weak hands.** Small pairs and offsuit broadways play badly there.
- **Overlimping big hands.** Raise your strong hands against limpers; limp behind only with speculative suited hands and small pairs.
- **Stacking off light.** Facing a 4-bet, hands like AJ, KQ and TT are usually folds or calls, not jams.`,
    intro: {
      title: 'Quiz: Common preflop mistakes',
      covers: '5 questions on the leaks that cost the most: two concept questions and three hands from different chapters.',
      focus: [
        'Don’t open-limp, and don’t play too many hands from early position',
        'Defend your big blind wide against late-position opens',
        'Don’t overvalue offsuit aces or stack off light vs a 4-bet',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'It folds to you in the CO with a hand you want to play. What should you do?',
        options: ['Limp in for 1bb to see a cheap flop', 'Raise to 2.5bb', 'Fold and wait for a premium hand', 'Raise to 6bb'],
        answer: 1,
        explanation: 'When it folds to you, raise or fold. A standard 2.5bb open gives you two ways to win; a limp invites everyone in and gives up the initiative.',
        point: 0,
      },
      { kind: 'hand', spotId: 'RFI:UTG', hand: 'A9o', answer: 'fold', point: 0, remember: 'UTG is not the button: offsuit hands like A9o are folds from the first seat.' },
      { kind: 'hand', spotId: 'bbDefense:BB:BTN', hand: 'Q9o', answer: 'call', point: 1, remember: 'Folding the BB too much is a big leak: Q9o is a clear defend against a button open.' },
      {
        kind: 'choice',
        prompt: 'Why are offsuit aces like A9o–A2o often trouble before the flop?',
        options: [
          'They’re often dominated by better aces and can’t make flushes',
          'An ace is never the best card on the flop',
          'They are too strong to ever fold',
          'They block the big blind',
        ],
        answer: 0,
        explanation: 'When you hit your ace, a better kicker often beats you — and without a suit there’s little extra equity. That’s why A5s is playable where A5o is not.',
        point: 2,
      },
      { kind: 'hand', spotId: 'vs4bet:BTN:CO', hand: '99', answer: 'fold', point: 2, remember: 'Don’t stack off light: against a 4-bet, 99 is a fold, not a jam.' },
    ],
    practice: { spotTypes: ['RFI', 'vsOpen', 'bbDefense', 'vs3bet', 'vsLimp', 'bbVsLimp', 'squeeze', 'vs4bet', 'cold4bet'], positions: [], pureOnly: true },
  },
  ...SHORT_STACK_LESSONS,
  ...POSTFLOP_LESSONS,
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

/** The drill used for "Practice this spot". */
export function lessonDrill(lesson: Lesson): DrillConfig {
  return { ...lesson.practice, label: lesson.title };
}

/** The feedback line linking a question back to the lesson. */
export function rememberLine(lesson: Lesson, question: QuizQuestion): string {
  return question.remember ?? lesson.intro.focus[question.point] ?? '';
}
