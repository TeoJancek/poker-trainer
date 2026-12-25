/**
 * The three postflop lessons (appended to LESSONS in lessons.ts; same rules as the lessons there).
 * Postflop questions are fixed scenarios (ids: src/postflop/scenario.ts). A test checks that the coach
 * grades every accepted answer Good, so pick clear hands.
 */
import { POSTFLOP_LESSON_IDS } from '../postflop/types';
import type { Lesson } from './lessons';

export const POSTFLOP_LESSONS: Lesson[] = [
  {
    id: POSTFLOP_LESSON_IDS.equity,
    title: 'Postflop basics: equity and pot odds',
    summary: 'When a call is worth its price.',
    body: `After the flop you only need two numbers to judge a call.

**Equity** is your share of the pot: how often your hand wins if all the cards are dealt. You never see your opponent’s cards, so compare your hand with their whole **range**.

**Pot odds** are the price of a call: the amount to call divided by the pot after you call. The pot is 10bb and they bet 5bb. You call 5bb to win a final pot of 20bb, so you need 5 ÷ 20 = **25%** equity.

The rule is simple:
- More equity than the pot odds: **call** (or raise).
- Less equity: **fold**.

With a **draw**, count your **outs**, the cards that complete it:
- **Flush draw**: 9 outs.
- **Open-ended straight draw**: 8 outs.
- **Gutshot**: 4 outs.

Each out is worth about **2% per card to come**. A flush draw hits on the river about 18 to 20% of the time, and by the river about 35% from the flop.

Two things bend the rule. Out of position you win a bit less than your equity, because you act first without information. With a strong draw you can win a bit more, because you often get paid when you hit.

On the river there are no more cards. A missed draw has almost no equity, so even a small bet is too expensive to call.`,
    visuals: [{ kind: 'potOdds', caption: 'The bigger the bet, the more equity you need to call.' }],
    intro: {
      title: 'Quiz: Equity and pot odds',
      covers: '5 questions: three about prices and outs, then two hands where someone bets into you.',
      focus: [
        'Pot odds = the call divided by the pot after you call',
        'Call when your equity beats the pot odds, fold when it doesn’t',
        'Count outs: each one is worth about 2% per card to come',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'The pot is 10bb and your opponent bets 5bb. How much equity do you need to call?',
        options: ['20%', '25%', '33%', '50%'],
        answer: 1,
        explanation: 'You call 5bb and the final pot is 10 + 5 + 5 = 20bb. 5 ÷ 20 = 25%.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'Your opponent bets the full pot. How often do you need to win?',
        options: ['25%', '33%', '50%', '100%'],
        answer: 1,
        explanation: 'You call 1 pot to win a final pot of 3 pots: theirs, their bet and your call. 1 ÷ 3 is about 33%.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'You have a flush draw on the turn. Roughly how often do you hit on the river?',
        options: ['9%', '19%', '35%', '50%'],
        answer: 1,
        explanation: 'A flush draw has 9 outs. At about 2% each, that is roughly 18 to 20% with one card to come.',
        point: 2,
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:vsCbet:BTNvBB:caller:Ts7s:Qh7d2c:x-b33',
        answers: ['call'],
        point: 1,
        remember: 'A small bet only needs 20% equity. Second pair beats many of the hands that bet here, so it has far more than that.',
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:river:BTNvBB:caller:9h8h:AhKh4c2dJs:x-b33-c/x-b75-c/x-b100',
        answers: ['fold'],
        point: 1,
        remember: 'The draw missed and nine-high beats almost nothing. Without equity there is no good price.',
      },
    ],
    practice: { spotTypes: ['bbDefense'], positions: [] },
    postflopPractice: { drills: ['vsCbet'], matchups: [] },
  },
  {
    id: POSTFLOP_LESSON_IDS.cbet,
    title: 'C-betting and board texture',
    summary: 'When to bet the flop, and how big.',
    body: `You raised, someone called, and the flop is out. A bet from you now is a **c-bet** (continuation bet). Whether it’s good depends on your hand and on the **board texture**.

**Dry boards**, like A♥ 7♣ 2♦, have few draws. Ace-high and king-high flops also give the raiser a **range advantage**: you hold more big aces and big pairs than the caller.
- Bet **often** and **small** (about a third of the pot).
- Even weak hands can bet, because the caller missed most of the time.

**Wet boards**, like 9♥ 8♥ 7♦, are full of straights and flushes, and they suit the caller’s suited and connected hands.
- Bet **bigger** (about three quarters of the pot) with **overpairs**, two pair and sets. Draws should pay to see the next card.
- Your strong draws can bet too, as **semi-bluffs**.
- **Check** more of your weak and medium hands.

What does each hand want?
- **Strong hands** want calls from worse hands: a value bet.
- **Draws** win when they fold and can still improve when they call.
- **Medium pairs** often prefer a cheap showdown: check, or bet small.
- **Nothing on a wet board**: check and give up unless you improve.

You don’t have to c-bet every flop. Checking a bad board with a bad hand saves money.`,
    visuals: [
      {
        kind: 'boards',
        boards: ['Ah7c2d', 'Kd8s3c', 'Jh9h4c', '9h8h7d'],
        caption: 'From dry to wet. Bet small and often on the first two, bigger but less often on the last two.',
      },
    ],
    intro: {
      title: 'Quiz: C-betting and board texture',
      covers: '5 questions: two about reading the flop, then three hands where you raised and can c-bet.',
      focus: [
        'Dry ace-high and king-high flops: bet small and often',
        'Wet boards: bet bigger with strong hands and strong draws',
        'With nothing on a board that suits the caller, check',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'You opened the button and the big blind called. Which flop is best for betting small with almost any hand?',
        options: ['9♥ 8♥ 7♦', 'A♥ 7♣ 2♦', 'J♠ T♠ 8♣', '6♦ 5♦ 4♠'],
        answer: 1,
        explanation: 'A♥ 7♣ 2♦ is dry and you hold more strong aces than the big blind. The other flops hit the big blind’s connected hands much harder.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'Why do you bet bigger with an overpair on a wet board?',
        options: [
          'So that draws pay a worse price to see the next card',
          'Because an overpair can never lose',
          'To make every worse hand fold',
          'Because small bets are not allowed on wet boards',
        ],
        answer: 0,
        explanation: 'Many hands that can outdraw you will call. A bigger bet makes them pay more, and it builds the pot while you are ahead.',
        point: 1,
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:cbet:BTNvBB:pfr:KsQd:Ah7c2d:x',
        answers: ['b33'],
        point: 0,
        remember: 'The big blind missed most dry ace-high flops. A small bet wins often and risks little, even without a pair.',
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:cbet:BTNvBB:pfr:QsQd:Jh9h4c:x',
        answers: ['b75', 'b50'],
        point: 1,
        remember: 'An overpair on a wet board bets big: worse pairs and draws both call.',
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:cbet:BTNvBB:pfr:As3s:9h8h7d:x',
        answers: ['check'],
        point: 2,
        remember: 'No pair, no draw and a board full of the caller’s hands. Check and move on.',
      },
    ],
    practice: { spotTypes: ['RFI'], positions: ['CO', 'BTN'] },
    postflopPractice: { drills: ['cbet'], matchups: [] },
  },
  {
    id: POSTFLOP_LESSON_IDS.barrel,
    title: 'Turn and river: when to keep betting',
    summary: 'Second and third barrels, value bets and bluffs.',
    body: `Your flop bet got called. Betting again on the turn is a **second barrel**, and on the river a **third**. The pot grows fast, so each bet needs a reason.

**On the turn, keep betting when:**
- You have a **strong hand** (top pair with a good kicker or better) and worse hands can call.
- You have a **strong draw**: a **semi-bluff** can win now or on the river.
- The new card helps **your** range, such as an ace or a king.

**Slow down when** you have a medium pair, or when the card completes the draws your opponent called with.

**On the river** no more cards come, so draws are worth nothing and every bet is one of two things:
- **Value bet**: worse hands will call. Ask “which worse hands pay me?” If you can name plenty, bet.
- **Bluff**: better hands will fold. Use hands that can’t win any other way, such as missed draws.

Everything in between has **showdown value**: it beats bluffs but loses to most hands that call. **Check** it and see the cards for free. Betting second pair on the river only folds out worse hands and gets called by better ones.

**Facing a river bet**, go back to pot odds. Low-stakes players rarely bluff the river with big bets, so fold your weak pairs and call with hands that beat some of their value bets.`,
    visuals: [
      {
        kind: 'boards',
        boards: ['Qh8s3dAc', '9s7h4d8c'],
        caption: 'You raised and bet the flop. The A♣ turn suits your range: keep betting often. The 8♣ turn suits the caller: slow down.',
      },
    ],
    intro: {
      title: 'Quiz: Turn and river',
      covers: '5 questions: two about bluffs and medium hands, then one turn and two river decisions.',
      focus: [
        'Keep betting the turn with strong hands and strong draws',
        'On the river, value bet when worse hands will call',
        'Check hands with showdown value, and bluff with hands that can’t win otherwise',
      ],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'You bet the flop and turn and get called twice. Which hand is the best river bluff?',
        options: ['Second pair', 'A missed flush draw', 'Top pair, top kicker', 'A set'],
        answer: 1,
        explanation: 'A missed draw can’t win at showdown, so betting is its only way to win. Second pair can win by checking, and the strong hands bet for value.',
        point: 2,
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:turn:BTNvBB:pfr:AcKd:Kh8s3d2c:x-b33-c/x',
        answers: ['b75', 'b50'],
        point: 0,
        remember: 'Top pair, top kicker on a harmless turn: worse kings and eights still pay.',
      },
      {
        kind: 'choice',
        prompt: 'You have a medium pair on the river and your opponent checks. Why is checking back usually best?',
        options: [
          'Betting mostly folds out worse hands and gets called by better ones',
          'You are not allowed to bet a medium pair',
          'Your opponent always has a monster when they check',
          'Checking makes the pot bigger',
        ],
        answer: 0,
        explanation: 'That is showdown value: the hand beats bluffs and missed draws, but little that would call a bet. Check and see the cards for free.',
        point: 2,
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:river:BTNvBB:pfr:AcKd:Kh8s3d2c7s:x-b33-c/x-b75-c/x',
        answers: ['b75', 'b100'],
        point: 1,
        remember: 'The same hand one card later. The 7 changed little, and worse kings still pay you, so bet for value.',
      },
      {
        kind: 'postflop',
        scenarioId: 'pf1:river:BTNvBB:pfr:8c7c:Kh8s3dQc2h:x-b33-c/x-x/x',
        answers: ['check'],
        point: 2,
        remember: 'Third pair beats missed hands but not many callers. Take the free showdown.',
      },
    ],
    practice: { spotTypes: ['RFI', 'bbDefense'], positions: [] },
    postflopPractice: { drills: ['turn', 'river'], matchups: [], roles: ['pfr'] },
  },
];
