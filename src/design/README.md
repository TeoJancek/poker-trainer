# Streetwise design system

Dark, green-felt identity with a mint accent. Clean data look (GTO Wizard) + rewarding streak feel.
Everything is in `src/index.css` (tokens + component styles) and `src/design/*` (React components).

```ts
import { Button, Card, StatTile, ProgressRing, LineChart, TargetIcon } from '../design';
```

Dev gallery: run `npm run dev` and open `/poker-trainer/src/design/showcase.html` (not in the production build).
`DesignShowcase` (src/design/Showcase.tsx) can also be mounted on a dev-only route.

## Tokens (Tailwind v4 `@theme`, so each is a utility: `bg-surface`, `text-danger`, `rounded-card`, `shadow-glow`…)

| Group | Tokens |
| --- | --- |
| Background layers | `bg-deep` (focus mode) · `bg` (app) · `surface` (cards) · `surface-2` (tiles, inputs) · `surface-3` (tracks, selected) · `surface-elevated` (sheets, tooltips) · `overlay` |
| Borders | `line` · `line-strong` · `line-subtle` |
| Text | `ink` = `fg` (primary) · `muted` = `fg-secondary` · `faint` = `fg-muted` (captions) · `dim` (**non-text only**) |
| Accent | `mint` · `mint-strong` (hover/pressed) · `mint-ink` (text on mint) · `mint-soft` (tinted bg) |
| Semantic | `success` · `warning` · `danger` · `info`, each with `-soft` (bg), `-line` (border) and `on-*` (text on the solid colour) |
| Legacy | `good` `warn` `bad` (Correct/Mixed/Mistake), `act-*` (range actions), `felt` `felt-dark` `rail`, `flame` `flame-hot` |
| Radii | Tailwind defaults (`rounded-xl` 12px, `2xl` 16px, `3xl` 24px) + `rounded-control` 14px (chips, small buttons) · `rounded-tile` 16px (tiles, buttons) · `rounded-card` 24px (cards) · `rounded-hero` 28px |
| Shadows | `shadow-card` · `shadow-raised` (hover, sheets, tooltips) · `shadow-glow` / `shadow-glow-sm` (mint) · `shadow-glow-warning` · `shadow-glow-danger` |
| Motion | `ease-snappy` (default), `ease-out`, `ease-spring`; durations `--dur-fast` 150 / `--dur-base` 200 / `--dur-slow` 250 ms (or `duration-150/200/250`) |

TS mirrors live in `src/components/theme.ts`: `Tone` (`neutral | mint | success | warning | danger | info`),
`TONE_COLOR` (CSS var per tone, for SVG), `TONE_HEX`, `TONE_CLASSES` (`text` / `soft` / `line` / `solid` class sets),
`accuracyTone(pct)` (≥ 85 success, ≥ 65 warning, else danger), `ACTION_COLORS`, `cx()`.

### Type scale

| Utility | Size / line-height / weight | Use |
| --- | --- | --- |
| `text-display` | 40→56px (fluid) / 1.02 / 750, −0.035em | hero numbers (score, streak) |
| `text-title` | 26→32px (fluid) / 1.12 / 700 | page titles |
| `text-heading` | 17px / 1.3 / 650 | card titles |
| `text-body` | 15px / 1.55 | paragraphs |
| `text-caption` | 13px / 1.4 / 500 | meta, labels, hints |
| `text-stat` | 26px / 1.1 / 700 | StatTile values |
| `eyebrow` | 12px / 650 / uppercase, 0.08em | section labels |
| `tabular` / `num` | tabular figures (`num` adds −0.01em tracking) | **every stat, %, counter, axis label** |

Sizes are in rem, so they follow the user's text size. There is no global `tnum` (in Inter it widens hyphens: "3 - bet"); opt in with `tabular`/`num`.

### Spacing conventions (Tailwind 4px scale)

