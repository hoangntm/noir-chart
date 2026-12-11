# Wireframes: chart.noir.io.vn

Low-fidelity layouts for C6. Desktop drawn at 1440 px (content 1200, side padding 120), mobile at 390 px (side padding 20). Copy shown is the real copy unless marked `‹…›`. Styles, tokens and motion: `/DESIGN.md`, `site-tokens.css`, `MOTION.md`.

Legend:

```
════════   engraved rule (1 px dark + 1 px light)
LABEL      Label style: 11 px, 500, uppercase, +0.09 em, Ink 3
[■ Text →] primary button (ink pill)      (◦ Text) secondary / pebble pill
╭──╮ ╰──╯  raised card (radius 24)        ┌┄┄┐ └┄┄┘ sunk well (code, input, CLI strip)
~~~~       live chart                     ▓ ink text   ░ grey (second voice) text
```

---

## Shared: header and footer

Desktop header (64 px, sticky; engraved bottom rule appears after 8 px of scroll):

```
| ◩ noir-chart          Docs   Gallery   Themes   Changelog          (GH)  (☾)  [■ Get started] |
```

Mobile header:

```
| ◩ noir-chart                                         (☾)  (☰) |
```

Mobile menu (full-screen sheet on ground, focus trapped, Esc closes):

```
| ◩ noir-chart                                              (✕) |
|                                                               |
|  Docs                                                         |
|  Gallery                                                      |  ← Headline size links
|  Themes                                                       |
|  Changelog                                                    |
|  ═══════════════════════════════════════════════════════════  |
|  GitHub ↗        npm ↗                                        |
|  [■ Get started →                                          ]  |
```

Footer (desktop):

```
════════════════════════════════════════════════════════════════════════════════════════════
 ◩ noir-chart              PRODUCT            PROJECT             ECOSYSTEM
 Charts that move only     Docs               GitHub ↗            noir.io.vn ↗
 when the data does.       Gallery            npm ↗
                           Themes             License (MIT)
                           Changelog
                 ┌─────────────────────────────────────────────────────────┐
                 │        n o i r - c h a r t   (engraved, 18vw, static)   │  aria-hidden
                 └─────────────────────────────────────────────────────────┘
════════════════════════════════════════════════════════════════════════════════════════════
 © 2026 NOIR-CHART · MIT                                                   CHART.NOIR.IO.VN
```

Footer (mobile): the four groups stack; the engraved wordmark spans the width at 18vw.

---

## `/` Landing: desktop

