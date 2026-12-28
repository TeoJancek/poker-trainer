/** The "Short stacks" track: 40, 25, 15 and 10 big blinds. Same format and rules as lessons.ts. */
import type { Lesson } from './lessons';

export const SHORT_STACK_LESSONS: Lesson[] = [
  {
    id: 'effective-stacks',
    title: 'Effective stacks',
    summary: 'How many big blinds you’re really playing for.',
    body: `In a cash game you usually sit with 100 big blinds. In a **Sit & Go** the blinds go up, so the same chips are worth less every level. That’s why you count your stack in **big blinds**: 1,500 chips are 50bb at blinds 15/30, but only 10bb at 75/150.

You can never win or lose more than the smaller stack at stake. That number is the **effective stack**. If you have 40bb and the only opponent left has 12bb, you’re playing a **12bb** hand, whatever else is in front of you.

With several players still in, look at the biggest stack that can play against you, up to the size of your own.

The effective stack decides your plan:
- **100bb**: small raises, and room to play the flop, turn and river.
- **40–25bb**: smaller raises, and a re-raise is often for the whole stack.
- **15bb**: raise small, go all-in or fold.
- **10bb or less**: all-in or fold.

The ranges here use blinds of 0.5bb and 1bb and no ante, like the Sit & Go in this app. They count **chips**, not prize money: close to the prizes, busting costs more, so call a bit tighter there.`,
    visuals: [{ kind: 'grid', spotIds: ['RFI:CO@40', 'RFI:CO@10'], caption: 'The same seat with 40bb and with 10bb: raise or fold becomes all-in or fold.' }],
    intro: {
      title: 'Quiz: Effective stacks',
      covers: '5 questions: three about counting stacks, then the same hand at two depths.',
      focus: ['Count stacks in big blinds, not in chips', 'The effective stack is the smaller of the two stacks', 'Fewer big blinds means fewer options: from small raises to all-in or fold'],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'The blinds are 50/100 and you have 1,500 chips. How many big blinds do you have?',
        options: ['10bb', '15bb', '30bb', '150bb'],
        answer: 1,
        explanation: '1,500 ÷ 100 = 15 big blinds. With the blinds at 100/200 the same chips are only 7.5bb.',
        point: 0,
      },
      {
        kind: 'choice',
        prompt: 'You’re in the small blind with 40bb. Everyone folded, and the big blind has 9bb. How deep are you playing?',
        options: ['40bb', '49bb', '9bb', '31bb'],
        answer: 2,
        explanation: 'You can win or lose at most 9bb in this hand, so you play it like a 9bb hand: all-in or fold.',
        point: 1,
      },
      {
        kind: 'choice',
        prompt: 'Which plan fits an effective stack of 10bb when everyone folds to you?',
        options: ['Raise to 3bb and see a flop', 'Call the big blind', 'All-in or fold', 'Always fold and wait for a big pair'],
        answer: 2,
        explanation: 'A small raise already costs a big part of 10bb, so you could hardly fold afterwards. Going all-in gives the others a chance to fold.',
        point: 2,
      },
      { kind: 'hand', spotId: 'RFI:CO@40', hand: '66', answer: 'raise', point: 2, remember: 'With 40bb a small raise is enough, and you still have room to play after the flop.' },
      { kind: 'hand', spotId: 'RFI:CO@10', hand: '66', answer: 'allin', point: 2, remember: 'The same 66 goes all-in with 10bb: there is no room left for a small raise.' },
    ],
    practice: { spotTypes: ['RFI'], positions: [], stack: 25 },
  },
  {
    id: 'playing-25-40',
    title: 'Playing 25–40 big blinds',
    summary: 'Smaller raises, high cards and all-in re-raises.',
    body: `With 25 to 40 big blinds you still raise small and play flops, but every raise takes a bigger bite out of your stack.

**Smaller sizes.** Open to **2–2.2bb** (2.5bb from the small blind). A 3-bet to 6.5bb with 40bb, or 5bb with 25bb, does the same work as a bigger one with 100bb.

**Different hands.** Small pairs and suited connectors need deep stacks: they win little most of the time and a lot once in a while. With 25bb there is no “a lot” left. **High cards and bigger pairs** gain value, because top pair is often good enough to play for everything.

**The all-in comes early.**
- With 40bb, a **4-bet is all-in**. You do it with your best hands and a few aces that block AA and AK.
- With 25bb, the **blinds re-raise all-in** instead of making a small 3-bet. They would be out of position after the flop, and going all-in takes that away.
- The hands for it: pairs and strong aces, plus suited high cards that do well when called.

**In position you can still call.** On the button with a medium pair or suited high cards, seeing a flop at a good price is fine.

So before you open, ask: what do I do when somebody goes all-in? If you’d fold too often, the hand is too weak.`,
    visuals: [{ kind: 'grid', spotIds: ['vsOpen:SB:CO@25', 'vsOpen:BTN:CO@25'], caption: 'With 25bb against a cutoff open: the small blind goes all-in or folds, the button also calls.' }],
    intro: {
      title: 'Quiz: Playing 25–40 big blinds',
      covers: '5 hands with 40bb or 25bb: opening, answering a raise and answering a 3-bet.',
      focus: ['High cards and bigger pairs gain value, small pairs and connectors lose it', 'Keep raises and 3-bets small while you still have a choice later', 'A 4-bet is all-in, and with 25bb the blinds re-raise all-in'],
    },
    questions: [
      { kind: 'hand', spotId: 'RFI:UTG@25', hand: '22', answer: 'fold', point: 0, remember: 'With 25bb there’s too little to win when 22 hits its set, so fold it from an early seat.' },
      { kind: 'hand', spotId: 'RFI:HJ@25', hand: 'ATo', answer: 'raise', point: 0, remember: 'High cards gain value with a shorter stack: ATo is a clear open here.' },
      { kind: 'hand', spotId: 'vsOpen:BTN:HJ@25', hand: 'TT', answer: 'raise', point: 1, remember: 'A small 3-bet to 5bb is enough with TT. It leaves worse hands room to continue.' },
      { kind: 'hand', spotId: 'vsOpen:SB:CO@25', hand: '77', answer: 'allin', point: 2, remember: 'From the small blind you’d be out of position with a medium pair. All-in wins the pot often and does fine when called.' },
      { kind: 'hand', spotId: 'vs3bet:HJ:BTN@40', hand: 'AKs', answer: 'allin', point: 2, remember: 'With 40bb there is no room for a small 4-bet, and AKs is happy to play for everything.' },
    ],
    practice: { spotTypes: ['RFI', 'vsOpen', 'bbDefense', 'vs3bet', 'vsAllin'], positions: [], stack: 25 },
  },
  {
    id: 'raise-or-all-in',
    title: '15bb: raise or all-in',
    summary: 'Three choices when you’re first in.',
    body: `With 15 big blinds you have three choices when everyone folds to you: a **small raise** to 2bb, **all-in**, or **fold**.

**Raise small with your very best hands.** AA, KK, QQ and AK want somebody to call or to go all-in. A few hands at the bottom of your range also raise small: you can fold them when somebody goes all-in, because you only lose 2bb.

**Go all-in with good hands that hate a re-raise.** Medium pairs, AJ, KQ or suited high cards win nicely when everyone folds. If you raise them small and get an all-in back, you either fold a good hand or call without knowing where you stand. Going all-in first leaves that problem to the others.

**Fold what needs a flop.** Small suited connectors from early seats don’t win enough.

Against somebody else’s small raise:
- Go **all-in** with your strongest hands, and from the blinds with more pairs and aces. The raiser folds part of their range, and you don’t have to play a flop.
- **Call** in position or in the big blind with good hands that aren’t strong enough to go all-in.
- **Fold** the rest. A “let’s see” call costs a big part of 15bb.

If you raised small and somebody goes all-in, it’s simple: call with **TT or better and AK**, and only wider against late seats.`,
    visuals: [{ kind: 'grid', spotIds: ['RFI:CO@15'], caption: 'The cutoff with 15bb: small raises and all-ins side by side.' }],
    intro: {
      title: 'Quiz: 15bb: raise or all-in',
      covers: '5 hands with 15bb: four when everyone folded to you and one against a raise.',
      focus: ['Raise small with your very best hands: you want action', 'Go all-in with good hands that hate to be re-raised', 'Fold weak hands, and don’t call a raise just to see a flop'],
    },
    questions: [
      { kind: 'hand', spotId: 'RFI:CO@15', hand: 'AA', answer: 'raise', point: 0, remember: 'Aces want a call or an all-in from somebody else. A small raise invites both.' },
      { kind: 'hand', spotId: 'RFI:CO@15', hand: '77', answer: 'allin', point: 1, remember: 'A small raise with 77 leaves you guessing after a re-raise. All-in often just wins the blinds.' },
      { kind: 'hand', spotId: 'RFI:BTN@15', hand: 'AJo', answer: 'allin', point: 1, remember: 'AJo is well ahead of the blinds’ hands but hates an all-in back, so put it in first.' },
      { kind: 'hand', spotId: 'RFI:UTG@15', hand: '76s', answer: 'fold', point: 2, remember: 'Small suited connectors need deep stacks. With 15bb and five players behind you, fold.' },
      { kind: 'hand', spotId: 'vsOpen:SB:HJ@15', hand: 'AQs', answer: 'allin', point: 1, remember: 'From the small blind don’t call and play a flop out of position: AQs is strong enough to go all-in.' },
    ],
    practice: { spotTypes: ['RFI', 'vsOpen', 'bbDefense'], positions: [], stack: 15 },
  },
  {
    id: 'all-in-or-fold',
    title: '10bb: all-in or fold',
    summary: 'The simplest and most calculated part of poker.',
    body: `With 10 big blinds a small raise doesn’t work anymore. After raising to 2bb and facing an all-in, you’d have to call 8bb to win about 13bb. With that price you can hardly fold, so you’ve committed yourself without giving anyone a good reason to fold. **Go all-in or fold.**

An all-in makes money in two ways:
- Everyone **folds** and you win the blinds: 1.5bb, which is 15% of your stack.
- Somebody calls and you **still win** part of the time. Even 22 or K9s wins a third to a half against the hands that call.

**Count the players behind you.** Each of them can wake up with a strong hand. The calculated ranges show how much that matters:
- UTG (five players behind): about **16%** of hands
- CO: about **26%**
- BTN: about **33%**
- SB (only the big blind): about **58%**

**Which hands first?** Pairs and aces, because they do best when called. Then high cards and suited hands. Weak offsuit hands come last.

These ranges are a **Nash equilibrium**: if everybody plays them, nobody can win more chips by changing something. Against players who call too much, go all-in a bit tighter; against players who fold too much, a bit wider.

Waiting for a better hand costs money too: every round the blinds take 1.5bb.`,
    visuals: [{ kind: 'grid', spotIds: ['RFI:UTG@10', 'RFI:SB@10'], caption: 'All-in with 10bb: five players behind you, or only the big blind.' }],
    intro: {
      title: 'Quiz: 10bb: all-in or fold',
      covers: '5 questions: one about small raises, then four hands from different seats.',
      focus: ['With 10bb a small raise commits you, so it’s all-in or fold', 'The fewer players behind you, the more hands you can go all-in with', 'Pairs and aces come first: they do best when called'],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'Why is a small raise a bad idea with 10bb?',
        options: ['It’s not allowed with a short stack', 'After an all-in behind you, the price is too good to fold, so you’re committed anyway', 'It wins too many chips', 'The big blind always calls and hits'],
        answer: 1,
        explanation: 'After raising to 2bb you’d pay 8bb to win about 13bb. You would have to call with most hands, so go all-in first and give the others the chance to fold.',
        point: 0,
      },
      { kind: 'hand', spotId: 'RFI:UTG@10', hand: 'A2o', answer: 'fold', point: 1, remember: 'With five players behind you, somebody has a better ace or a pair too often.' },
      { kind: 'hand', spotId: 'RFI:BTN@10', hand: 'A2o', answer: 'allin', point: 1, remember: 'The same A2o is an all-in on the button: only the blinds can call.' },
      { kind: 'hand', spotId: 'RFI:CO@10', hand: '22', answer: 'allin', point: 2, remember: 'Even the smallest pair has close to 50% against two high cards.' },
      { kind: 'hand', spotId: 'RFI:SB@10', hand: 'K2o', answer: 'allin', point: 1, remember: 'Only the big blind is left, and they fold more than half of the time. Any king is good enough.' },
    ],
    practice: { spotTypes: ['RFI'], positions: [], stack: 10 },
  },
  {
    id: 'calling-all-ins',
    title: 'Calling all-ins',
    summary: 'Price, their range and your hand.',
    body: `When somebody goes all-in before you, there are only two answers: **call or fold**. No bluffs, no flops. So one question is left: does your hand win often enough for the **price**?

Example with 10bb: the small blind goes all-in and you’re in the big blind. You pay **9bb** to win **11bb**, so you need 9 ÷ 20 = **45%**. From another seat you haven’t paid a blind yet, and you need about 46–47%.

Next, think about **who** is all-in:
- **UTG** has a strong range. Call with good pairs and big aces only.
- The **button or small blind** goes all-in with many weak hands. Now small pairs, any ace and many kings are good enough.

**Calling takes a better hand than going all-in.** The player who goes all-in also wins when everyone folds. You only win by having the best hand at the end. That’s the **gap**: some hands go all-in first in, but fold to the same all-in.

If there are players behind you, call a little tighter, because one of them can still have a hand.

The big blind calls the widest: it gets the best price, and nobody is left to act behind it.

In a Sit & Go, prize money makes busting more expensive. When only a few places are left before the prizes, fold the close ones.`,
    visuals: [{ kind: 'grid', spotIds: ['vsAllin:BB:UTG@10', 'vsAllin:BB:SB@10'], caption: 'The big blind with 10bb against an all-in from UTG, and from the small blind.' }],
    intro: {
      title: 'Quiz: Calling all-ins',
      covers: '5 questions with 10bb: one about the price, then four calls or folds.',
      focus: ['Compare your chance to win with the price', 'Call wider against late seats than against early ones', 'Calling takes a better hand than going all-in yourself'],
    },
    questions: [
      {
        kind: 'choice',
        prompt: 'The small blind goes all-in for 10bb. In the big blind you pay 9bb to win the 11bb in the pot. How often do you need to win?',
        options: ['About 25%', 'About 45%', 'About 55%', 'About 80%'],
        answer: 1,
        explanation: 'You pay 9bb, and the final pot is 20bb: 9 ÷ 20 = 45%. You can call as a small underdog.',
        point: 0,
      },
      { kind: 'hand', spotId: 'vsAllin:BB:SB@10', hand: 'A2o', answer: 'call', point: 1, remember: 'The small blind goes all-in with more than half of all hands. Any ace is good enough.' },
      { kind: 'hand', spotId: 'vsAllin:BB:UTG@10', hand: 'A2o', answer: 'fold', point: 1, remember: 'Against UTG’s strong range A2o is nearly always behind a better ace or a pair.' },
      { kind: 'hand', spotId: 'vsAllin:CO:UTG@10', hand: 'KQo', answer: 'fold', point: 2, remember: 'UTG goes all-in with KQo, but calling with it is too loose: you can’t win by a fold anymore.' },
      { kind: 'hand', spotId: 'vsAllin:BB:BTN@10', hand: '22', answer: 'call', point: 0, remember: 'Against a wide range 22 wins close to half of the time, and with 1bb already in, the price is right.' },
    ],
    practice: { spotTypes: ['vsAllin'], positions: [], stack: 10 },
  },
];