Page gutter `px-safe` (16px + safe area) · between sections `space-y-5` (20px) · card padding `Card padding="md"` (16 → 20px at `sm`) ·
grids of tiles `gap-2.5`/`gap-3` · inside cards 12–16px between rows. Phone first; at `md`/`lg` use 2–3 column grids, not stretched cards.

## Components

| Component | Example |
| --- | --- |
| `Button` | `<Button variant="primary" size="lg" leadingIcon={<BoltIcon />} fullWidth loading={saving}>Start</Button>` — variants `primary · secondary · ghost · danger · subtle`; sizes `sm` 40px (+44px hit area) · `md` 48 · `lg` 56; `iconOnly` (+ `aria-label`) |
| `LinkButton` | `<LinkButton href={href('/daily')} variant="primary" trailingIcon={<ArrowRightIcon />}>Go</LinkButton>` (`disabled` supported) |
| `buttonClass()` | class string for custom button-looking elements |
| `Card` | `<Card tone="accent" padding="lg">…</Card>` · tones `default · raised · accent · success · warning · danger · info` · padding `none · sm · md · lg` · `href`/`onClick` make it interactive (hover lift + press) · `as="li"` |
| `SectionHeader` | `<SectionHeader title="Quick drills" subtitle="…" action={{ label: 'See all', href }} />` (`variant="heading"` for a bolder title) |
| `Divider` | `<Divider />` · `<Divider label="or" />` · `<Divider vertical />` |
| `StatTile` | `<StatTile label="Rating" value={1184} delta={24} hint="Best 1210" icon={TrophyIcon} tone="mint" size="md" />` (`unit`, `deltaSuffix`, `deltaInvert`, `deltaLabel`, `bare`) |
| `Delta` | `<Delta value={-3} suffix="%" label="since last checkup" />` → ▼ −3% (arrow + sign + colour + sr text) |
| `ProgressBar` | `<ProgressBar value={23} max={60} size="slim" label="Checkup progress" valueText="Hand 23 of 60" />` · `tone="auto"` for accuracy · `role=progressbar` |
| `ProgressRing` | `<ProgressRing value={78} size={140} glow label="Checkup score"><span className="text-display">78</span></ProgressRing>` — draws in on mount |
| `Badge` / `Pill` | `<Badge tone="success" icon={CheckIcon} variant="soft">Done</Badge>` (`solid`, `outline`, `size="sm"`) |
| `SeverityPill` | `<SeverityPill severity="big" />` → ⚠ Big leak (red) · medium → Medium leak (amber) · small → Small leak (blue). `SEVERITY_META` |
| `ResultPill` | `<ResultPill result="mistake" />` → ✕ Mistake. `RESULT_META` |
| `IconBadge` | `<IconBadge icon={RepeatIcon} tone="info" size="md" solid? />` (sm 32 · md 40 · lg 48 · xl 64) |
| `Chip` | `<Chip selected={on} onClick={toggle} icon={…} count={6}>BTN</Chip>` |
| `SegmentedControl` | `<SegmentedControl label="Range" value={v} onChange={setV} options={[{ value: 'week', label: 'Week' }]} />` (radio group, arrow keys) |
| `Switch` | `<Switch checked={x} onChange={setX} label="4-colour deck" />` |
| `Sheet` | `<Sheet title eyebrow subtitle onClose footer={<Button …/>} size="lg">` — focus trap, scroll lock, focus returns; `isModalOpen()` |
| `EmptyState` | `<EmptyState icon={ClipboardIcon} title="No leaks yet" text="Take your first checkup to see your leaks." action={<LinkButton …/>} compact? />` |
| `ListRow` | `<ListRow icon={RepeatIcon} title="Review" subtitle="6 due" trailing={<Badge>6</Badge>} href={…} />` (or `leading={…}`, `onClick`) |
| `PageTitle` / `PageHeader` | `<PageHeader title="Progress" eyebrow="Coach" subtitle backHref={href('/')} action />` |
| `Skeleton` / `SkeletonText` / `Spinner` | loading states |
| `HandChip` | `<HandChip hand="K5s" tone="danger" size="sm" showLabel? onClick? />` — two tiny cards (suited = same suit) |
| `MiniHandGrid` | `<MiniHandGrid highlight={handsInGroup(g)} emphasis={['K5s']} label="Suited kings" tone="danger" range? className="w-28" />` |
| `StreakFlame` | `<StreakFlame count={7} state="active|pending|off" size="sm|md|lg|xl" label="days" vertical? />` |
| `Celebration` | inside a `relative overflow-hidden` box: `<Celebration playKey={n} variant="confetti|glow" />` (~1.1s; reduced motion: nothing / static glow) |
| `ResultFeedback` | `<ResultFeedback result={answer?.result} trigger={handIndex}>…</ResultFeedback>` — ~250ms green pulse (correct), amber pulse (mixed), subtle shake + red ring (mistake). Or `resultAnimationClass(result)` |
| `LineChart` | `<LineChart data={[{ x, y, note? }]} ariaLabel="Rating over time" valueName="Rating" formatX formatY yDomain={[0, 100]} reference={{ y: 1000, label: 'Start' }} xMode="index" empty={{ title, text, action }} />` |
| `BarChart` | `<BarChart ariaLabel="Accuracy by spot" series={[{ label: 'This week' }, { label: 'Last week', tone: 'context' }]} data={[{ label: 'BB Defense', short: 'BB', values: [78, 54] }]} max={100} format={(v) => \`${v}%\`} orientation="auto" />` |
| `Sparkline` | `<Sparkline values={[…]} width={96} height={32} label? />` |
| `MonthHeatmap` | `<MonthHeatmap year={2026} month={11} values={{ '2026-12-03': 10 }} completed={[…]} today="2026-12-21" onSelect? />` (Monday first) |
| `stagger(i)` / `usePrefersReducedMotion()` | `<li className="animate-slide-up" style={stagger(i)}>` |