```
┌──────────────────────────────────────── 1440 ─────────────────────────────────────────────┐
│ header                                                                                     │
│                                                                                            │
│  cols 1–5                              cols 5–12 (bleeds to the right edge)                │
│                                                                                            │
│  ▓▓▓▓▓▓ ▓▓▓▓ ▓▓▓▓                                                          418.1 ppm      │ ← Stat (300) + unit
│  Charts that move                                                    ~~~~~~~~~~~~~●      │   ● Deep Water end dot
│  ░░░░ ░░░░ ░░░ ░░░░                                       ~~~~~~~~~~~~                    │
│  only when the                                   ~~~~~~~~~~~                              │ ← hero line, Ink 1.75
│  ░░░░ ░░░░.                          ~~~~~~~~~~~                                          │   no grid, no y axis
│  data does.                 ~~~~~~~~~                                                     │
│                      ~~~~~~~                                                              │
│  Free, open-source chart components for React and Angular.                                 │
│  Copy the source into your project, theme it with CSS                                      │
│  variables, ship it accessible.                     1958                            2026   │
│                                                     CO₂ AT MAUNA LOA, MONTHLY · NOAA GML   │
│  [■ Read the docs →]  (◦ $ npx @noir-ui/chart@latest add line-chart  ⧉)                    │
│                                                                                            │
│  MIT · React 19 · Angular 20 · 0 runtime dependencies in core.                             │
│                                                                                            │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  FORMS                                                                LINE · AREA · BAR    │
│                                                                                            │
│  One dataset, three forms.                                                                 │
│  ░░░░░ ░░ ░░░ ░░░░ ░░░░ ░░ ░░░░░                                                            │
│  ┃ 01 Line                              ╭──────────────────────────────────────────────╮  │
│  ┃ For change over time.                │  TEMPERATURE ANOMALY, 2025      NASA GISTEMP │  │
│  ┃ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐       │                                              │  │
│  ┃ ┆ <LineChart data={…} />     ┆       │   ~~~~~~~~~~ → ▒▒▒▒▒▒▒▒▒ → ▌▌▌▌▌▌▌▌▌▌▌▌      │  │ ← morphs with scroll
│  ┃ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘       │                                              │  │   (pinned ≈ 220 % vh)
│    02 Area           (Ink 3)            │  Jan  Feb  Mar  …                       Dec  │  │
│    03 Bar            (Ink 3)            ╰──────────────────────────────────────────────╯  │
│  ┃ = 2 px Deep Water marker, moves to the active step                                     │
│                                                                                            │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  BUILT IN                                                              MEASURED AT BUILD   │
│                                                                                            │
│  Small on the wire.                  ①  ‹n.n› kB    core, minified + gzip                  │
│  ░░░░░░ ░░ ░░░ ░░░░░░.               ───────────────────────────────────────────────       │
│                                      ②  10          presets, React and Angular             │
│                                      ───────────────────────────────────────────────       │
│                                      ③  2           frameworks, one core                   │
│                                      ───────────────────────────────────────────────       │
│                                      ④  0           runtime dependencies in core           │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  GALLERY                                                                     10 PRESETS    │
│                                                                                            │
│  Ten presets. Every one is yours.                        Open the gallery →                │
│  ╭───────────────────────────────╮ ╭──────────────────────╮                               │
│  │ LINE CHART               01   │ │ BAR CHART       02   │                               │
│  │  ~~~~~~~~~~~~~~~~~~           │ │  ▌ ▌▌ ▌ ▌▌▌ ▌        │                               │
│  │ Multi-series, monotone.       │ │ Grouped and stacked. │                               │
│  ╰───────────────────────────────╯ ╰──────────────────────╯                               │
│  ╭──────────────╮ ╭──────────────╮ ╭──────────────────────╮                               │
│  │ PIE  03      │ │ RADIAL  04   │ │ SPARKLINE       05   │                               │
│  │   ◯ donut    │ │   ◎ rings    │ │  $12,480  ~~~~~●     │                               │
│  ╰──────────────╯ ╰──────────────╯ ╰──────────────────────╯                               │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  THEMING                                                               CSS VARIABLES       │
│                                                                                            │
│  One block of CSS.                (◦ Still) (◦ Ink) (◦ Tide)   [ Light | Dark ]            │
│  ░░░░░ ░░░░ ░░ ░░░░ ░░░░░.        ╭─────────────────────╮  ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐   │
│  Build a theme →                  │ ▌▌ ▌ ▌▌   ~~~~~~    │  ┆ :root {                ┆   │
│                                   │                     │  ┆   --chart-1: #21459d;  ┆ ⧉ │
│                                   ╰─────────────────────╯  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘   │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  ACCESSIBILITY                                                          WCAG 2.2 AA        │
│                                                                                            │
│  Every chart is one tab stop. Arrow keys walk the     ╭──────────────────────────────╮    │
│  data, a screen reader hears each value, and a real   │  ~~~~~~~~●~~~~~~             │    │
│  table sits underneath for anyone who wants the       │  [←] [→] [↑] [↓] [Home] [End] │    │
│  numbers.            (words ink in with scroll)       │  "Revenue, March: $4,200.    │    │
│                                                       │   3 of 12."                  │    │
│                                                       ╰──────────────────────────────╯    │
├─ ══════════════════════════════════════════════════════════════════════════════════════ ──┤
│  FRAMEWORKS                                                       REACT · ANGULAR          │
│                                                                                            │
│  Same props. Same pixels.            [ React | Angular ]                                    │
│  ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐   ╭───────────────────────────────╮                │
│  ┆ <LineChart data={data}           ┆   │  ~~~~~~~~~~~~~~~ (same output)│                │
│  ┆   series={series} />             ┆   ╰───────────────────────────────╯                │
│  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘                                                    │
│                                                                                            │
│   ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐       │
│  (   ▓▓▓▓▓ ▓▓▓▓ ▓▓▓ ▓▓▓▓▓.                     [■ Read the docs →]                  )      │ ← sunk pill band
│  (   Start with one chart.                     (◦ $ npx @noir-ui/chart init  ⧉)     )      │
│  (   ░░░░ ░░░ ░░░░░░.  Keep the source.                                             )      │
│   └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘       │
│ footer                                                                                     │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

Notes:
- Each section fills one screen at 1440 × 900 (the story section is pinned for ≈ 2.2 screens of scroll).
- The proof numbers are filled from the build (`‹n.n›`), never typed by hand.
- The hero Stat (`418.1 ppm`) is the latest bundled value; it follows the pointer (MOTION.md §4).

## `/` Landing: mobile (390)

```
┌──────────── 390 ────────────┐
│ ◩ noir-chart       (☾) (☰) │
│                             │
│ Charts that move            │ ← Display 44 px
│ only when the               │
│ data does.                  │
│                             │
│ Free, open-source chart     │
│ components for React and    │
│ Angular. Copy the source…   │
│                             │
│ [■ Read the docs →       ]  │ ← full width
│ (◦ npx @noir-ui/chart… ⧉ )  │ ← full width, scrolls horizontally inside
│                             │
│                  418.1 ppm  │
│ ~~~~~~~~~~~~~~~~~~~~~~~~~●  │ ← hero chart 260 px, full bleed
│ 1958                  2026  │
│ CO₂ AT MAUNA LOA · NOAA GML │
│ ═══════════════════════════ │
│ FORMS       LINE·AREA·BAR   │
│ One dataset, three forms.   │
│ 01 Line                     │
│ For change over time.       │
│ ╭─────────────────────────╮ │ ← unpinned: three cards,
│ │ ~~~~~~~~~~~~~~          │ │   each draws once on enter
│ ╰─────────────────────────╯ │
│ 02 Area …  ╭───────────╮    │
│ 03 Bar  …  ╭───────────╮    │
│ ═══════════════════════════ │
│ BUILT IN                    │
│ ① ‹n.n› kB  core, gzip      │
│ ② 10        presets         │
│ ③ 2         frameworks      │
│ ④ 0         runtime deps    │
│ ═══════════════════════════ │
│ GALLERY (cards stack 1-up)  │
│ THEMING (chart, then code)  │
│ ACCESSIBILITY (text, chart) │
│ FRAMEWORKS (tabs, code)     │
│ (closing band, stacked)     │
│ footer                      │
└─────────────────────────────┘
```

---

## `/gallery`: desktop

```
┌──────────────────────────────────────── 1440 ─────────────────────────────────────────────┐
│ header                                                                                     │
│                                                                                            │
│  Gallery                                                                                   │
│  ░░░░░ ░░░░░░, ░░░░.   (Every preset, live.)                                               │
│                                                                                            │
│  ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  │ ← sticky filter bar (sunk pill)
│  ┆ (All)(Line)(Area)(Bar)(Pie)(Radial)(Sparkline)(Scatter)(Parts)  [React|Angular] (Still▾)┆ │
│  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘  │
│                                                                                            │
│  ╭──────────────────────────╮ ╭──────────────────────────╮ ╭──────────────────────────╮   │
│  │ LINE CHART            01 │ │ LINE CHART            02 │ │ LINE CHART            03 │   │
│  │                          │ │                          │ │                          │   │
│  │  ~~~~~~~~~~~~~~~~~~      │ │  ~~~~ ~~~~ (gaps)        │ │  ┐_┌┐_┌ (step)           │   │ ← live, 240 px
│  │                          │ │                          │ │                          │   │
│  │ Multi-series             │ │ Missing values           │ │ Step curve               │   │
│  │ (◦ noir-chart add line-chart ⧉)          (◦ Code)     │ │ …                        │   │
│  ╰──────────────────────────╯ ╰──────────────────────────╯ ╰──────────────────────────╯   │
│  ╭──────────────────────────╮ ╭──────────────────────────╮ ╭──────────────────────────╮   │
│  │ AREA CHART            04 │ │ AREA CHART  stacked   05 │ │ AREA CHART  expand    06 │   │
│  ╰──────────────────────────╯ ╰──────────────────────────╯ ╰──────────────────────────╯   │
│  … bar (vertical, horizontal, grouped, stacked, negative), pie (pie, donut, donut+label), │
│  radial (ring, multi-ring, 270°), sparkline (line, area, bar, KPI card), scatter (single, │
│  multi-symbol, bubble), parts (tooltip indicators, legend positions, theme)  ≈ 24 cards   │
└────────────────────────────────────────────────────────────────────────────────────────────┘

