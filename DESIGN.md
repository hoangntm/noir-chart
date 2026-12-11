---
name: noir-chart
description: Quiet, tactile chart components for React and Angular, and the site that shows them. Colour belongs to data; motion belongs to data.
colors:
  ground: "#E5E6E8"
  ground-sunk: "#DFE0E3"
  raised: "#EAEBED"
  pebble: "#F6F7F8"
  ink: "#0B0B0C"
  ink-2: "#4E5156"
  ink-3: "#5B5E64"
  on-ink: "#FFFFFF"
  deep-water: "#21459D"
  rule-dark: "#C0C2C4"
  rule-light: "#F7FAFC"
  control-border: "#7A7D83"
  grid-line: "#C9CCD0"
  axis-line: "#7A7D83"
  crosshair: "#6E7177"
  series-deep-water: "#21459D"
  series-ember: "#C96617"
  series-reed: "#1F906F"
  series-garnet: "#82222E"
  series-lake: "#22749E"
  series-orchid: "#A83876"
  series-moss: "#675B12"
  series-graphite: "#27292D"
  night-ground: "#0E0F11"
  night-raised: "#16171A"
  night-pebble: "#222328"
  night-ink: "#EDEEF0"
  night-ink-2: "#B4B7BD"
  night-ink-3: "#9A9DA4"
  night-accent: "#8DB0FF"
typography:
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 1.6rem + 4.8vw, 5.5rem)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 1.4rem + 2.4vw, 3rem)"
    fontWeight: 400
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  statement:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 1.1rem + 1.6vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.18
    letterSpacing: "-0.025em"
  stat:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 2rem + 2vw, 3.5rem)"
    fontWeight: 300
    lineHeight: 1
    letterSpacing: "-0.03em"
    fontFeature: "\"tnum\" 1"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "-0.012em"
  body-lg:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  small:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.09em"
  chart-tick:
    fontFamily: "inherit"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0em"
    fontFeature: "\"tnum\" 1"
  code:
    fontFamily: "Geist Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
rounded:
  xs: "6px"
  sm: "10px"
  tooltip: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  pill: "999px"
  bar: "4px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
  "9": "96px"
  "10": "128px"
  "11": "160px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.pebble}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  card:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "32px"
  chip:
    backgroundColor: "{colors.pebble}"
    textColor: "{colors.ink-2}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  code-block:
    backgroundColor: "{colors.ground-sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.code}"
    rounded: "{rounded.md}"
    padding: "20px 24px"
  chart-tooltip:
    backgroundColor: "{colors.pebble}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tooltip}"
    padding: "10px 12px"
  legend-item:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
    height: "28px"
  input:
    backgroundColor: "{colors.ground-sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
---

# Design System: noir-chart

One document for **both** the chart components (`@noir-ui/chart-*`, registry presets) and the website `chart.noir.io.vn`. Token files are normative and win over prose if they ever disagree:

| File | Holds |
|---|---|
| `docs/design/tokens.css` | Every chart token from `API.md` §5.1, light + dark. Becomes `chart-theme`. |
| `docs/design/chart-theme.tokens.json` | Same values in registry `cssVars` shape (generated: `node docs/design/tools/build-theme-json.mjs`). |
| `docs/design/palettes.json` | The three palette presets (Still, Ink, Tide). |
| `docs/design/site-tokens.css` | Website-only tokens: ground, relief, type scale, spacing, motion. |
| `docs/design/MOTION.md` | Durations, easings, choreography, reduced motion, performance budget. |
| `docs/design/WIREFRAMES.md` | Page wireframes, desktop + mobile. |
| `docs/design/VIDEO-ANALYSIS.md` | What was measured in the reference video. |
| `docs/design/CONTRAST.md` | Generated contrast + colour-vision report (`node docs/design/tools/check-contrast.mjs --check`). |

Process note: this was written in one pass (Gate C3). The impeccable interview step was replaced by the approved brief and the measured video, because a dispatched worker cannot run an interview. Every decision is made here; nothing is left as "designer's choice".

## Overview

**Creative North Star: "The Quiet Instrument"**

A matte, cool-grey surface, pressed rather than printed, like a well-made instrument panel. Type is ink. Containers are shaped by soft light from the top left, not by lines. On that still surface, **data is the only thing with colour and the only thing that moves**. A line draws itself, a value counts up, a bar grows from its baseline; the chrome around it stays put. The visitor should feel calm first and then notice the precision.