### Table, cards and action bar (`src/components/table`, `PlayingCard.tsx`)

Contract: `table/types.ts`. Live examples (preflop, flop, turn, river, all-in, named seats, 4-colour): the **Table** card of the showcase.

```tsx
<div className="[--table-max-h:40vh]">
  <TableView
    model={{ seats, heroId: 'BB', dealerId: 'BTN', pot: 9.1, totalPot: 16, board, boardSeen: 3 }}
    fourColor={settings.fourColorDeck}
    dealKey={handId}
  />
</div>
<ActionBar
  actions={[
    { id: 'fold', label: 'Fold', tone: 'fold', shortcut: 'F' },
    { id: 'call', label: 'Call', detail: 'adds 6.9bb', tone: 'call', shortcut: 'C' },
    { id: 'raise', label: 'Raise to\u00a020.7bb', detail: 'adds 20.7bb', tone: 'raise', shortcut: 'R' },
  ]}
  onAction={act}
/>
```

- **TableView**: 2–6 seats, clockwise, hero at the bottom. `board` undefined = wide preflop table with the pot in the middle; any array (also `[]`) = the taller table (1.22:1) with five card places. Only cards from index `boardSeen` on flip in. A new `dealKey` deals again.
- Height: set `--table-max-h` on a parent (default 60vh). Everything inside is sized in `cqw` (1% of the table width), positions are in `table/layout.ts`, styles are `.pt-*` in `index.css`. Keep the table ≥ 260px wide, or the minimum text sizes get tight.
- Screen readers hear one sentence (`describeTable`): pot, board, then every seat.
- **ActionBar**: 2–6 buttons (2, 3, 2×2, 3+2, 3×2; one row when the bar is wide). It shows shortcuts on devices with a mouse, but the screen handles the keys. Labels wrap at spaces, never truncate.
- **Sizes are "raise to" totals** and the detail line says what hero adds: "3-bet to 10bb" / "adds 9bb". Preflop: `spotBarActions(spot)`, `spotToTable(spot)`.
- **PlayingCard**: `size` `lg` (hole cards, tilted) · `md` (board, width `--card-w`) · `sm`; `fourColor`; `animate={false}` for cards already on the table. Suits are SVG paths (`SUIT_PATH`), never emoji.

