# Preflop Trainer — 6-max NLHE, 100bb

A mobile-first study app for **preflop decisions in 6-max No-Limit Hold'em cash games (100bb)**, with a step-by-step course.
You get a random spot (your position, your two cards, the action before you), pick an action, and
get instant feedback: Correct / Mixed / Mistake, the correct frequencies, a short explanation, and
the full 13×13 range with your hand highlighted.

- **Stack:** Vite, React and TypeScript (strict), Tailwind CSS v4, Vitest. No backend.
- **Works everywhere:** phone, tablet and desktop, in portrait and landscape. It installs as a PWA and works offline.
- **Live site:** https://teojancek.github.io/poker-trainer/ (once deployed, see below)

## Features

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

- **Training modes** (picked on Home or in Settings; the last one is remembered):
  - *Beginner*: RFI and BB defense vs a single open only. You're only dealt clear-cut hands (one action ≥ 85%), and the feedback explains the basic idea in simple words.
  - *Standard*: RFI, facing an open, BB defense and facing a 3-bet, mixed hands included.
  - *Advanced*: Standard plus every new spot below, always weighted toward close decisions.
  - *Custom*: you choose the spot types and positions in Settings.
- **Trainer:** 71 spots in nine types:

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
- **Learn:** a 10-lesson course:
  1. Positions & the grid
  2. RFI
  3. Bet sizing
  4. Facing an open
  5. BB defense & pot odds
  6. Facing a 3-bet
  7. Limpers
  8. Squeezes
  9. 4-bets & 5-bet all-ins
  10. Common low-stakes mistakes

  Each lesson has four steps:
  1. A short read with diagrams (range grids, a table, the grid anatomy, a sizing table).
  2. A **quiz intro** card: what the quiz covers and 2–3 points to focus on.
  3. **5 questions written for that lesson.** Most are hand-picked hands that test the lesson's points, such as A5s vs A5o, or the same K5s in the BB vs the button and vs UTG. Some lessons add one random hand. The concept lessons (1, 3, 5, 10) mix in multiple-choice questions. Every answer shows the normal explanation plus "Remember from the lesson: …".
  4. Your score (pass = 3/5; mixed counts ½) with *Next lesson*, *Retry* and *Practice this spot*.

  Lessons unlock in order; *Settings → Unlock all lessons* skips that. The course page shows checkmarks, % complete and your best score per lesson.

  **Quizzes are saved as you go.** If you leave mid-quiz (another tab, a link, closing the app), the lesson and the Learn page show *Resume quiz (question 3/5)* with the same cards, or *Restart*.

  A **glossary** (RFI, limp, iso-raise, squeeze, cold 4-bet, pot odds, …) is linked from Learn. Inside a quiz or the trainer it opens as a sheet, so you never lose your hand.
- **Keyboard shortcuts:** <kbd>F</kbd> fold, <kbd>C</kbd> call / check / overlimp, <kbd>R</kbd> raise / 3-bet / iso / squeeze / 4-bet, <kbd>A</kbd> all-in, <kbd>Space</kbd>/<kbd>Enter</kbd> next hand. Multiple-choice questions: <kbd>A</kbd>–<kbd>D</kbd> or <kbd>1</kbd>–<kbd>4</kbd>.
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
  - Overall accuracy, plus accuracy per spot type (all nine), per position and per lesson quiz
  - Current and best streak
  - "Your weakest spots" (at least 10 hands each), each with a **Drill** button
  - Lesson quiz hands count everywhere, like trainer hands
- **Range viewer:** browse every spot's grid, tap a hand to see its frequencies and the explanation.
- **Settings:**
  - Training mode, and the Custom selection of spot types and positions
  - Dealing mode, 4-colour deck, unlock all lessons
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
    spots.ts              spot definitions, bet sizes, table state before you act
    ranges/
      rangeData.ts        ← ALL RANGES LIVE HERE (edit this file)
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
  learn/
    lessons.ts            ← ALL LESSON CONTENT (one object per lesson)
    glossary.ts           ← glossary terms + which terms each spot type shows
    progress.ts           quiz scoring, unlocking, completion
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
  state/                  localStorage store, versioned save format + migration, export/import
  components/             UI building blocks (table, cards, range grid, TrainerSession, …)
  screens/                Home, Trainer, Learn, Glossary, Ranges, Progress, Stats, Settings,
                          Checkup, Report, Review, Daily
  router.ts               tiny hash router (#/train?type=RFI), works on GitHub Pages
public/                   icons (generated by `npm run icons`)
scripts/generate-icons.mjs
.github/workflows/deploy.yml
```

## Editing the ranges

All ranges are in **`src/poker/ranges/rangeData.ts`**. They are **approximations** of common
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

## Editing the lessons and glossary

- **Lessons:** `src/learn/lessons.ts`, one object per lesson:
  - `id`: progress is saved per id, so keep ids stable.
  - `title`, `summary`
  - `body`: blank line = paragraph, `- ` = bullet, `**bold**` = key term. Keep it to ~250 words; a test checks this.
  - `visuals`: `grid` (spot ids), `table` (a spot), `anatomy` or `sizes`.
  - `intro`: `title`, `covers` (one or two lines) and `focus` (2–3 key points).
  - `questions`: exactly 5. Each has `point` (the index of the focus point it tests) and an optional `remember` line. Three kinds:
    - `{ kind: 'hand', spotId, hand, answer }`: a hand-picked hand. The test suite checks that `answer` is the main action (≥ 60%) in `rangeData.ts`, and that the hand can reach the spot (e.g. vs a 4-bet, only hands you 3-bet).
    - `{ kind: 'random', drill }`: a random hand from a `DrillConfig`. At most 2 per quiz.
    - `{ kind: 'choice', prompt, options, answer, explanation }`: multiple choice; `answer` is the option index.
  - Tests also check that every focus point is tested.
  - `practice`: the `DrillConfig` behind *Practice this spot*.
- Reorder the array to reorder the course.
- **Glossary:** `src/learn/glossary.ts`. `SPOT_TYPE_TERMS` picks which terms the trainer shows when you tap a spot label.

## Progress and devices

Progress (every answer, rating, streaks, lesson scores, settings, checkups and leak reports, the review deck, daily drills, badges) is stored in your browser's
`localStorage` on each device.

Quizzes in progress and trainer sessions are saved too, so a reload or a visit to another tab picks up
where you were: the same question or hand, and the same session score. The trainer keeps one session
per drill, for the 6 most recent drills.

The save format is versioned (`version: 4`, key `preflop-trainer:data`). Older data is migrated
automatically on first load, and older export files (v1–v3) can still be imported:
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

- **Leak trends:** a per-leak sparkline across checkups.
- **Adaptive checkups:** spend more hands on the slices that were close to the leak threshold last time.
- **Spaced repetition by concept:** review a whole hand group in a spot, not just the exact hand.
- More stack depths (40bb / 200bb) and ante games.