The reference video gives the material: an almost achromatic page (#E5E6E8 ground, black ink), 83–96 % of every screen left empty, engraved hairlines, pill-shaped controls, relief objects, two-tone headlines, light-weight numerals, and exactly one chromatic accent, spent on a number. We keep that material and give it a different subject: charts. We do not keep its name, copy, story or its water-ripple hero.

Rejected directions: dashboard chrome (heavy borders, card headers with icons, coloured KPI tiles); glassmorphism and blur; gradients as decoration; neon-on-black "data" clichés; violet anything; full neumorphism on data marks (relief stays on containers and controls; plot areas are flat so values read exactly).

**Key Characteristics:**
- Cool grey ground (#E5E6E8) and near-black ink (#0B0B0C); dark theme on #0E0F11.
- Colour is spent only on series, plus one accent (Deep Water #21459D) for focus and links.
- Soft top-left relief on containers and controls; flat, exact marks inside the plot.
- Engraved 1 + 1 px rules and small-caps labels frame every section.
- Neo-grotesk type (Geist), tight display tracking, light tabular numerals.
- Motion only when data appears or changes; calm, long-tail easing measured from the video.

### Principles

1. **Colour is data.** UI chrome is achromatic. A hue on screen means a series (or, once, the accent for focus/links). Never colour a card, icon or heading.
2. **Motion is data.** Things move because values arrive or change: draw, morph, count. Layout, cards and headings never animate on scroll.
3. **Light shapes containers; ink shapes data.** Relief (soft shadow + highlight) separates surfaces. Inside the plot there is no relief, no shadow, no gradient except the area fill.
4. **Quiet until asked.** Grid is faint, axis lines are off, dots appear only on the active point, the tooltip appears on intent. Detail shows up when the reader asks for it.
5. **Two voices.** A statement in ink, then a quieter clause in grey. Used in headlines, empty states and tooltips (label grey, value ink).
6. **Accessible by construction.** Contrast is measured, not eyeballed. Every colour has a non-colour partner (label, symbol, dash, order). Motion has a still equivalent.

## Colors

An achromatic, slightly blue-cool surface system with one accent, and a separate eight-hue series palette that only data may use. Measured contrast for every pair is in `docs/design/CONTRAST.md` (all pass).

### Primary
- **Deep Water** (#21459D light / #8DB0FF dark): the only non-data colour. Focus rings, links in prose, the "live" highlight in the hero, selected states in the theme builder. Also `--chart-1`, so a single-series chart and the brand agree. 7.00:1 on ground.

### Neutral
- **Ground** (#E5E6E8 / night #0E0F11): page background. Measured from the video.
- **Ground Sunk** (#DFE0E3 / #0A0B0C): inset wells (code blocks, inputs, toggle tracks, the CLI strip).
- **Raised** (#EAEBED / #16171A): cards and chart panels. Equals `--chart-surface`.
- **Pebble** (#F6F7F8 / #222328): small raised objects: tooltip, chips, secondary button.
- **Ink** (#0B0B0C / #EDEEF0): primary text, primary button fill. 15.75:1 on ground.
- **Ink 2** (#4E5156 / #B4B7BD): body copy, the grey half of headlines, legend labels. 6.38:1.
- **Ink 3** (#5B5E64 / #9A9DA4): labels, captions, tick labels. 5.21:1. The reference used #69696C here (4.38:1, fails AA); we darkened it.
- **Rule** (#C0C2C4 over #F7FAFC / #26282D over 4 % white): the engraved hairline pair.
- **Control Border** (#7A7D83 / #6C6F76): outlines of inputs and sliders, 3.30:1 (WCAG 1.4.11).
- **Grid** (#C9CCD0 / #2A2C31): chart grid. Decorative at 1.29:1 by intent; every value is also reachable as text (ticks, tooltip, table).

### Series palette "Still" (default `--chart-1..8`)

| # | Name | Light | Dark | Light vs #E5E6E8 | Dark vs #1B1C20 |
|---|---|---|---|---|---|
| 1 | Deep Water | #21459D | #6895F4 | 7.00 | 5.83 |
| 2 | Ember | #C96617 | #FDA856 | 3.12 | 8.85 |
| 3 | Reed | #1F906F | #6FD5B0 | 3.19 | 9.58 |
| 4 | Garnet | #82222E | #DC5D63 | 7.58 | 4.69 |
| 5 | Lake | #22749E | #A9E0FE | 4.14 | 11.98 |
| 6 | Orchid | #A83876 | #E97AB2 | 4.82 | 6.40 |
| 7 | Moss | #675B12 | #E9E38A | 5.46 | 12.82 |
| 8 | Graphite | #27292D | #7D8085 | 11.67 | 4.30 |

Built in OKLCH, then checked: every series ≥ 3:1 against the **worst** surface of its theme (light: the darkest light surface #E5E6E8, so white backgrounds pass with more margin; dark: the lightest dark surface #1B1C20). Colour-vision separation (OKLab ΔE×100 after full-severity simulation): series 1–4 ≥ 10 for protanopia, deuteranopia and tritanopia; all eight ≥ 5. Lightness alternates (dark, light, light, dark, mid, mid, mid, darkest) so neighbours differ in lightness, not only hue.

Order matters: series 1–4 are the most separable set. Charts with more than four series should also turn on dashes (lines) or rely on symbols (scatter) and the legend; the docs say so.

### Palette presets (`palettes.json`, offered on `/themes`)
- **Still**: default categorical palette above.
- **Ink**: eight graphite steps, every series also dashed (`--chart-N-dash` set). For editorial pages, print and one-colour brands. Identity comes from the dash, not the grey.
- **Tide**: one blue at eight depths, dark to light. Only for **ordered** categories (ranges, ranks, stacked shares).

### Named Rules
**The One Accent Rule.** Deep Water is the only hue outside the data. If a second accent seems necessary, use ink weight or the grey voice instead.
**The Worst Surface Rule.** Every colour is checked against the hardest surface it can land on, never the friendliest.
**The Partner Rule.** No colour carries meaning alone: series also have a label, a legend entry, a symbol (scatter) or a dash (Ink, or on request).

## Typography

**Sans:** Geist (OFL-1.1, `@fontsource-variable/geist`), fallback `ui-sans-serif, system-ui`. A neutral neo-grotesk closest to the reference's display face (exact face unidentifiable from video; Inter Tight is the alternative if Geist is ever rejected).
**Mono:** Geist Mono (`@fontsource-variable/geist-mono`) for code, CLI and the hex inputs.

Character: tight, quiet, engineered. Large sizes are set **regular (400), never bold**; hierarchy comes from size and the ink/grey split. Numbers are light (300) and tabular.

### Hierarchy (website)
- **Display** (400, 44→88 px, 0.98, −0.045 em): the hero headline only. Max 3 lines, max 18 ch per line.
- **Headline** (400, 32→48 px, 1.04, −0.035 em): one per section.
- **Statement** (400, 24→40 px, 1.18, −0.025 em): the scroll-reveal paragraph and big pull lines; max 30 ch.
- **Stat** (300, 40→56 px, 1, −0.03 em, tabular): numbers. Unit glyph at 0.42 em, weight 400, Ink 3, baseline aligned.
- **Title** (400, 22 px, 1.3, −0.012 em): card captions, preset names.
- **Body large** (400, 18 px, 1.55): hero lede, section intros. Measure 34–44 ch.
- **Body** (400, 16 px, 1.6): docs prose. Measure 60–72 ch.
- **Small** (400/500, 14 px, 1.5): nav (500), buttons (500), chips, captions.
- **Label** (500, 11 px, 1.2, +0.09 em, UPPERCASE): section labels, meta, axis titles, tooltip x-label. Never for sentences.
- **Code** (Geist Mono 400, 14 px, 1.6).

### Chart text (components)
- Tick and legend text: `--chart-font-size` 12 px, `--chart-font-family: inherit` (the host app's font; the site sets Geist), weight 400, `--chart-numeric: tabular-nums`.
- Tooltip: 12 px; x-label in Label style (11 px, +0.09 em, uppercase, `--chart-tooltip-muted`); values weight `--chart-font-weight-value` 500.
- Donut / radial centre label: value at 28 px (sm charts ≤ 200 px: 20 px), weight 300, tracking −0.03 em, `--chart-foreground`; caption 11 px Label style, `--chart-muted`, 4 px below.

### Named Rules
**The Grey Half Rule.** A two-tone headline is two complete thoughts: the ink sentence stands alone, the grey clause adds to it. Never split one sentence across colours mid-clause.
**The No-Bold Rule.** Nothing above 22 px is heavier than 400. Emphasis at large sizes is the ink/grey split.

## Layout

Generous and gridded. 83–96 % of each screen is bare ground in the reference; we keep at least **80 %**.

- **Container:** max 1200 px content; side padding `--page-inline: clamp(20px, 8.33vw, 120px)` (8.3 % measured).
- **Grid:** 12 columns, gutter `clamp(16px, 1.67vw, 24px)`. Hero: text spans columns 1–5, the chart spans 5–12 and may bleed to the right viewport edge.
- **Section anatomy:** engraved rule → label row (Label left, meta Label right, same baseline, 16 px under the rule) → `--section-head-gap` (40→64 px) → headline / statement → content. Sections are separated by `--section-gap` (80→128 px). One section per screen at 1440 × 900.
- **Spacing scale:** 4 px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160.
- **Cards:** padding `clamp(20px, 2.2vw, 32px)`, gap `clamp(12px, 1.67vw, 24px)`. Card label row sits at the card's top padding; caption at the bottom.
- **Breakpoints:** base 390 → `sm` 640 → `md` 768 → `lg` 1024 → `xl` 1280 → `2xl` 1440. Below 768: one column, buttons full width, the scroll story unpins (MOTION.md §5.4).
- **Docs:** 3 columns at ≥ 1280 (nav 248 px, content max 720 px, "On this page" 208 px); 2 columns 1024–1279 (TOC hidden); 1 column below, nav in a sheet.
- **Charts inside the site:** default height 300; hero 420 (desktop) / 260 (mobile); gallery cards 240; sparkline 48.

### Chart plot geometry (components)
- Plot inset: top 12 px; right 12 px (or half the last x label, whichever is larger); bottom tick text + `tickPadding` 8 px; left = widest y tick estimate + 8 px. With an axis `label`, add 20 px on that side.
- Legend: 16 px from the plot (top or bottom), `--chart-legend-gap` 20 px between items.
- Tooltip offset 12 px from the active point (API default).

## Elevation & Depth

Light comes from the **top left**, close and soft. Four levels only. Charts' plot areas are flat: depth belongs to containers and controls.

| Level | Token | Use |
|---|---|---|
| Sunk | `--relief-inset` | Code blocks, inputs, slider and toggle tracks, the CLI command strip |
| Ground | none | Page, section backgrounds, plot areas |
| Raised | `--relief-raised` (hover: `--relief-raised-hover`) | Cards, chart panels, gallery tiles, docs callouts |
| Pebble | `--relief-pebble` | Tooltip, chips, secondary button, knobs, the theme toggle thumb |

Exact shadow values are in `site-tokens.css` (and `--chart-tooltip-shadow` in `tokens.css`). Shadow colour is blue-grey (`rgb(40 48 58 / …)`), never pure black, in light mode. In dark mode, relief is a 1 px top inner highlight (5–7 % white) plus a deep black drop.

### Named Rules
**The Flat Plot Rule.** No shadow, glow, bevel or emboss on marks, axes or grid. Values must read exactly.
**The Two-Highlight Limit.** At most two relief levels touch (e.g. a pebble chip on a raised card). Never three boxes deep.

## Shapes

Soft, pill-and-squircle language from the reference.

- Radii: `xs` 6 (kbd, swatches), `sm` 10 (inputs), `tooltip` 12, `md` 16 (code blocks, small panels), `lg` 24 (cards, chart panels), `xl` 32 (closing CTA band ends), `pill` 999 (buttons, chips, legend items, toggles, the CLI strip).
- Bars: `--chart-bar-radius` 4 px on the **value end only** (top for positive, bottom for negative, outer end in horizontal). In a stack, only the outermost visible segment is rounded.
- Radial rings and progress arcs: round caps (corner radius = ring thickness ÷ 2).
- Donut slices: `cornerRadius` 0 by default; separated by a 2 px `--chart-surface` stroke instead of `padAngle`.
- Hairlines: 1 px, never thicker. Engraved pair (`--rule-dark` then `--rule-light` under it) for section rules; single `--chart-grid` line inside charts.
- Icons: 1.5 px stroke, round caps and joins (see Iconography).

## Components

### Buttons
Two only. **Primary**: ink pill, 44 px tall, 20 px padding, label Small 500 in `--on-ink`, optional trailing arrow icon 16 px; `--relief-ink`. Hover: background lightens to #26272A (dark: #FFFFFF) and the arrow moves 3 px right (transform, 140 ms `--ease-quick`). Press: `scale(0.98)` for 80 ms. **Secondary**: pebble pill, same size, ink label, `--relief-pebble`; hover → `--relief-raised-hover`; press → `--relief-inset`. Focus-visible on both: 2 px Deep Water outline, 3 px offset, pill radius. Disabled: 40 % opacity, no relief, `cursor: not-allowed`. Small variant (header): 36 px tall, 16 px padding.

### Chips & segmented controls
Pebble pills, 36 px tall (44 px hit area via padding on touch), Small 500, Ink 2. Selected: ink fill with on-ink text (same as primary button), no relief. Segmented control = a sunk pill track with a pebble thumb that slides (transform, 240 ms `--ease-quick`).

### Cards
Raised, radius 24, padding 32, no border. Top row: Label left (e.g. `LINE CHART`), index right (`01`), both Ink 3. Body: the live chart, flat. Bottom: Title caption. A linked card lifts 2 px and gains `--relief-raised-hover` on hover (240 ms).

### Code block & CLI strip
Sunk well, radius 16 (CLI strip: pill), Geist Mono 14. Syntax: keywords Ink 500, strings Deep Water, comments Ink 3, everything else Ink. Copy button: 32 px pebble icon button top-right; on copy the icon swaps to a check for 1.6 s and a polite live region says "Copied".

### Inputs (theme builder)
Sunk, radius 10, 40 px tall, 1 px `--control-border` outline. Hex inputs in Geist Mono with a 20 px swatch at the start. Focus: Deep Water 2 px outline.

### Navigation
Header 64 px, on ground, transparent until the page scrolls 8 px, then gains the engraved bottom rule (no blur, no background change). Left: logo mark + `noir-chart` wordmark (Small 500, 16 px). Centre: Docs, Gallery, Themes, Changelog (Small 500, Ink; current page Ink with a 1 px underline 6 px below). Right: GitHub icon link, theme toggle (sun/moon icon button), small primary "Get started". Mobile: logo + menu button; menu is a full-screen sheet on ground with links at Headline size.

### Chart anatomy (all presets, both frameworks)

Defaults below are visual decisions for presets; numeric API defaults not mentioned here stay as specified in `API.md`/`PRD.md`.

**Shared**
- Background: transparent by default (charts inherit the panel they sit on). `--chart-surface` is the contrast reference and the active-ring colour; presets do not paint it.
- Grid: horizontal lines at value ticks, `--chart-grid`, 1 px, solid (`--chart-grid-dash: none`), crisp-aligned. Vertical grid off except scatter.
- Axes: no domain line (`line=false`), no tick marks (`tickSize 0`), labels 12 px `--chart-muted`, tabular. Y labels right-aligned to the plot edge minus 8 px; x labels centred, first and last anchored start/end so they never clip. Axis title (`label`): Label style (11 px, uppercase, +0.09 em, `--chart-muted`), y title above the top-left tick, x title at the right end under the ticks.
- Zero line: when the value domain spans negative and positive, draw the 0 grid line in `--chart-axis` (meaningful, 3.30:1).
- Crosshair (`cursor='line'`): vertical 1 px `--chart-crosshair`, full plot height. Scatter: both axes, dashed `3 3`. Band cursor (`'band'`): `--chart-band-highlight` rectangle, full plot height, category width + 4 px each side, radius 6.
- Active point: dot `--chart-active-dot-radius` 4.5, fill series colour, 2 px stroke `--chart-active-ring`; plus a halo circle r 10, series colour at 12 % opacity, behind it.
- Emphasis: hovering/focusing a legend item sets other series to `--chart-inactive-opacity` 0.3.
- Focus ring: on the SVG, `--chart-focus-ring` 2 px, offset 3 px, `border-radius: 8px` on the SVG so the outline is rounded.

**Line** (`line-chart`): stroke `--chart-stroke-width` 1.75, `stroke-linecap: round`, `stroke-linejoin: round`, monotone by default. Dots `'active'` (only the active point). With `dots='all'`: r `--chart-dot-radius` 3, filled series colour, 1.5 px `--chart-surface` stroke. Active series (legend emphasis) → `--chart-stroke-width-active` 2.25. Gaps break the line; no bridging.

**Area** (`area-chart`): top line as Line. Fill `gradient` (default) = vertical linear gradient from series colour at `--chart-area-opacity` (0.22 light / 0.28 dark) at the top of the data extent to `--chart-area-opacity-end` 0 at the baseline. **Stacked / expand**: fill `solid` at opacity 0.28 per band (gradients make bands unreadable when stacked) with the 1.5 px top edge in the series colour and a 1 px `--chart-surface` line between bands. `fill='none'` = Line.

**Bar** (`bar-chart`): fill series colour at full opacity; radius 4 on the value end; stacked segments separated by a 1 px `--chart-surface` stroke (also a non-colour cue); grouped bars use `barGap` 0.1 (spec default); single series keeps `categoryGap` 0.2 but presets set `maxBarSize` 56 so wide charts do not grow slabs. Hover: band highlight, bars are not dimmed. Negative bars grow down from the zero line, zero line drawn per Shared.

**Pie / donut** (`pie-chart`): slices separated by 2 px `--chart-surface` stroke. Donut variant `innerRadius` 0.6 (spec). Active slice: **opacity emphasis** (others → 0.3), no outward offset (keeps the pointer target still). Centre label (donut): active slice value + name, else total + "Total". Sort `'none'`, start at 12 o'clock, clockwise.

**Radial** (`radial-chart`): track `--chart-track` (reads as a sunk groove), arcs with round caps, `ringGap` 4, start 12 o'clock, clockwise, full circle by default; the 270° variant opens at the bottom (start −135°, end 135°). Centre label as donut. Over-max values render full and get a 2 px `--chart-surface` notch at 12 o'clock so "exceeds" is visible without colour.

**Sparkline** (`sparkline`): 48 px tall, stroke 1.5 (override in preset: `style="--chart-stroke-width:1.5"`), colour `var(--chart-1)`. End dot r 2.5 filled + 1.5 px surface ring (`showEnd`). Min/max markers (`showMinMax`): max = filled dot r 2.5, min = hollow ring r 2.5 (1.5 px stroke) so they differ without colour. Area variant: gradient 0.18 → 0. Bar variant: radius 1.5, categoryGap 0.25.

**Scatter** (`scatter-chart`): symbols in series order circle, square, diamond, triangle (core), then repeat with dash-free outlines (hollow, 1.5 px stroke) for series 5–8. Fill series colour at 0.85 opacity with a 1 px `--chart-surface` stroke so overlaps separate. Grid both directions. Active symbol grows +2 px radius with the active ring.

**Tooltip** (`chart-tooltip`): pebble (`--chart-tooltip-bg`), radius 12, padding 10 × 12, `--chart-tooltip-shadow`, 1 px `--chart-tooltip-border`. Min width 160, max 280. Row 1: x label in Label style, `--chart-tooltip-muted`. Rows: indicator (dot 8 px circle; `line` 12 × 2 px; `dashed` 12 × 2 px with the series dash), series label 12 px `--chart-tooltip-muted`, value right-aligned 12 px `--chart-tooltip-fg` weight 500 tabular. Row gap 6 px; indicator→label 8 px; label→value ≥ 16 px. Total row: engraved hairline above (1 px `--chart-tooltip-border`), "Total" label, value weight 500. Pie: value + percent (`42.1 %` in muted).

**Legend** (`chart-legend`): each item a pill button 28 px tall, padding 4 × 10, gap 20; swatch then label (12 px `--chart-legend-fg`). Swatch by mark: line/area → 14 × 2 px rounded line (shows the dash when set); bar/pie/radial → 10 × 10 px radius 3 square; scatter → its symbol at 8 px. Hover: `--chart-band-highlight` background. Pressed=false (hidden): opacity `--chart-legend-hidden-opacity` 0.45 **and** label `text-decoration: line-through` (non-colour cue). Focus-visible: Deep Water ring.

**Data table** (`table='toggle'|'visible'`): Small 14 px, header row Label style, rows separated by 1 px `--chart-grid`, numeric cells right-aligned tabular. Toggle button = secondary button small (36 px).

**Empty states** (`data-status`): keep the panel height (no layout shift). Draw three faint grid lines; centre a two-voice message: ink line from `messages` (`No data` / `No values to show` / `All series hidden`) at 14 px `--chart-foreground`, plus a grey hint at 12 px `--chart-muted` (`all-hidden`: "Show a series from the legend."). For `all-hidden` the legend stays interactive. A 1.5 px dashed (`4 4`) flat line in `--chart-axis` runs across the plot's vertical middle behind the text as the only illustration. **Zero-size**: nothing visible, per API.

### Iconography
- Set: **Lucide** (ISC), via `lucide-static` SVGs inlined at build (no icon font). 16 px in controls, 20 px standalone; `stroke-width` 1.5; `currentColor`.
- Allowed set: arrow-right, arrow-up-right, arrow-up, copy, check, sun, moon, menu, x, search, terminal, external-link, chevron-down, keyboard. Brand marks (GitHub, npm, React, Angular) use their official SVGs in their own colours, monochrome only where the brand guide allows.
- No decorative icons in headings or cards. An icon always sits next to text or has an accessible name.
- **Logo mark** (ours): three points joined by a monotone line inside a 20 px rounded square (radius 6) drawn in ink, 1.75 px stroke; the last point is a 3 px Deep Water dot. Wordmark `noir-chart` in Geist 500, −0.02 em. Final logo artwork is an open question (Q3).

## Do's and Don'ts

### Do:
- **Do** keep chrome achromatic: Ground #E5E6E8, Raised #EAEBED, Pebble #F6F7F8, Ink #0B0B0C, Ink 2 #4E5156, Ink 3 #5B5E64.
- **Do** reserve colour for `--chart-1..8` and Deep Water (#21459D) focus/links.
- **Do** use the engraved rule (#C0C2C4 + #F7FAFC) + label row to open every website section.
- **Do** set large type at 400 with negative tracking; numbers at 300 with tabular figures.
- **Do** run `node docs/design/tools/check-contrast.mjs --check` in CI whenever a token changes.
- **Do** give every series a non-colour partner (legend label, symbol, dash, order).
- **Do** keep ≥ 80 % of each website screen as bare ground.

### Don't:
- **Don't** add shadows, gradients (other than the area fill), glows or bevels inside a plot.
- **Don't** fade in cards, headings or sections on scroll; only data moves.
- **Don't** use bold above 22 px, or uppercase for sentences.
- **Don't** use pure black (#000) shadows in light mode or any violet/lavender hue.
- **Don't** use blur/backdrop-filter, glass panels, or animated gradients.
- **Don't** copy the reference's name, copy, water/ripple story, wordmark or its cursor-spotlight wordmark effect.
- **Don't** invent metrics on the site; every number shown must come from the build (bundle size, counts) or the docs.

## Accessibility

Target WCAG 2.2 AA everywhere (PRD §6, A1–A13). Design-side rules:

- **Contrast (measured, `CONTRAST.md`):** text ≥ 4.5:1 and graphics ≥ 3:1 against the worst surface of each theme. Lowest text pair: light `--chart-muted` 5.21:1; lowest graphic: light `--chart-2` Ember 3.12:1, dark `--chart-8` Graphite 4.30:1.
- **Colour-blind safety:** "Still" first four series ΔE ≥ 10 under protan/deutan/tritan simulation, all eight ≥ 5; Ink relies on dashes; Tide on order. The theme builder previews all three CVD simulations.
- **Focus:** one visible ring style everywhere: 2 px Deep Water (#21459D / #8DB0FF), 3 px offset, follows the element radius. Never removed, never only a colour change.
- **Targets:** every control outside running text is ≥ 44 × 44 px (legend pills get padding to 44 px on coarse pointers via `@media (pointer: coarse)`).
- **Motion:** every animation has a reduced-motion equivalent (MOTION.md §7); nothing is hidden until an animation runs.
- **Keyboard (site):** skip link first in tab order, visible on focus at top-left as a primary button; header, menu sheet, tabs, segmented controls and the theme builder all keyboard-operable with visible focus.
- **Text:** body 16 px minimum; line length ≤ 72 ch; zoom to 200 % without loss.
- **Charts:** behaviour per `API.md` §4.3 (role img, keyboard explorer, live region, data table). The keyboard-active point looks exactly like hover.

## Website: chart.noir.io.vn

**Concept: "Data in motion".** The site is the Quiet Instrument at full size: a still grey surface where only data moves. Each page has one clear moment and otherwise stays out of the way. Mode per page: `/` Persuade, `/gallery` Experience, `/themes` Operate, `/docs` and `/changelog` Read. Theme: follows `prefers-color-scheme` by default, header toggle overrides and persists (`localStorage: noir-theme`), applied before paint by an inline script to avoid a flash.

Copy voice: plain, exact, a little dry. Short sentences. No hype words ("powerful", "seamless", "blazing"), no exclamation marks. Every number on the site is real.

### Landing `/` (sections in order; wireframe in WIREFRAMES.md)

1. **Hero.** Left (cols 1–5): Display headline in two voices, ink "Charts that move" + grey "only when the data does." Lede (Body large, Ink 2): "Free, open-source chart components for React and Angular. Copy the source into your project, theme it with CSS variables, ship it accessible." Actions: primary "Read the docs" → `/docs`; secondary CLI pebble showing `npx @noir-ui/chart@latest add line-chart` with a copy button (the pebble is the button; accessible name "Copy install command"). Under the actions, a Small Ink 3 line: "MIT · React 19 · Angular 20 · 0 runtime dependencies in core." Right (cols 5–12, bleeding right): **the hero chart**: one real line, monthly atmospheric CO₂ at Mauna Loa (NOAA GML, public domain), 1958 → latest month bundled at build, drawn in Ink at 1.75 px on the bare ground; no grid, two x labels (first and last year) and the last value as a Stat numeral with "ppm" unit. Cursor behaviour in MOTION.md §4. The end point is the only colour: a Deep Water dot with a slow 3 s pulse ring. Caption Label under the chart: "CO₂ AT MAUNA LOA, MONTHLY · NOAA GML".
2. **Scroll story "One dataset, three forms."** Pinned on ≥ 768 px. Label row `FORMS` / `LINE · AREA · BAR`. Left column: three steps (Title + one Body sentence + a 3-line code sample of the preset), the active step in Ink, others Ink 3. Right: one chart panel (raised card, 420 px) whose data (12 months of a real public series: monthly global mean temperature anomaly, NASA GISTEMP, public domain) morphs line → area → bar as the reader scrolls. Choreography MOTION.md §5.
3. **Proof row.** Label row `BUILT IN` / `MEASURED AT BUILD`. Headline "Small on the wire." (ink only). Four stat rows like the reference's list (hairline-separated): core size gzip (from the build), number of presets (10), frameworks (2), runtime dependencies in core (0). Numbers count up once when the row enters (MOTION.md §6). Each with a one-line Ink 2 description.
4. **Gallery preview.** Headline "Ten presets. Every one is yours." (ink) + grey none. Bento of 5 live preset cards (line, bar, donut, radial, sparkline KPI) using the card component; each card links to `/gallery#<item>`. "Open the gallery" text link with arrow.
5. **Theming.** Headline "One block of CSS." grey "Light, dark, or your brand." A live mini-builder: palette chips (Still / Ink / Tide), light/dark segmented control, and the CSS variables code block updating live beside a bar + line pair. Link "Build a theme" → `/themes`.
6. **Accessibility.** Statement paragraph (scroll-linked ink reveal, MOTION.md §6.2): "Every chart is one tab stop. Arrow keys walk the data, a screen reader hears each value, and a real table sits underneath for anyone who wants the numbers." Beside it, a live chart with visible key caps (← → ↑ ↓ Home End) that light when pressed, and the live announcement echoed below in Small Ink 2.
7. **Both frameworks.** Two code panels React / Angular (user-switched tabs, not timed) rendering the same chart output; caption "Same props. Same pixels."
8. **Closing band.** A sunk pill band (radius `xl` ends), headline in two voices "Start with one chart." / "Keep the source." and the primary + CLI pebble actions.
9. **Footer.** Engraved rule; columns: Product (Docs, Gallery, Themes, Changelog), Project (GitHub, npm, License MIT), Ecosystem (noir.io.vn). Bottom row Label style: "© 2026 noir-chart · MIT" left, "chart.noir.io.vn" right. A large engraved `noir-chart` wordmark (static relief text, `text-shadow` emboss, no cursor effect) sits between them, 18vw, Ground on Ground, decorative (`aria-hidden`).

### Gallery `/gallery`
Experience mode: the charts lead, chrome recedes. Header row: Headline "Gallery" + grey "Every preset, live." Sticky filter bar (sunk pill): type chips (All, Line, Area, Bar, Pie, Radial, Sparkline, Scatter, Parts), framework segmented control (React / Angular, persisted with docs), palette chips. Grid: 3 columns ≥ 1024, 2 at 768, 1 below; card per variant (≈ 24 cards: each preset's main variants). Card footer: preset name (Title), CLI pebble (`noir-chart add <item>`), "Code" button opening a right-side sheet (desktop 560 px; mobile full screen) with the source in code blocks and a shadcn command alternative. Every chart in the grid is interactive (tooltip, keyboard). Cards do not fade in; charts draw once when first visible.

### Themes `/themes`
Operate mode, two panes. Left (400 px, scrolls): preset segmented control (Still / Ink / Tide / Custom); 8 series rows (swatch, name, hex input, live contrast badge vs the current surface: "3.12 ✓" Ink 3 / "2.71 ✕" Garnet text plus icon); surface + foreground pickers; sliders for stroke width (1–3), bar radius (0–12), area opacity (0–0.5), motion duration (0–1000 ms); "Simulate" segmented control: None / Protanopia / Deuteranopia / Tritanopia (SVG `feColorMatrix` filter on the preview). Right: live preview grid (line, area, bar stacked, donut, radial, scatter, a tooltip pinned open) in light **and** dark side by side (stacked below 1280). Bottom (sticky on desktop): export tabs CSS / Tailwind v4 / registry JSON with copy button, plus "Reset". Failing pairs block nothing but show the badge and a summary line "2 colours below 3:1 on this surface."

### Docs `/docs`
Read mode. Three-column layout (see Layout). Left nav groups exactly as MASTER_PROMPT §5.3: Introduction, Installation, CLI, React, Angular, Core API, Theming, Accessibility. Page head: Label (group), Headline (page title), Body large lede. Prose Body 16/1.6, headings H2 = Title 22 px with 48 px top margin and the engraved rule, H3 = 18 px 500. Live examples in raised panels with a "Preview / Code" toggle; framework switch at top of the page syncs every code block. Callouts: pebble panel with a Label (`NOTE`, `WARNING`) and Ink 2 text; warning adds a 2 px Garnet bar at the left edge (colour plus label). Prev/next links at the bottom as two cards. Search: header button opens a command palette (sheet), keyboard `/` or `⌘K`.

### Changelog `/changelog`
Read mode, single column (max 720) with a sticky version index on the left at ≥ 1024. Each release: engraved rule, version in Stat style (300, tabular), date Label right, then grouped lists under Labels `ADDED`, `CHANGED`, `FIXED`, each item Body with package tag chips (`core`, `react`, `angular`, `cli`) in pebble style. Source: Changesets output.

### Performance targets (from MASTER_PROMPT §5.4, design consequences)
- Fonts: 2 variable woff2 files (Geist, Geist Mono), latin subset, `font-display: swap`, Geist preloaded; fallback with `size-adjust` metrics (`Geist Fallback`) so swap causes no CLS.
- No WebGL. Hero is SVG + one rAF loop that sleeps when idle. Total GSAP on `/`: core + ScrollTrigger only.
- Images: none required on `/`. Social share image: generated static PNG of the hero chart (1200 × 630).
- LCP element on `/` is the hero headline (text), never the chart.

## Implementation map (for C4a/C4b/C5/C6)

| Consumer | Takes | From |
|---|---|---|
| C5 registry `chart-theme` | `cssVars.light/dark/theme`, `css` | `docs/design/chart-theme.tokens.json` → copy to `registry/shared/chart-theme.tokens.json` |
| C4a/C4b `styles.css` | token block + reduced-motion rule + focus ring + `.noir-sr-only` | `docs/design/tokens.css` |
| C4a/C4b presets | Chart anatomy above; motion MOTION.md §2–3 | this file + MOTION.md |
| C6 `/themes` palette presets | `palettes.json` | `docs/design/palettes.json` |
| C6 site styles | `site-tokens.css` + `tokens.css` | `docs/design/` |
| CI | contrast/CVD/token-coverage gate | `node docs/design/tools/check-contrast.mjs --check` |

## Open questions (Gate C3)

- **Q1 Reference frames in a public repo.** `docs/design/frames/` holds 34 screenshots of a third-party site design. Default (can change): keep them out of the public repo (add `docs/design/frames/` to `.gitignore` at commit time, keep locally); `VIDEO-ANALYSIS.md` keeps the numbers.
- **Q2 Default theme of the site.** Default (can change): follow the OS (`prefers-color-scheme`), toggle persists. Alternative: light-first like the reference.
- **Q3 Logo.** The simple line mark described under Iconography is a placeholder of the right style. Does the owner have a noir ecosystem mark to use instead?
- **Q4 Hero and story datasets.** Default (can change): NOAA Mauna Loa CO₂ (hero) and NASA GISTEMP anomalies (scroll story), both public domain, bundled at build. Owner may prefer neutral or product-related data.
- **Q5 `--chart-surface` is not painted.** Presets leave chart backgrounds transparent and use `--chart-surface` only as the contrast reference and active-ring colour. Confirm (the alternative paints #EAEBED behind every chart, which would look wrong inside white shadcn apps).
- **Q6 shadcn `--chart-1..5` overwrite.** Installing `chart-theme` replaces a shadcn project's chart colours with "Still" (already noted in REGISTRY open questions). No new decision, flagged for visibility.
