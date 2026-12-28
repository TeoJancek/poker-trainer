# Streetwise: poker trainer for 6-max No-Limit Hold'em

A mobile-first study app for **6-max No-Limit Hold'em cash games at 100bb**, plus short stacks (40, 25, 15 and 10bb) for Sit & Gos, before and after the flop, with a step-by-step course and bots to play against.
You get a spot, pick an action and get instant feedback. Play money only: there is no real money anywhere in the app.

- **Stack:** Vite, React and TypeScript (strict), Tailwind CSS v4, Vitest. No backend.
- **Works everywhere:** phone, tablet and desktop, in portrait and landscape. It installs as a PWA and works offline.
- **Live site:** https://teojancek.github.io/poker-trainer/ (once deployed, see below)

## Features

### v5: short stacks

- **Stack picker** (100 / 40 / 25 / 15 / 10bb) in Train → Preflop and in Ranges. The default is 100bb, both places share your last choice, and changing it never starts a drill. You only see drills that exist at that depth, with its stacks and bet sizes.
- **10bb is calculated:** all-in or fold, and calling all-ins, from a chip-EV Nash equilibrium. **40, 25 and 15bb are approximations.** The app says so under the picker. See [Short-stack ranges](#short-stack-ranges).
- **Sit & Go coach and bots** use the charts of the nearest depth, by the effective stack (the smaller of the two).
- **Coach per depth:** every answer saves its depth (older answers count as 100bb). Leaks, reports and review cards are separate per depth, the Checkup has its own stack picker, and the Daily Drill only uses depths you've trained.
- **New track, Short stacks:** effective stacks, playing 25–40bb, 15bb, 10bb and calling all-ins.

### v4: play against bots

- **Cash game** (Train → Play): a 6-max table at 100bb. Rebuy as often as you like, take a break whenever you want, and see hands played, bb won and bb/100.
- **Sit & Go:** 6 players, 1,500 chips each, blinds up every 8 hands (the level and the hands left are on screen). The top 2 are paid 65% and 35%.
- **Four bot styles**, shown on their seat: *Nit* (tight and passive), *TAG* (solid), *LAG* (loose and aggressive) and *Station* (calls far too much). Every table is a mix. See [How the bots work](#how-the-bots-work).
- **Your pace:** normal or fast, or *Skip to my next decision*. Go somewhere else in the app or close it, even in the middle of a hand, and *Resume* brings you back to the same spot.
- **Coach on or off:** with the coach on, each decision is graded right away. With it off, grading is silent and waits for you in the hand review. See [How decisions at the table are graded](#how-decisions-at-the-table-are-graded).
- **Push or fold:** with 15bb or less the coach switches to raise small, all-in or fold, and below that to all-in or fold.
- **Hand review:** step through any of your last 200 hands, with every decision graded and explained, the other players' cards on request, and the biggest mistakes of a session at the top.
- **Part of your training:** decisions that match a drill count in your history, leaks, review deck and rating like any other answer. Easy hands you played right are left out, so folding 72o doesn't inflate your score.

### v4: postflop, sound and a new table

- **Postflop drills** (Train → Postflop): *C-bet the flop*, *Facing a c-bet*, *Turn play* and *River decisions*.
  - Heads-up single-raised pots at 100bb: BTN vs BB, CO vs BB and CO vs BTN, dealt from the ranges in `rangeData.ts`.
  - Bet 33%, 50%, 75%, pot or all-in; check, call, fold or raise.
  - Every answer is graded **Good / OK / Mistake** with your equity, the pot odds, your hand, the board texture and a short reason. This is **coach advice, not solver output**: see [How postflop grading works](#how-postflop-grading-works).
- **Postflop in the coach:** mistakes go into the review deck, postflop leaks ("You over-fold to river bets: 3 of 9 good") are in the Leak Report with a *Fix it* drill, and after 10 postflop answers the Daily Drill mixes some in. Postflop has its own scores: your preflop rating, streak and checkups don't change.
- **Three new lessons:** equity and pot odds, c-betting and board texture, and when to keep betting on the turn and river.
- **Sound:** short, soft sounds made with the Web Audio API (no audio files). Settings has on/off, volume, and separate toggles for UI and game sounds. Nothing plays before your first tap.
- **New table, cards and action bar.** Sizes are always "raise to" totals, with what they add: *3-bet to 10bb, adds 9bb*.
- **Safer saves:** progress now lives in IndexedDB, which has much more room than localStorage. The last answer is kept even if you close the app right after it, and two open tabs add to each other’s progress.

### v3: your personal coach

- **Checkup (blind test):** *60 hands, no answers until the end — find your real leaks.* Start it from Home or the Train tab.
  - **Stratified deal:** an even spread across spot types and positions, and within them across hand groups. Trivial hands (AA, 72o) are skipped.
  - **No feedback** during the test, only a slim progress bar and *Hand 23 of 60*. The navigation is hidden. You can pause and resume it like a lesson quiz.
  - **Quick checkup:** 30 hands; its report is marked less reliable.
  - **Scope:** *Core spots* (RFI, vs Open, BB Defense, vs 3-bet; the default) or *All spot types*.
- **Leak Report:**
  - A score ring and a one-sentence verdict.
  - Leak cards ordered by severity (Big / Medium / Small). Each card has a plain-English sentence ("You fold suited kings and queens in the BB vs late-position opens too often — 3 of 9 correct"), a mini 13×13 grid of the leaking hand group, the hands you missed (tap one to see its range), **Fix it** (a drill of exactly that group and spot), and the related lesson.
  - Your strengths, in a separate section.
  - Every report is saved with its date and compared with the previous one ("BB Defense 54% → 78%", "Fixed since last checkup").
- **Mistake Review (spaced repetition):**
  - Every hand you get wrong (trainer, quizzes, checkups, daily drill) goes into a review deck as that exact spot + hand.
  - A card comes back after 1, 3, 7, 14 and 30 days. Passing a review (correct or mixed) moves it to the next interval; a wrong answer sends it back to 1 day. After the 30-day step it retires.
  - The same spot + hand is never added twice: getting it wrong again just resets its interval.
  - A card moves up at most once per due date: if you pass it in Review and meet it again in the Daily Drill the same day, it doesn't jump another step.
- **Daily Drill:**
  - 10 hands a day: up to 5 due review cards, the rest from your latest report's top leaks (or your weakest spots before your first checkup).
  - A day streak 🔥, a monthly calendar heatmap, and a summary at the end ("8/10 — BB Defense improving").
  - Days follow your device's local date (e.g. Europe/Bratislava). A drill started before midnight still counts for the day it was built.
- **Progress:**
  - Rating over time.
  - This week vs last week, by spot type.
  - Checkup history.
  - Badges: first checkup, 100 / 500 / 1,000 hands, 7- and 30-day streaks, a perfect lesson quiz, a fixed leak.
  - Detailed stats.
- **Home** shows today's status first:
  - Daily Drill (done or not, plus your streak)
  - review cards due
  - a checkup nudge if the last one was over 3 weeks ago (or never)

### Training

- **Train hub:** a switch at the top picks the section, *Preflop*, *Postflop* or *Play*. Each has its own title, picker and progress.
  - *Preflop*: a training mode, a quick drill (RFI, vs Open, BB Defense, vs 3-bet, vs Limpers, Squeeze, 4-bets, Mixed) or the Checkup.
  - *Postflop*: C-bet, Facing a c-bet, Turn, River or Mixed, and which seats are in the pot.
  - Your last choice in each section is pre-selected, but nothing is dealt until you tap **Start**. Switching sections never starts a drill.
  - Drills you leave are kept (the 6 latest per section): the section shows **Resume** with the hands and accuracy so far. If the picked drill is in progress, the big button is *Resume* and *Start over* begins a new session. Your answers stay in your history either way.
  - Links from the coach (*Fix it*, *Practice this spot*, *Drill*) open exactly the drill they name.
- **Training modes** (picked in Train → Preflop or in Settings; the last one is remembered):
  - *Beginner*: RFI and BB defense vs a single open only. You're only dealt clear-cut hands (one action ≥ 85%), and the feedback explains the basic idea in simple words.
  - *Standard*: RFI, facing an open, BB defense and facing a 3-bet, mixed hands included.
  - *Advanced*: Standard plus every new spot below, always weighted toward close decisions.
  - *Custom*: you choose the spot types and positions in Settings.
- **Trainer:** 71 spots with 100bb in nine types (short stacks add 140 more):

  | Type | Situation | Your options |
  | --- | --- | --- |
  | RFI | folded to you | Fold / Raise |
  | vs Open | someone opened | Fold / Call / 3-bet |
  | BB Defense | an open, you're in the BB | Fold / Call / 3-bet |
  | vs 3-bet | you opened and got 3-bet | Fold / Call / 4-bet |
  | vs Limpers | 1 or 2 limpers | Fold / Overlimp / Iso-raise |
  | BB vs Limpers | only limpers, you're in the BB | Check / Raise |
  | Squeeze | an open and a call | Fold / Call / Squeeze |
  | vs 4-bet | you 3-bet and got 4-bet | Fold / Call / All-in (5-bet, 100bb) |
  | Cold 4-bet | an open and a 3-bet before you | Fold / Cold 4-bet |
  | vs All-in (25bb and less) | somebody is all-in, first in or over your raise | Fold / Call |

  The table shows everyone's chips: limps and calls in green, raises in orange. The action line reads like "UTG limps, HJ limps, folds to you." Tap the spot-type label (e.g. *Squeeze ⓘ*) for a short definition of the spot and its key terms.
- **Bet sizes:**
  - Opens are 2.5bb (3bb from the SB).
  - 3-bets are 3× in position and 10bb from the blinds (9bb for BB vs SB).
  - 4-bets are about 2.2× in position and 2.5× out of position.
  - Iso-raises are 3.5bb + 1bb per extra limper, +1bb from the SB.
  - BB raises vs limpers are 4bb + 1bb per extra limper.
  - Squeezes are the normal 3-bet + one open size per caller.
  - Cold 4-bets are about 2.5× the 3-bet in position and 2.8× out of position.
  - A 5-bet is all-in (100bb).
  - Short stacks have their own sizes, see [Short-stack ranges](#short-stack-ranges).
- **Learn:** 19 lessons in four tracks:

  | Track | Lessons |
  | --- | --- |
  | Fundamentals | Positions and the hand grid · Bet sizing · Pot odds and equity basics |
  | Preflop | RFI · Facing an open · BB defense · Facing a 3-bet · Limpers · Squeezes · 4-bets · Common mistakes |
  | Postflop | Equity and pot odds in practice · C-betting and board texture · Turn and river |
  | Short stacks | Effective stacks · 25–40bb · 15bb raise or all-in · 10bb all-in or fold · Calling all-ins |

  - Each track card shows its progress and a *Continue* button for its next lesson. A *Recommended next lesson* card is at the top.
  - Finish Fundamentals to open Preflop and Postflop, which you can then do side by side. Preflop opens Short stacks. Lessons inside a track unlock in order.
  - *Settings → Unlock all lessons* opens everything.

  Each lesson has four steps:
  1. A short read with diagrams (range grids, a table, the grid anatomy, a sizing table).
  2. A **quiz intro** card: what the quiz covers and 2–3 points to focus on.
  3. **5 questions written for that lesson.** Most are hand-picked hands that test the lesson's points, such as A5s vs A5o, or the same K5s in the BB vs the button and vs UTG. Some lessons add one random hand. The concept lessons mix in multiple-choice questions. Every answer shows the normal explanation plus "Remember from the lesson: …".
  4. Your score (pass = 3/5; mixed counts ½) with *Next lesson*, *Retry* and *Practice this spot*.

  **Quizzes are saved as you go.** If you leave mid-quiz (another tab, a link, closing the app), the lesson and the Learn page show *Resume quiz (question 3/5)* with the same cards, or *Restart*.

  A **glossary** (RFI, limp, iso-raise, squeeze, cold 4-bet, pot odds, …) is linked from Learn. Inside a quiz or the trainer it opens as a sheet, so you never lose your hand.
- **Keyboard shortcuts:** <kbd>F</kbd> fold, <kbd>C</kbd> call / check / overlimp, <kbd>R</kbd> raise / 3-bet / iso / squeeze / 4-bet, <kbd>A</kbd> all-in, <kbd>Space</kbd>/<kbd>Enter</kbd> next hand. After the flop: <kbd>1</kbd>–<kbd>4</kbd> bet 33% / 50% / 75% / pot. Multiple-choice questions: <kbd>A</kbd>–<kbd>D</kbd> or <kbd>1</kbd>–<kbd>4</kbd>.
- **Dealing modes** (Standard, Custom, quick drills and lessons):
  - *Close decisions* (the default): mixed hands and hands on the edge of a range come up far more often than obvious ones.
  - *Realistic random*: every hand comes up as often as it would in a real game.
  - In vs-3-bet spots you're only dealt hands you would have opened; vs a 4-bet, only hands you would have 3-bet.
- **Grading:**
  - A 0% action is a Mistake.
  - The highest-frequency action, or any action played ≥ 50%, is Correct.
  - Anything else played some of the time is Mixed, which earns half credit.
- **Rating:** Elo-style, starting at 1000. A correct answer on a hard (borderline) hand is worth more, and a mistake on an obvious hand costs more.
- **Stats:**
  - Overall accuracy, plus accuracy per spot type, per position, per stack depth and per lesson quiz
  - Current and best streak
  - "Your weakest spots" (at least 10 hands each), each with a **Drill** button
  - Lesson quiz hands count everywhere, like trainer hands
- **Range viewer:** browse every spot's grid, tap a hand to see its frequencies and the explanation.
- **Settings:**
  - Training mode, and the Custom selection of spot types and positions
  - Dealing mode, 4-colour deck, unlock all lessons
  - Sound on/off, volume, UI sounds, game sounds
  - Export / import progress as JSON
  - Reset progress

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173/poker-trainer/
npm test           # unit tests (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build (service worker included)
```

## Project structure

```
src/
  poker/                  Pure TypeScript poker logic: no React, fully unit-tested
    cards.ts              ranks, suits, the 169 hand classes, 13×13 grid, dealing cards
    positions.ts          UTG HJ CO BTN SB BB
    spots.ts              spot definitions, table state before you act
    sizes.ts              ← STACK DEPTHS and their bet sizes
    ranges/
      rangeData.ts        ← ALL 100bb RANGES LIVE HERE (edit this file)
      shortOpens.ts       ← 40, 25 and 15bb opens (edit this file, then run scripts/short-ranges.mjs)
      shortRanges.ts      answers to those opens, made by scripts/short-ranges.mjs
      nash10.ts           10bb, calculated by scripts/nash10.mjs
      basis.ts            the note under the picker: calculated or approximation, blinds, ante
      notation.ts         parser for "AA, ATs+, A5s:50" style notation
      index.ts            expands ranges to full 169-hand tables
      ranges.test.ts      validation: sums to 100%, UTG tighter than BTN, …
    grading.ts            Correct / Mixed / Mistake
    dealer.ts             weighted dealing ("close decisions" vs "realistic")
    explain.ts            the plain-English explanations (and the simpler Beginner ones)
    rating.ts             Elo-style rating
    stats.ts              accuracy, streaks, weakest spots (base for a leak finder)
    drill.ts              DrillConfig: which spots to deal (modes, quick drills, lessons, …)
    modes.ts              Beginner / Standard / Advanced / Custom → DrillConfig
    history.ts            the saved answer record
  engine/                 No-Limit Hold'em engine: pure TypeScript, amounts in whole chips
    types.ts              shared types: cards, game state, actions, events, hand history
    evaluator.ts          best 5 of 7 cards
    deck.ts               crypto shuffle
    game.ts               blinds, betting rounds, min-raises, all-ins, side pots, split pots, showdown
    replay.ts             rebuilds a hand from its events
  postflop/               postflop drills and the coach: pure TypeScript
    types.ts              shared types (scenarios, equity, analysis, answers, leaks)
    scenario.ts           scenario ids and their chip maths (an id holds the whole question)
    drill.ts              deals realistic questions, link parameters
    equity.ts             Monte Carlo / exact equity against a range
    reading.ts            hand groups, draws, board texture
    villain.ts            how each action narrows a range
    evaluateOptions.ts    ← rough EV and grades (the hand-set numbers live here and in villain.ts)
    explain.ts            the feedback sentences
    analyze.ts            all of the above for one scenario
    worker.ts, client.ts  runs the analysis in a Web Worker, cached per scenario
    leaks.ts              postflop leaks
  sound/                  Web Audio sounds: recipes, engine, React hooks
  play/                   play mode without the screens: pure TypeScript
    types.ts              shared types: seats, hand records, decisions, sessions, results
    session.ts            ← CASH AND SIT & GO RULES (stacks, blind levels, payouts, when bots leave)
    table.ts              a saved hand ↔ the engine's state, what a player may see
    worker.ts, client.ts  bots and coach run in a Web Worker
  bots/                   the bots: preflop from the charts, postflop from equity
    styles.ts             ← EVERY NUMBER THAT MAKES ONE STYLE DIFFERENT FROM ANOTHER
  live/                   the coach at the table
    ranges.ts             what everyone can hold after the action so far
    preflop.ts            charts, prices, heads-up opens
    pushFold.ts           push/fold ranges (tables in pushFoldData.ts, made by scripts/push-fold.mjs)
    postflop.ts           heads-up with the postflop coach's model, more players with prices
  train/train.ts          the Train sections: remembered choices, links, sessions in progress
  learn/
    tracks.ts             ← TRACKS: which lessons are in which track, unlocking, next lesson
    postflopLessons.ts    the three postflop lessons
    shortStackLessons.ts  the five short-stack lessons
    lessons.ts            ← ALL LESSON CONTENT (one object per lesson)
    glossary.ts           ← glossary terms + which terms each spot type shows
    progress.ts           quiz scoring, completion
    quiz.ts               quiz runs: deal the questions, answer, advance, finish (saved + resumable)
  coach/                  v3 coach: pure TypeScript, unit-tested
    types.ts              shared types (checkups, leak reports, review deck, daily drill, badges)
    config.ts             ← LEAK FINDER THRESHOLDS AND WEIGHTS (edit this file)
    handGroups.ts         the 9 hand groups (small/medium/big pairs, suited aces, …)
    checkup.ts            the stratified blind-test deal
    leaks.ts              the leak finder: slices, directions, cost, severity, report, comparison
    review.ts             spaced-repetition deck
    daily.ts              daily drill selection, streak, summary
    progress.ts           chart data (rating series, weekly accuracy, hands per day)
    badges.ts             badge definitions and rules
    dates.ts              local-date helpers (midnight, DST-safe day arithmetic)
  design/                 design system: tokens doc, components, charts (see design/README.md)
  dev/seed.ts             dev only: `__seed()` in the console fills the app with a simulated player
  state/                  store, IndexedDB, versioned save format + migration, export/import
  components/             UI building blocks (table/ draws every table from one TableModel, cards, range grid, TrainerSession, …)
  screens/                Home, Trainer, Play, Hands (review), Learn, Glossary, Ranges, Progress, Stats, Settings,
                          Checkup, Report, Review, Daily
  router.ts               tiny hash router (#/train?type=RFI), works on GitHub Pages
public/                   icons (generated by `npm run icons`)
scripts/generate-icons.mjs, push-fold.mjs, nash10.mjs, short-ranges.mjs (hands.mjs: shared helpers)
.github/workflows/deploy.yml
```

## Editing the ranges

The 100bb ranges are in **`src/poker/ranges/rangeData.ts`**; for the others see [Short-stack ranges](#short-stack-ranges). They are **approximations** of common
simplified GTO-style 6-max 100bb charts, not solver output, so swap in your own whenever you like.
The v2 ranges (limpers, squeezes, 4-bets, cold 4-bets) are rougher still and are marked
`APPROXIMATIONS` in the file.

Each spot has one notation string per non-fold action. **Fold is whatever is left over** (100 − raise − call − all-in).
In *BB vs Limpers* the leftover is **check** instead (you can't fold for free).

```ts
'vsOpen:BTN:CO': {
  raise: 'TT+, AKs, AQs, A5s, A4s:75',   // 3-bet
  call:  '99-22, AJs:50, KQs:25',        // flat
},
```

| Token        | Means                                           |
| ------------ | ----------------------------------------------- |
| `AA`, `AKs`, `AKo` | one hand class                            |
| `77+`        | 77 and every higher pair                        |
| `99-66`      | 99, 88, 77, 66                                  |
| `ATs+`       | ATs, AJs, AQs, AKs                              |
| `A5s-A2s`    | A5s, A4s, A3s, A2s                              |
| `:NN`        | frequency in percent, e.g. `A5s:50` (default 100) |

Later tokens override earlier ones, so `A2s+, A6s:75` means "all suited aces, but A6s only 75%".

Spot ids (players before you are joined with `+`, in table order):

| Spot | Id | `raise` means | `call` means |
| --- | --- | --- | --- |
| RFI | `RFI:<you>` | open | — |
| vs Open | `vsOpen:<you>:<opener>` | 3-bet | cold call |
| BB Defense | `bbDefense:BB:<opener>` | 3-bet | call |
| vs 3-bet | `vs3bet:<you>:<3-bettor>` | 4-bet | call |
| vs Limpers | `vsLimp:<you>:<limper>[+<limper>]` | iso-raise | overlimp |
| BB vs Limpers | `bbVsLimp:BB:<limper>[+<limper>]` | raise | — (rest = check) |
| Squeeze | `squeeze:<you>:<opener>+<caller>` | squeeze | call |
| vs 4-bet | `vs4bet:<you>:<4-bettor>` | — (`allin` = 5-bet jam) | call |
| Cold 4-bet | `cold4bet:<you>:<opener>+<3-bettor>` | cold 4-bet | — |

The scenarios that exist are listed in `spots.ts` (`LIMP_SPOTS`, `SQUEEZE_SPOTS`, …); add one there
and give it a range.

After editing, run `npm test`. It checks that every spot exists, that each hand's frequencies add up
to 100%, and that the ranges are sane, for example:
- UTG is tighter than BTN, and the BB defends wider vs later opens.
- You only continue vs a 3-bet / 4-bet with hands you opened / 3-bet.
- Iso-raising vs one limper is roughly your RFI range, and tighter vs two.
- You only overlimp small pairs and suited aces / connectors.
- Squeezing is tighter than facing a single open, and cold 4-bets stay under 4% of hands.

## How the leak finder works

All knobs are constants in **`src/coach/config.ts`**; `src/coach/leaks.test.ts` shows what each does.

1. **Answers.**
   - **Checkup answers** have weight `CHECKUP_WEIGHT = 1`.
   - **Training answers** (trainer, lesson quizzes, daily drill) count as a second source with weight `TRAINING_WEIGHT = 0.5`. Only your **first answer to each spot type per session** counts, because later answers already benefited from that session's feedback.
   - A session ends after `SESSION_GAP_MINUTES = 30` minutes without an answer.
   - Training answers older than `TRAINING_WINDOW_DAYS = 30` are ignored, and so are review-deck answers.
   - Every answer is re-graded against the current `rangeData.ts`. Mixed answers earn ½ credit; they are not mistakes.
2. **Direction** of a miss, compared with the highest-frequency action:
   - **too tight:** fold when the main play continues
   - **too loose:** continue when the main play is fold, including opening a fold hand in RFI
   - **too passive:** call/check instead of raise
   - **too aggressive:** raise when the main play is call/check, or a light 3-bet/squeeze/4-bet of a fold hand
3. **Cost** of a miss:
   - A mistake costs `0.5 + 0.5 × gap`, where gap is the frequency difference between the main play and yours.
   - A mixed answer costs `0.5 × gap`.
   - Folding a hand whose main play is a raise costs ×1.5, so folding a pure 3-bet costs 1.5 while a borderline call costs ~0.1–0.25.
4. **Slices.** Answers are grouped by:
   - spot type, hand group, position and in/out of position;
   - combinations of those: spot type × hand group, × opener seat (early/late/SB), × position, and spot type × opener × hand group.
5. **Leak rule:** a slice is a leak only when:
   - it has **≥ 8 weighted hands** (`MIN_GROUP_HANDS`), and
   - its accuracy is **≥ 15 percentage points below your overall accuracy** (`LEAK_GAP_PP`).
   With fewer hands you see "Not enough data yet". 15 pp is a deliberately cautious gap for 8–10-hand samples: small random dips don't trip it, real leaks (e.g. 45% vs 80%) do.
6. **Severity:** `score = gap in pp × average cost per hand × min(2, √(hands / 8))`. **Big** ≥ 12, **Medium** ≥ 5, else **Small** (`SEVERITY_BIG`, `SEVERITY_MEDIUM`).
7. **De-duplication:** a broad leak is dropped when a narrower flagged slice explains ≥ 60% of its misses, and a narrower one is dropped unless it is ≥ 10 pp worse than its parent. At most `MAX_LEAKS = 6` leaks are shown.
8. **Overall leak:** the rule above is relative to your own level, so someone equally weak everywhere would get no leak. When a checkup scores below `GLOBAL_LEAK_MAX_ACCURACY = 70`% and one direction holds ≥ 60% of all misses (`GLOBAL_LEAK_DIRECTION_SHARE`), an overall leak is added, e.g. "You fold too often across the board".
9. **Strengths:** at least 8 hands and ≥ 85% accuracy (`STRENGTH_MIN_ACCURACY`), not overlapping a leak, at most 3.
10. **Fixed leak:** a leak from the previous report counts as fixed (and earns the badge) only when all of these hold:
    - the new checkup is a full one, not Quick;
    - it has ≥ 8 hands in that slice, at least `FIX_MIN_CHECKUP_HANDS = 4` of them from the checkup itself;
    - the slice improved by ≥ `FIX_MIN_IMPROVEMENT_PP = 10` points;
    - the leak is no longer flagged.
11. **Fix it** drills stay inside the checkup's scope: a Core checkup's "Big pairs" leak deals big pairs in RFI, vs Open, BB Defense and vs 3-bet.

What's approximate:
- Severity and the de-duplication thresholds are heuristics calibrated on simulated players, not statistics.
- Spot type × hand group slices rarely reach 8 hands from one 60-hand checkup alone; they mostly appear once training data is added.

Other tunables:
- `src/coach/types.ts`: checkup lengths (60 / 30), review intervals (1, 3, 7, 14, 30), daily drill size (10, up to 5 reviews), checkup nudge (21 days).
- `src/coach/checkup.ts` + `config.ts`: what counts as a trivial hand (`CHECKUP_PURE_FREQ`, `CHECKUP_TRIVIAL_RADIUS`).

## Short-stack ranges

Everything assumes 6 players with equal stacks, **blinds of 0.5/1bb and no ante** (the same as the app's Sit & Go), and counts chips, not prizes. Spot ids end in the depth: `RFI:CO@25`, `vsAllin:BB:SB@10`.

| Depth | Spots | Opens | Re-raises | Source |
| --- | --- | --- | --- | --- |
| 40bb | RFI, vs Open, BB Defense, vs 3-bet | 2.2bb (SB 2.5bb) | 3-bet to 6.5–8bb, 4-bet all-in | approximation |
| 25bb | the same, and vs All-in after you raised | 2bb (SB 2.5bb) | 3-bet to 5bb, from the blinds all-in; 4-bet all-in | approximation |
| 15bb | RFI, vs Open, BB Defense, vs All-in | 2bb (SB 2.5bb) or all-in | all-in | approximation |
| 10bb | RFI, vs All-in | all-in | none | **calculated** |

- **10bb** (`node scripts/nash10.mjs`, about 2 minutes): the chip-EV Nash equilibrium of all-in or fold, using the app's hand evaluator, with up to two callers. The script checks that nobody can gain by changing their play. A test compares small blind vs big blind with published Nash charts: all-in 58.3% (published 58–58.7%), call 37.4% (37.3–38%).
- **40, 25 and 15bb:** the opens in `shortOpens.ts` are written by hand. The answers come from `node scripts/short-ranges.mjs` (about 40 seconds), a simplified model: one opponent at a time, and play after the flop is estimated. Not solver output.

## How postflop grading works

The coach is a set of simple rules on top of real equity numbers. It is **not a solver**.

1. **Ranges.** Both players start with their preflop range from `rangeData.ts`: the opener's raises, and the caller's calls.
2. **Narrowing.** Every bet, call and check reweights the range on that board, by equity and draws. Bets keep strong hands and some bluffs, calls keep medium hands and draws, checks keep mostly medium and weak hands.
3. **Your equity** against that range is counted exactly on the turn and river, and by Monte Carlo on the flop. It is seeded by the question, so the same hand always gets the same grade.
4. **Facing a bet:** your equity (slightly reduced on earlier streets, more so out of position) against the pot odds.
5. **Betting or checking:** how often the other player folds, your equity when called, and your share of the pot if you check. Dry boards prefer small bets; wet boards and very strong or weak hands prefer bigger ones.
6. **Grade:** options close to the best one are *Good*, clearly worse ones are *Mistake*, and the rest are *OK*. Extra rules stop silly results, such as shoving many times the pot.

What's approximate:
- The estimated value looks one street ahead. Later streets are hand-set adjustments.
- Opponents defend a little less than the theoretical minimum and bluff rivers a little less than balanced.
- There is no idea of who holds more of the very best hands. Flop c-bets are graded leniently: a small or half-pot bet is rarely called a mistake.
- River bluffs are often close to break-even, so several options can be *Good*.

A postflop leak needs at least 8 answers in the same kind of spot (from your last 30 days and last 300 answers) and either under 60% accuracy or 15 points below your postflop average.

## How decisions at the table are graded

Live grades are **coach advice, not solver output**, and use the first of these that fits:

1. **A drill's question.** Preflop spots with a chart (six players, 60bb or more, normal bet sizes) and postflop spots that match a drill exactly get that drill's grade. Only these count in your history and leaks. Against a Nit or a Station the live model decides, and the answer only counts when it agrees with the drill.
2. **The nearest chart.** Other preflop spots borrow the closest chart: fewer players, unusual sizes, other stacks. In a Sit & Go the chart is the one of the nearest depth (100, 40, 25, 15 or 10bb) to the effective stack, and with a full table and a stack within 20% of that depth it counts as the drill's question. The cash game always uses the 100bb charts. With two players left, the coach opens about 74% of hands on the button.
3. **Push or fold.** First in with less than 8bb, after limpers, or with 15bb or less in a cash game: all-in or fold, from tables made with `node scripts/push-fold.mjs`.
4. **Price.** Calling an all-in, or facing a raise with a short stack: your equity against the hands they are likely to have, compared with the pot odds.
5. **Postflop.** Heads-up uses the same model as the drills, with the ranges read from this hand and the bot's style. With more players, every option is priced against all of them.

What's approximate:
- The push/fold tables assume equal stacks, no antes and at most one caller, and count chips, not prizes. Calling an all-in in a Sit & Go does look at the prizes (ICM): close to the money you need more equity than the pot odds say.
- What a bot can hold is an estimate from its style and actions. The coach never sees its cards.
- The cost of a mistake in bb is a rough estimate, meant to put the biggest ones on top.

## How the bots work

- **They only see what a player would see:** their own cards, the board, the bets and everyone's style. A test plays thousands of hands and checks that every action is legal.
- **Before the flop** they play the app's own charts, made wider or tighter and more or less aggressive for each style. In a Sit & Go they use the charts of the depth nearest to the effective stack. Below 8bb they go all-in or fold by simple rules.
- **After the flop** they estimate their equity against the hands the others can hold, then compare it with the pot odds, or with how often a bet would get folds. Styles differ in how often they bet, bluff, raise, call and trap.
- **Randomness:** close decisions and bet sizes vary, so the same spot isn't always played the same way.
- **Speed:** a decision takes a few milliseconds in the worker. The "thinking" time is only for show, and is under a second.
- **In the cash game** bots top up when they fall below 60bb, and somebody new takes the seat of one with more than 250bb.

They play sensible poker but don't adapt to you, and they are no match for a strong player. The Station loses the most, as it should.

## Editing the lessons and glossary

- **Lessons:** `src/learn/lessons.ts`, one object per lesson:
  - `id`: progress is saved per id, so keep ids stable.
  - `title`, `summary`
  - `body`: blank line = paragraph, `- ` = bullet, `**bold**` = key term. Keep it to ~250 words; a test checks this.
  - `visuals`: `grid` (spot ids), `table` (a spot), `anatomy` or `sizes`.
  - `intro`: `title`, `covers` (one or two lines) and `focus` (2–3 key points).
  - `questions`: exactly 5. Each has `point` (the index of the focus point it tests) and an optional `remember` line. Four kinds:
    - `{ kind: 'hand', spotId, hand, answer }`: a hand-picked hand. The test suite checks that `answer` is the main action (≥ 60%) in `rangeData.ts`, and that the hand can reach the spot (e.g. vs a 4-bet, only hands you 3-bet).
    - `{ kind: 'random', drill }`: a random hand from a `DrillConfig`. At most 2 per quiz.
    - `{ kind: 'postflop', scenarioId, answers }`: a fixed postflop question. The test suite checks that the coach grades every listed answer *Good*.
    - `{ kind: 'choice', prompt, options, answer, explanation }`: multiple choice; `answer` is the option index.
  - Tests also check that every focus point is tested.
  - `practice`: the `DrillConfig` behind *Practice this spot*.
- `src/learn/tracks.ts` says which track each lesson is in, and in what order. To add a track (e.g. Tournaments), add an entry there and an icon in `LearnHome.tsx`. Every lesson must be in exactly one track; a test checks this.
- **Glossary:** `src/learn/glossary.ts`. `SPOT_TYPE_TERMS` picks which terms the trainer shows when you tap a spot label.

## Progress and devices

Progress (every answer, rating, streaks, lesson scores, settings, checkups and leak reports, the review deck, daily drills, badges, postflop answers, games in progress, your last 200 hands and your last 500 results of each game) is stored on each device, in your browser's IndexedDB
(`localStorage` if the browser has no IndexedDB). The latest changes are also noted in `localStorage`
(key `streetwise:unsaved`) until they're saved, so closing the app right after an answer doesn't lose it.
A failed save is tried again by itself.

Quizzes in progress and trainer sessions are saved too, so a reload or a visit to another tab picks up
where you were: the same question or hand, and the same session score. The trainer keeps one session
per drill, for the 6 most recent drills.

The save format is versioned (`version: 8`). Older data is migrated automatically on first load, and
older export files (v1–v7) can still be imported. The app never overwrites progress it can't read:
- **v7 → v8:** everything is kept. Answers, checkups and reports without a stack depth count as 100bb, and the stack picker starts at 100bb.
- **v6 → v7:** everything is kept. Play mode starts empty, with the coach on.
- **v5 → v6:** everything is kept, best scores included. Lessons you could already open before the tracks stay open, even if their track is still locked. Your last training mode is pre-selected in Train.
- **v4 → v5:** everything is kept. Postflop answers start empty and sounds are on at a low volume. The old save stays in `localStorage` (key `preflop-trainer:data`) as a backup and is no longer updated.
- **v3 → v4:** everything is kept (history, rating, streaks, lesson scores, settings, quiz and trainer resume state). The review deck starts with your distinct mistakes from the last 14 days (at most 40), due today. There are no checkups, daily drills or badges yet; badges you already qualify for (e.g. 500 hands) are awarded on first load.
- **v2 → v4:** everything is kept (history, rating, lesson scores, settings). It starts with no quiz or trainer session in progress.
- **v1 → v4** (key `preflop-trainer:v1`):
  - History, rating and streaks are kept as they are.
  - A v1 drill selection covering all v1 spot types and positions becomes *Standard*; a narrowed selection becomes *Custom* with the same choices.
- A saved quiz that no longer matches its lesson (e.g. after you edit the questions) is dropped. Best scores are unaffected.

If the app finds progress it can't read (damaged, or saved by a newer version), it leaves it untouched and
shows *Progress isn't being saved*, with a button to download a copy. The same warning appears when a save fails,
for example because the browser's storage is full.

To move progress between devices, use **Settings → Export progress**. That downloads a `.json` file;
open the app on the other device and use **Settings → Import progress**. Import *replaces* that
device's progress.

## Install as an app (PWA)

- **iPhone / iPad (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** menu → *Install app*.
- **Desktop (Chrome / Edge):** the install icon in the address bar.

Once installed it opens full-screen, respects the iPhone notch (safe areas), and works offline.
Updates are picked up automatically the next time you open it online.

## Deploying (GitHub Pages)

GitHub Pages was chosen because the repo is public and already on GitHub: it needs no extra account or
token, and the workflow in `.github/workflows/deploy.yml` does everything. Vercel would also work but
means connecting another service.

The Vite `base` is set to `/poker-trainer/` in `vite.config.ts`, matching
`https://teojancek.github.io/poker-trainer/`. If you rename the repo, change `BASE` there.

One-time setup:
1. **Enable Pages:** on GitHub, open the repo → **Settings → Pages**. Under *Build and deployment → Source*, choose **GitHub Actions**.
2. **Get the code onto `main`:** merge the feature branch (open a pull request and merge it).
3. **Check the deploy:** every push to `main` runs the workflow (tests → build → deploy). Watch it in the **Actions** tab. You can also start it by hand with *Run workflow*.
4. **Open the site:** https://teojancek.github.io/poker-trainer/

Pull requests run the tests and build but don't deploy.

## Regenerating the icons

`npm run icons` renders the icon SVG (defined in `scripts/generate-icons.mjs`) to all PNG sizes. It
needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).

## Ideas for what's next

- **Bigger tournaments** with prizes in the advice (ICM), antes and more seats, plus a Tournaments track in Learn.
- **Bots that adapt:** folding less when you bluff often, bluffing more when you fold.
- **Play from here:** jump into a hand in the review and try another line.
- **Pick your table:** choose the styles you want to practice against, and the stack depth (40bb / 200bb).
- **Leak trends:** a per-leak sparkline across checkups, and a win rate per position in play mode.
- **Adaptive checkups:** spend more hands on the slices that were close to the leak threshold last time.
- **3-bet pots after the flop** as a drill.
