/**
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  ALL LESSON CONTENT LIVES IN THIS FILE — one object per lesson.          │
 * │  Reorder, edit or add lessons freely; ids must stay unique (progress is  │
 * │  saved per id).                                                          │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * body: plain text. Blank line = new paragraph, "- " = bullet, **bold** = key term. Max ~250 words.
 * visuals: optional diagrams shown under the text (grids, a table, the grid anatomy, bet sizes).
 * quiz: the drill the 5 quiz hands are dealt from (same engine as the trainer).
 */
import type { DrillConfig } from '../poker/drill';

export type LessonVisual =
  | { kind: 'table'; spotId: string; caption?: string }
  | { kind: 'grid'; spotIds: string[]; caption?: string }
  | { kind: 'anatomy'; caption?: string }
  | { kind: 'sizes'; caption?: string };

export interface Lesson {
  id: string;
  title: string;
  /** One line shown in the lesson list. */
  summary: string;
  body: string;
  visuals?: LessonVisual[];
  quiz: DrillConfig;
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

A **range** is the set of hands you play in a spot. Throughout this app, colors show the action: **red/orange = raise**, **green = call**, **dark grey = fold**. A cell split into colors is a **mixed** hand that is played more than one way.

Quiz: clear-cut opening decisions from every seat.`,
    visuals: [
      { kind: 'table', spotId: 'RFI:UTG', caption: 'The six seats. UTG acts first preflop; the button (D) acts last after the flop.' },
      { kind: 'anatomy', caption: 'Pairs on the diagonal, suited hands top-right, offsuit hands bottom-left.' },
    ],
    quiz: { spotTypes: ['RFI'], positions: [], pureOnly: true, simple: true },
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
    quiz: { spotTypes: ['RFI'], positions: [] },
  },
  {
    id: 'sizing',
    title: 'Bet sizing basics',
    summary: 'Opens, 3-bets, 4-bets and the big blind.',
    body: `Everything is measured in **big blinds (bb)**, and stacks are 100bb deep.

- **Open**: 2.5bb (3bb from the SB, because you’ll be out of position and the pot is smaller relative to your raise).
- **3-bet** (a re-raise of the open): about **3x the open in position** (7.5bb) and bigger **out of position** — 10bb from the blinds. Out of position you want to end the hand preflop more often and make calling less attractive.
- **4-bet**: about **2.2x the 3-bet in position**, 2.5x out of position (roughly 19–25bb).
- A **5-bet** at 100bb is simply **all-in**.
- **Iso-raise** vs limpers: 3.5bb + 1bb per extra limper (+1bb from the SB).
- **Squeeze**: your normal 3-bet + one extra open size per caller.

Why does size matter? Bigger bets give opponents a worse price to call, but risk more when you’re wrong. Standard sizes keep your ranges balanced, so the same size is used with strong hands and bluffs — opponents can’t read your hand from your bet.

The **big blind** has already put 1bb in. When it calls an open of 2.5bb it only pays 1.5bb more, which is why the BB can defend so many hands (lesson 5).

Quiz: clear-cut opens and responses to opens — watch the sizes on the buttons.`,
    visuals: [{ kind: 'sizes', caption: 'The sizes used throughout the trainer.' }],
    quiz: { spotTypes: ['RFI', 'vsOpen'], positions: [], pureOnly: true },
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
    quiz: { spotTypes: ['vsOpen'], positions: [] },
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
    quiz: { spotTypes: ['bbDefense'], positions: [] },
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
    quiz: { spotTypes: ['vs3bet'], positions: [] },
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
    quiz: { spotTypes: ['vsLimp', 'bbVsLimp'], positions: [] },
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
    quiz: { spotTypes: ['squeeze'], positions: [] },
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
    quiz: { spotTypes: ['vs4bet', 'cold4bet'], positions: [] },
  },
  {
    id: 'mistakes',
    title: 'Common preflop mistakes at low stakes',
    summary: 'The leaks that cost the most — and how to fix them.',
    body: `Most low-stakes money is lost before the flop. Watch out for these:

- **Open-limping.** When folded to you, raise or fold. Limping gives up the initiative and invites everyone in.
- **Playing too many hands early.** UTG is not the button. Hands like KJo, A9o and small suited connectors are folds from early position.
- **Cold-calling too much.** Calling opens with weak offsuit hands (KTo, QJo vs UTG) gets you **dominated**. Against strong ranges, 3-bet or fold more often.
- **Folding the big blind too much.** You have great pot odds; defend wide, especially vs late-position opens.
- **Never 3-betting light.** If you only 3-bet AA–QQ and AK, observant players fold everything else. Add a few suited-ace bluffs.
- **Overvaluing offsuit aces.** A9o–A2o are often dominated and have no flush potential.
- **Calling 3-bets out of position with weak hands.** Small pairs and offsuit broadways play badly there.
- **Overlimping big hands.** Raise your strong hands against limpers; limp behind only with speculative suited hands and small pairs.
- **Stacking off light.** Facing a 4-bet, hands like AJ, KQ and TT are usually folds or calls, not jams.

The quiz mixes clear-cut spots from every chapter.`,
    quiz: { spotTypes: ['RFI', 'vsOpen', 'bbDefense', 'vs3bet', 'vsLimp', 'bbVsLimp', 'squeeze', 'vs4bet', 'cold4bet'], positions: [], pureOnly: true },
  },
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export const LESSON_IDS = LESSONS.map((l) => l.id);

/** The drill used for "Practice this spot" and the lesson quiz. */
export function lessonDrill(lesson: Lesson): DrillConfig {
  return { ...lesson.quiz, label: lesson.title };
}