Layout variants: `wide:` (two columns) · `short:` (phone landscape) · `compact:` (portrait phones up to 700px tall) · `topnav:` · `can-hover:`.

Icons (`src/components/icons.tsx`, also re-exported from `../design`): 24 grid, 1.8 stroke, round caps, `currentColor`.
`ICONS` maps names → components (`'target' 'cards' 'flame' 'star' 'check' 'trophy' 'calendar' 'review' 'bolt' …`), `getIcon(name)` falls back to star.
Note: `PlayIcon` is the legacy *cards* icon (Train tab, = `CardsIcon`); the triangle is `PlayTriangleIcon` (`ICONS.play`).

Legacy `src/components/ui.tsx` (`Button`, `LinkButton`, `Panel`, `SectionTitle`, `Chip`, `Segmented`, `Toggle`, `StatTile`, `Kbd`, `AccuracyBar`) now wraps these, same props.
Component styles (`.ds-btn`, `.ds-card`, `.ds-chip`) live in the CSS `components` layer, so a utility in `className` (`h-14`, `px-8`, `rounded-xl`) always wins.

The table of a hand being played or replayed is `LiveTable` (`table/LiveTable.tsx`, positions in `liveLayout.ts`, styles `.pt-live`).
It fills its parent and sizes everything in `--u`, 1% of its shorter side, with minimum pixel sizes for text. It draws one
`LiveTableModel`; the play room and the hand review each build their own.

## Motion

Animation classes: `animate-fade-in` · `animate-slide-up` · `animate-slide-in-right` / `-left` (next hand) · `animate-scale-in` · `animate-pop` ·
`animate-correct` · `animate-mixed` · `animate-wrong` · `animate-progress` (bar fill, use with `origin-left`) · `animate-reveal` (report reveal) ·
`animate-flame` · `animate-shimmer` · `animate-line-draw` · `animate-confetti` · `animate-glow-burst` · `animate-deal` (hole cards) · `animate-flip-in` (board cards).
Use them as **class names** (Tailwind only emits a keyframe when its class appears in the source).

Rules: transitions 150–250ms with `ease-snappy`; press state `active:scale-[0.98]`; no loops except the streak flame and skeleton shimmer;
under `prefers-reduced-motion` every animation/transition finishes instantly, delays are dropped and loops run once — every keyframe ends in its
visible state, so **never hide content until an animation runs** (no JS-only reveals). Confetti renders nothing with reduced motion.

## Accessibility

- Contrast (WCAG AA, measured): `ink` 13.4–17.1:1, `muted` 6.4–8.1:1, `faint` 4.6–5.9:1 on `bg`/`surface`/`surface-2`/`surface-3`;
  `mint`/`success`/`warning`/`info` ≥ 5.9:1 as text on any surface, `danger` ≥ 5:1 (also on its soft bg); `mint-ink` on mint 11.8:1.
  `dim` (#5c6660, 3.2:1) is for non-text only (decorative strokes, empty-day glyphs).
- Never colour alone: results and severities always get an icon + label (`ResultPill`, `SeverityPill`), deltas get ▲/▼ + sign, active tabs a filled pill, drill-done days a ✓.
- Tap targets ≥ 44px (small controls get an invisible `hit-44` area). Visible focus: mint 2px outline (global `:focus-visible`).
- Charts: keyboard-inspectable (←/→, Home/End, Esc), live region for the inspected value, and a visually hidden data table.
- Text sizes in rem; layouts must survive 200% text (use `min-w-0`, `truncate` or wrapping, not fixed heights).