Code sheet (opens from the right, 560 px, focus moves in; Esc or ✕ closes; scrim on ground at 40 %):

                                         ┌───────────────────────────────────────┐
                                         │ LINE CHART · MULTI-SERIES        (✕)  │
                                         │ [React | Angular]                      │
                                         │ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐   │
                                         │ ┆ $ npx @noir-ui/chart add line-c… ┆ ⧉ │
                                         │ ┆ $ npx shadcn@latest add https:…  ┆ ⧉ │
                                         │ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘   │
                                         │ USAGE                                  │
                                         │ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐   │
                                         │ ┆ <LineChart data={…} series={…} />┆ ⧉ │
                                         │ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘   │
                                         │ Read the docs →                        │
                                         └───────────────────────────────────────┘
```

## `/gallery`: mobile

```
┌──────────── 390 ────────────┐
│ header                      │
│ Gallery                     │
│ Every preset, live.         │
│ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐ │ ← sticky; chips scroll horizontally,
│ ┆(All)(Line)(Area)(Bar)… →┆ │   framework + palette in a "Filters" sheet
│ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘ │
│ (◦ Filters: React · Still)  │
│ ╭─────────────────────────╮ │
│ │ LINE CHART           01 │ │
│ │ ~~~~~~~~~~~~~~~~~~      │ │ ← 220 px
│ │ Multi-series            │ │
│ │ (◦ Copy add command ⧉)  │ │
│ │ (◦ Code)                │ │ ← code sheet opens full screen
│ ╰─────────────────────────╯ │
│ ╭─────────────────────────╮ │
│ │ …                       │ │
└─────────────────────────────┘
```

---

## `/themes`: desktop

```
┌──────────────────────────────────────── 1440 ─────────────────────────────────────────────┐
│ header                                                                                     │
│  Themes                                                                                    │
│  ░░░░ ░ ░░░░░░░, ░░░░ ░░░ ░░░ ░░░░░░░░.   (Pick a palette, check it, copy the CSS.)        │
│ ┌──────────── controls 400 ────────────┐ ┌──────────────── preview ─────────────────────┐ │
│ │ PALETTE                               │ │ LIGHT                      DARK              │ │
│ │ [ Still | Ink | Tide | Custom ]       │ │ ╭────────────────────╮ ╭────────────────────╮│ │
│ │                                       │ │ │ ~~~~~ line         │ │ ~~~~~ line         ││ │
│ │ SERIES                     VS SURFACE │ │ ╰────────────────────╯ ╰────────────────────╯│ │
│ │ ■ 1 Deep Water ┌┄#21459D┄┐ 7.00 ✓     │ │ ╭─────────╮╭─────────╮ ╭─────────╮╭─────────╮│ │
│ │ ■ 2 Ember      ┌┄#C96617┄┐ 3.12 ✓     │ │ │ ▌▌ bar  ││ ◯ donut │ │ ▌▌ bar  ││ ◯ donut ││ │
│ │ ■ 3 Reed       ┌┄#1F906F┄┐ 3.19 ✓     │ │ ╰─────────╯╰─────────╯ ╰─────────╯╰─────────╯│ │
│ │ ■ 4 Garnet     ┌┄#82222E┄┐ 7.58 ✓     │ │ ╭─────────╮╭─────────╮ ╭─────────╮╭─────────╮│ │
│ │ ■ 5 …                                 │ │ │ ◎ radial││ ∴ scatter│ │ ◎ radial││ ∴ scatter│ │
│ │ ■ 8 Graphite   ┌┄#27292D┄┐ 11.67 ✓    │ │ ╰─────────╯╰─────────╯ ╰─────────╯╰─────────╯│ │
│ │                                       │ │  ╭ tooltip pinned open ╮                      │ │
│ │ SURFACE  ┌┄#EAEBED┄┐  TEXT ┌┄#0B0B0C┄┐ │ │                                              │ │
│ │ STROKE   ──●────── 1.75               │ │ SIMULATE [None|Protan|Deutan|Tritan]          │ │
│ │ BAR RADIUS ─●───── 4                  │ │ 2 colours below 3:1 on this surface. (if any) │ │
│ │ AREA OPACITY ──●── 0.22               │ └──────────────────────────────────────────────┘ │
│ │ MOTION   ────●─── 520 ms              │                                                  │
│ │ (◦ Reset)                             │                                                  │
│ └───────────────────────────────────────┘                                                  │
│ ┌┄ EXPORT ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐ │ ← sticky bottom on desktop
│ ┆ [ CSS | Tailwind v4 | Registry JSON ]                                                ⧉ ┆ │
│ ┆ :root { --chart-1: #21459d; --chart-2: #c96617; … }  .dark { … }                       ┆ │
│ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

Contrast badge: number + ✓ (Ink 3) when ≥ 3:1; number + ✕ in Garnet with the word "low" for screen readers when below. Badges recompute on input (debounced 120 ms).

## `/themes`: mobile

```
┌──────────── 390 ────────────┐
│ Themes                      │
│ [Still|Ink|Tide|Custom]     │
│ [ Light | Dark ]            │ ← preview shows one theme at a time
│ ╭─────────────────────────╮ │
│ │ preview carousel-free:  │ │
│ │ line, bar, donut stacked│ │ ← 3 charts, scroll vertically
│ ╰─────────────────────────╯ │
│ SERIES                      │
│ ■ 1 ┌┄#21459D┄┐  7.00 ✓     │
│ …                           │
│ STROKE ──●── 1.75           │
│ …                           │
│ SIMULATE [None|P|D|T]       │
│ (◦ Copy CSS ⧉)              │ ← sticky bottom bar: Copy CSS + Export sheet
└─────────────────────────────┘
```

---

## `/docs`: desktop (≥ 1280)

```
┌──────────────────────────────────────── 1440 ─────────────────────────────────────────────┐
│ header                                          ( ⌕ Search docs   ⌘K )                    │
│ ┌─ nav 248 ─────────┐ ┌──────────── content max 720 ────────────┐ ┌── on this page 208 ─┐ │
│ │ GETTING STARTED   │ │ GETTING STARTED                         │ │ ON THIS PAGE        │ │
│ │ Introduction      │ │ Installation                            │ │ Requirements        │ │ ← current in Ink,
│ │ ▍Installation     │ │ ░░░░ ░░░ ░░░ ░░ ░░░░ ░░░░ ░░ ░░░░░.     │ │ With the CLI        │ │   others Ink 3
│ │ CLI               │ │                                         │ │ With shadcn         │ │
│ │ FRAMEWORKS        │ │ [ React | Angular ]  (syncs all blocks) │ │ Styles              │ │
│ │ React             │ │ ══════════════════════════════════════  │ │                     │ │
│ │ Angular           │ │ Requirements                            │ │                     │ │
│ │ REFERENCE         │ │ Body text 16/1.6, max 72 ch …           │ │                     │ │
│ │ Core API          │ │ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐ ⧉ │ │                     │ │
│ │ Theming           │ │ ┆ $ npx @noir-ui/chart@latest init   ┆   │ │                     │ │
│ │ Accessibility     │ │ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘   │ │                     │ │
│ │                   │ │ ╭─ NOTE ──────────────────────────────╮ │ │                     │ │
│ │                   │ │ │ Tailwind v4 users add one @source…  │ │ │                     │ │
│ │                   │ │ ╰─────────────────────────────────────╯ │ │                     │ │
│ │                   │ │ ╭─ live example ── [Preview | Code] ──╮ │ │                     │ │
│ │                   │ │ │  ~~~~~~~~~~~~~~~~~~~~~~             │ │ │                     │ │
│ │                   │ │ ╰─────────────────────────────────────╯ │ │                     │ │
│ │                   │ │ ╭ ← Introduction ╮  ╭ CLI → ╮           │ │                     │ │
│ └───────────────────┘ └─────────────────────────────────────────┘ └─────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

1024–1279: "On this page" hidden; content widens to 760. Nav groups (Label style) and items as MASTER_PROMPT §5.3. The left nav scrolls independently; current item has a 2 px Ink bar (▍).

## `/docs`: mobile

```
┌──────────── 390 ────────────┐
│ ◩ noir-chart  (⌕) (☾) (☰)  │
│ ┌┄ Docs: Installation ▾ ┄┄┐ │ ← opens the nav as a sheet
│ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘ │
│ GETTING STARTED             │
│ Installation                │
│ Lede …                      │
│ [React|Angular]             │
│ On this page ▾              │ ← collapsible TOC
│ ═══════════════════════════ │
│ Requirements                │
│ Body …                      │
│ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐ │ ← code scrolls horizontally
│ ┆ $ npx @noir-ui/chart… ⧉ ┆ │
│ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘ │
│ ╭ ← Introduction        ╮   │
│ ╭ CLI →                 ╮   │
└─────────────────────────────┘
```

---

## `/changelog`: desktop

```
┌──────────────────────────────────────── 1440 ─────────────────────────────────────────────┐
│ header                                                                                     │
│ ┌─ versions 200 (sticky) ┐   ┌──────────────── content max 720 ──────────────────────┐   │
│ │ ▍0.1.0                 │   │ Changelog                                              │   │
│ │  0.0.x (pre-release)   │   │ ░░░░░ ░░░░░░ ░░ ░░░░░░░.  (Every release, newest first.)│   │
│ │                        │   │ ══════════════════════════════════════════════════════ │   │
│ │                        │   │ 0.1.0                                     2026-‹MM-DD› │   │ ← Stat style + date Label
│ │                        │   │ ADDED                                                  │   │
│ │                        │   │ • Line, area, bar, pie, radial, sparkline and scatter  │   │
│ │                        │   │   presets for React and Angular.  (react)(angular)     │   │ ← package chips (pebble)
│ │                        │   │ • CLI: init, add, diff, list.  (cli)                   │   │
│ │                        │   │ CHANGED                                                │   │
│ │                        │   │ • …                                                    │   │
│ │                        │   │ FIXED                                                  │   │
│ │                        │   │ • …                                                    │   │
│ │                        │   │ ══════════════════════════════════════════════════════ │   │
│ └────────────────────────┘   └────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

## `/changelog`: mobile

```
┌──────────── 390 ────────────┐
│ Changelog                   │
│ Every release, newest first.│
│ ┌┄ Jump to version ▾ ┄┄┄┄┄┐ │
│ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘ │
│ ═══════════════════════════ │
│ 0.1.0                       │
│ 2026-‹MM-DD›                │
│ ADDED                       │
│ • …  (react)(angular)       │
└─────────────────────────────┘
```

---

## Component states to build (checklist for C6)

- Empty gallery filter result: two-voice message "No presets match." / "Clear the filters." + secondary button "Clear filters".
- 404: Display "Off the chart." grey "This page does not exist." + primary "Back to home"; a flat dashed line (the empty-state motif) under it.
- Copy success: icon → check 1.6 s + polite live region "Copied".
- Theme toggle: three states not needed; light/dark only, initial from OS.
