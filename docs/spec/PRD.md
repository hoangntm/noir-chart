# noir-chart — Product Requirements (v0.1.0)

Status: Draft for owner review (C0 gate 🚦) · Date: 2026-12-11
Companion specs: [`API.md`](./API.md) (public API), [`REGISTRY.md`](./REGISTRY.md) (registry & CLI).
Source of truth for locked decisions: `MASTER_PROMPT.md` §2. Nothing in this document changes them.

Conventions used in all three spec files:

- **MUST / SHOULD / MAY**: RFC 2119 meanings.
- **Default (can change)**: an engineering default chosen by the spec author. Implementers follow it; the owner may override it at a gate without re-planning.
- **Open question**: needs an owner decision. Each file lists these at the end. Implementation follows the stated interim default until answered.

---

## 1. Product summary

noir-chart is a free, open-source (MIT) chart library for **React** and **Angular**. It is minimal, refined and easy to theme.

It follows the **shadcn/ui distribution model**:

- **Owned code.** Chart *presets* (line chart, bar chart, …) are copied as source into the user's project by a CLI (`npx @noir-ui/chart add line-chart`) or by `npx shadcn add <url>` (React only). Users edit them freely.
- **Installed engine.** The math (scales, paths, stacking, arcs, hit-testing, formatting, a11y text) lives in one framework-agnostic npm package, `@noir-ui/chart-core`. The SVG primitives live in one npm package per framework.
- **One core, two adapters, identical behaviour.** React and Angular render the same SVG from the same core model, with the same keyboard model, announcements and defaults.
- **One visual language.** The components and the website `chart.noir.io.vn` share one `DESIGN.md` (phase C3), derived from the reference video.
- **Accessibility first.** Every chart is `role="img"` with an auto-generated description. Data points can be explored by keyboard with `aria-live` announcements. A data-table alternative is always rendered (screen-reader-only by default) and can be shown visually.

## 2. Goals and non-goals for v0.1.0

### 2.1 Goals

| # | Goal | Measured by |
|---|---|---|
| G1 | Ship 4 npm packages under `@noir-ui` (§4) | Installable with npm, pnpm, yarn and bun |
| G2 | Ship 10 registry items for React **and** Angular (§5) | `/r/react/*.json` and `/r/angular/*.json` served; CLI `add` works on a fresh Next.js app and a fresh Angular app |
| G3 | shadcn compatibility for React | `npx shadcn@latest add https://chart.noir.io.vn/r/react/line-chart.json` works in a shadcn React project |
| G4 | React/Angular parity | The same Playwright visual and a11y suites pass against both example apps with the same screenshots (pixel threshold defined in C4) |
| G5 | Accessibility | WCAG 2.2 AA; axe reports 0 serious/critical violations on every preset; full keyboard model (§6) |
| G6 | Small and dependency-free core | `@noir-ui/chart-core` < 10 kB min+gzip with 0 runtime dependencies (§7) |
| G7 | SSR-safe | No hydration warnings in Next.js (App Router) or Angular SSR; output identical on server and client for the same input |
| G8 | Themeable | All visual values come from CSS custom properties (`API.md` §5); a palette can be swapped without touching component code |
| G9 | Award-grade website | `chart.noir.io.vn` meets §5.4 of MASTER_PROMPT (Lighthouse ≥ 95 ×4, LCP < 2.0 s, CLS < 0.05, INP < 200 ms mobile) |

### 2.2 Non-goals for v0.1.0

These are deliberately out of scope. They MAY come later and MUST NOT be half-built now.

- Vue, Svelte, Solid or Web Component adapters (Vue/Svelte planned for v2 per §2).
- Canvas or WebGL rendering. v0.1.0 is SVG only.
- Real-time streaming APIs, zoom/pan, brushing, crosshair sync across charts.
- Dual value axes, combo charts with two y-scales, reference lines/bands, annotations.
- Maps, heatmaps, treemaps, sankey, candlestick, box plot, histograms with binning.
- Export to PNG/SVG/CSV.
- Generic string-path morphing (morph between arbitrary SVG `d` strings). Morphing works on point arrays only (`API.md` §2.8).
- Server-side text measurement. Layout never measures text; it estimates (`API.md` §2.10).
- Translating built-in strings into other languages. All built-in strings are English, but every string can be overridden through a `messages` option (`API.md` §2.9).
- Tailwind CSS v3 support. Tailwind v3 projects are treated as "no Tailwind" and use the prebuilt `styles.css`.

## 3. Target users

| Persona | Needs | How noir-chart serves them |
|---|---|---|
| **P1 Product engineer (React/Next.js)** already on shadcn/ui | Good-looking charts that match their design system, code they can edit | `npx shadcn add <url>` or `noir-chart add`; tokens reuse `--chart-1..n` naming |
| **P2 Angular engineer** (Angular 20+, standalone, Signals) | A modern chart library that is Signals-native, zoneless and SSR-safe, which is rare in the Angular ecosystem | `@noir-ui/chart-angular` + `noir-chart add` for Angular |
| **P3 Design-minded indie dev / agency** | Polished defaults, easy theming, small bundle | Themes page, CSS variables, prebuilt `styles.css` |
| **P4 Accessibility-conscious teams** (public sector, enterprise) | WCAG 2.2 AA charts without extra work | Auto description, keyboard nav, data-table alternative, reduced motion |
| **P5 Library/tool authors** | Pure math to build their own renderer | `@noir-ui/chart-core`, tree-shakable, DOM-free |

## 4. Packages

| Package | Responsibility | Runtime deps | Peer deps | Format |
|---|---|---|---|---|
| `@noir-ui/chart-core` | Pure TypeScript engine: scales, domains, ticks, path & geometry generators, stacking, pie/radial arcs, hit-testing, keyboard-navigation reducer, tick/value formatting, easing & interpolation, a11y text generation (description, announcements, table model), chart layout model. No DOM, no timers, no globals other than `Intl`. | **none** | none | ESM + `.d.ts`, `sideEffects: false` |
| `@noir-ui/chart-react` | SVG primitives (`Chart`, `Line`, `Area`, `Bar`, `Scatter`, `Pie`, `RadialBar`, `Axis`, `Grid`, `Tooltip`, `Legend`) and hooks (`useChart`, …). Owns rendering, events, ResizeObserver, animation frames, `aria-live` region, data table. Ships `styles.css`. | `@noir-ui/chart-core` | `react@>=19`, `react-dom@>=19` | ESM + `.d.ts`, `'use client'` preserved |
| `@noir-ui/chart-angular` | Same primitives as standalone Angular components/directives using `input()`, `output()`, `model()`, `computed()`, OnPush, zoneless-compatible, SSR-safe. Ships `styles.css`. | `@noir-ui/chart-core`, `tslib` (APF requirement) | `@angular/core@>=20`, `@angular/common@>=20` | Angular Package Format via `ng-packagr` |
| `@noir-ui/chart` | CLI, bin `noir-chart`: `init`, `add`, `diff`, `list`. Fetches registry JSON, resolves dependencies, writes files, installs npm deps. | ≤ 2 small deps (`REGISTRY.md` §6.11) | none | ESM, Node ≥ 20 |

Rules:

- `chart-react` and `chart-angular` MUST NOT duplicate logic that belongs in core. Any computation whose result is visible to the user (positions, ticks, labels, descriptions, keyboard moves, announcements) MUST come from core so the two adapters cannot diverge.
- Registry presets depend on the framework package (and on core when they import core helpers directly). They never depend on shadcn/ui items, so they work in projects without shadcn.
- Package versions move together (fixed Changesets group) during 0.x. Default (can change).

## 5. Registry presets (v1)

All ten items exist for **both** frameworks with the same name, the same props/inputs and the same behaviour. "Preset" = a source file the user owns, composed from primitives. Each chart preset includes, by default: responsive width, theme tokens, tooltip, legend (multi-series only), keyboard navigation, `aria-live` announcements, sr-only data table, reduced-motion handling.

Shared preset props (all chart presets unless noted): `data`, `series` (config), `x`/`nameKey`, `height` (default 300 px; `sparkline` 48 px), `title` (feeds the accessible name), `description` (overrides the auto description), `locale`, `timeZone`, `valueFormat`, `table` (`'sr-only' | 'toggle' | 'visible' | 'none'`), `animate`, `className`/`class`, plus `activeChange`/`onActiveChange` and `pointClick`/`onPointClick` events. Exact signatures: `API.md` §3–4.

### 5.1 `line-chart`

- **Variants:** single series; multi-series; curve `linear` | `monotone` (default `monotone`) | `step`; with or without dots (`dots: 'none' | 'active' | 'all'`, default `'active'`).
- **Props:** shared + `curve`, `dots`, `connectNulls` (default `false`: gaps at missing values), `xScale` (`'point' | 'time' | 'linear'`, default `'point'` for string x, `'time'` for `Date` x), `yScale` (`'linear' | 'log'`), `grid` (`'horizontal' | 'both' | 'none'`, default `'horizontal'`), `legend` (default `true` if > 1 series).
- **Interactions:** pointer/touch crosshair with shared tooltip (all series at the hovered x); keyboard Left/Right along x, Up/Down between series; legend toggles series; enter animation (draw-in), morph on data change.

### 5.2 `area-chart`

- **Variants:** single; multi-series overlapping; stacked; stacked 100% (`expand`); fill `gradient` (default) | `solid` | `none`; curve as line-chart.
- **Props:** line-chart props + `stack` (`'none' | 'stacked' | 'expand'`, default `'none'`), `fill`, `baseline` (number, default 0).
- **Interactions:** as line-chart. With stacking, the tooltip lists series in stack order and shows a total row.

### 5.3 `bar-chart`

- **Variants:** vertical (default) | horizontal; single | grouped (multi-series) | stacked | stacked 100%; negative values (bars grow from the 0 baseline in both directions); rounded value-end corners.
- **Props:** shared + `layout` (`'vertical' | 'horizontal'`), `stack`, `radius` (px, default from `--chart-bar-radius`), `barGap` (fraction, default 0.1), `categoryGap` (fraction, default 0.2), `maxBarSize` (px, default none).
- **Interactions:** hover highlights the category band and shows a tooltip with all series in it. Keyboard moves along categories (Left/Right in vertical layout, Up/Down in horizontal) and across series with the other arrow pair. Legend toggles series. Bars grow from the baseline on enter and morph on change.

### 5.4 `pie-chart`

- **Variants:** pie; donut (`innerRadius` > 0); donut with center label (total or active slice); padded slices (`padAngle`); rounded slices (`cornerRadius`).
- **Props:** `data`, `dataKey` (value), `nameKey` (category), `innerRadius` (ratio 0–0.95, default 0 for pie, 0.6 for donut variant), `padAngle` (degrees, default 0), `cornerRadius` (px, default 0), `startAngle`/`endAngle` (degrees, default 0/360), `sort` (`'none' | 'asc' | 'desc'`, default `'none'`), `centerLabel` (donut only, render prop / template), `legend` (default `true`).
- **Interactions:** hover/focus raises the active slice (offset outward or opacity emphasis per DESIGN.md) and shows tooltip with value and percent. Keyboard Left/Right (and Up/Down) cycle slices in order. Legend toggles slices.

### 5.5 `radial-chart`

- **Variants:** single progress ring (`value`/`max`); multi-ring radial bar (one ring per datum); full circle or arc (e.g. 270°); with or without track.
- **Props:** `data`, `dataKey`, `nameKey`, `max` (default: 100 for single-value progress usage; max of values otherwise; see `API.md` §2.6.7), `innerRadius` (ratio, default 0.6), `ringGap` (px, default 4), `startAngle`/`endAngle` (degrees, default 0/360), `cornerRadius`, `track` (default `true`), `centerLabel`.
- **Interactions:** hover/focus per ring with tooltip; keyboard Left/Right between rings; values over `max` render full and are flagged in the announcement ("exceeds maximum").

### 5.6 `sparkline`

- **Variants:** line (default) | area | bar; with optional end dot and min/max markers.
- **Props:** `data` (`number[]` or rows with `dataKey`), `variant`, `height` (default 48), `width` (default responsive), `color` (default `var(--chart-1)`), `showEnd` (default `true`), `showMinMax` (default `false`), `interactive` (default `false`), `title`.
- **Behaviour:** no axes, no grid, no legend, zero margin (stroke-safe inset only). When `interactive` is `false` it is not focusable: `role="img"` with a summary label ("Trend from 1,200 to 3,400, up 183%"). It still renders the sr-only table unless `table="none"`. When `interactive` is `true` it gets the standard keyboard model and tooltip.

### 5.7 `scatter-chart`

- **Variants:** single; multi-series with distinct symbols per series (circle, square, diamond, triangle, so series never depend on colour alone); optional size by value (bubble) via `sizeKey`.
- **Props:** shared + `xScale` (`'linear' | 'log' | 'time'`, default `'linear'`), `yScale`, `symbolSize` (px radius, default 4), `sizeKey`, `sizeRange` (px radii, default `[3, 16]`), `grid` (default `'both'`).
- **Interactions:** hover finds the nearest point in 2-D within 24 px (quadtree). Keyboard Left/Right walks points of a series in ascending x; Up/Down switches series. The tooltip shows x and y.

### 5.8 `chart-tooltip`

- The owned, styled tooltip used by all presets. It wraps the `Tooltip` primitive with the video-derived look: surface, typography, series indicator.
- **Props:** `indicator` (`'dot' | 'line' | 'dashed'`, default `'dot'`), `hideLabel`, `hideIndicator`, `labelFormat`, `valueFormat`, `showTotal` (default `true` when stacked), `cursor` (`'line' | 'band' | 'none'`; preset default depends on chart type).
- **Behaviour:** follows the active point, flips to stay inside the chart, moves with `transform` only, `aria-hidden` (the live region speaks instead).

### 5.9 `chart-legend`

- The owned, styled legend. It wraps the `Legend` primitive.
- **Props:** `position` (`'top' | 'bottom'`, default `'bottom'`), `align` (`'start' | 'center' | 'end'`, default `'start'`), `interactive` (default `true`), `item` render prop / template.
- **Behaviour:** each item is a `<button aria-pressed>` that toggles the series. A hidden series is dimmed and marked as hidden. Two-way bound `hiddenSeries`. Hiding every series shows the chart's empty state.

### 5.10 `chart-theme`

- CSS custom properties for light and dark modes. It provides the full token set from `API.md` §5. Values come from DESIGN.md (C3).
- For Tailwind v4 projects it also emits an `@theme inline` mapping so `text-chart-1`, `bg-chart-1`, `stroke-chart-1`, … utilities work.
- Ships palette presets (named palettes selectable on the `/themes` page). The number and names of palettes are decided in C3.

## 6. Accessibility requirements

Target: **WCAG 2.2 AA** for every preset and the website. Normative details: `API.md` §4.3.

| # | Requirement |
|---|---|
| A1 | Every chart's SVG has `role="img"` and an accessible name built from `title` + an auto-generated description (chart type, series, axis ranges, min/max, trend). `description` overrides the auto text. |
| A2 | The chart is one Tab stop (the SVG, `tabindex="0"`), unless `interactive={false}`. |
| A3 | Keyboard: Left/Right move between data points, Home/End jump to first/last, Up/Down switch series (multi-series), PageUp/PageDown jump by ~10%, Enter/Space activate (fires `pointClick`), Escape clears the active point. In horizontal bar layout the arrow pairs swap (Up/Down move along categories). |
| A4 | Every change of active point **caused by the keyboard** is announced through a polite `aria-live` region: "{series}, {x}: {value}. {n} of {total}." Pointer hover does not announce. |
| A5 | A `<table>` alternative with `<caption>`, `<th scope>` headers and formatted values is rendered for every chart. Mode `sr-only` (default) / `toggle` (visible button "Show data table" that expands it) / `visible` / `none`. |
| A6 | Colour is never the only carrier of meaning. Series also differ by legend label and, in scatter, by symbol. Tooltip rows show labels. Line dash patterns are available through `--chart-N-dash` (optional). |
| A7 | Contrast: text ≥ 4.5:1 and meaningful graphics (lines, bars, focus ring) ≥ 3:1 against `--chart-surface` in both light and dark themes. C3 MUST verify the token values. |
| A8 | Visible focus: `:focus-visible` ring on the chart (`--chart-focus-ring`) plus a visible active-point marker. The focus ring is never removed. |
| A9 | `prefers-reduced-motion: reduce` disables enter/draw/morph animations and crosshair/tooltip transitions. State changes become instant. Nothing essential is conveyed by motion. |
| A10 | Touch: pointer events with `touch-action: pan-y` on the plot, so vertical page scroll keeps working while a horizontal drag scrubs the tooltip. Legend buttons have a target size of at least 24×24 CSS px (WCAG 2.5.8). |
| A11 | Interactive legend items are native `<button>` elements with `aria-pressed`. No custom roles where native ones exist. |
| A12 | Empty, all-hidden and zero-size states still expose a correct accessible name ("Line chart, no data."). They never throw. |
| A13 | Website: fully keyboard operable, skip link, reduced-motion alternative for every GSAP sequence, WCAG 2.2 AA. |

## 7. Performance budgets

| Item | Budget | How measured |
|---|---|---|
| `@noir-ui/chart-core` | **< 10 kB min+gzip** for the tree-shaken core math imports and **< 18 kB min+gzip** for the whole entry. **0 runtime dependencies.** The whole-entry limit is provisional pending owner confirmation. | `size-limit` checks both budgets in CI, using esbuild minify + gzip level 9 and the import list in `packages/core/package.json`. |
| `@noir-ui/chart-react` | < 12 kB min+gzip excluding core and React. Default (can change) | same |
| `@noir-ui/chart-angular` | < 16 kB min+gzip excluding core and Angular (FESM). Default (can change) | same |
| `styles.css` (each adapter) | < 6 kB gzip. Default (can change) | same |
| Core compute, 10 000 points (Node 20, M1-class CPU) | `linePath` < 8 ms; `createHitIndex` < 10 ms; `find` < 0.05 ms; `createChartModel` (1 series) < 20 ms | Vitest bench, informational in CI (not gating) |
| Interaction | Pointer move → tooltip update within one frame (≤ 16 ms) at 10 000 points; animations only touch `transform`/`opacity` for crosshair & tooltip; path morph limited to `d` updates on one element per series | Playwright trace on example apps |
| Large data | Line/area with more points than `2 × plot width px` are downsampled (LTTB) for drawing only. Hit-testing, keyboard and table still use the full data. Scatter is supported up to 5 000 points per chart with acceptable interaction. Above that is out of scope for v0.1.0. | — |
| Website (MASTER_PROMPT §5.4) | Lighthouse ≥ 95 in Performance, Accessibility, Best Practices, SEO; mobile LCP < 2.0 s, CLS < 0.05, INP < 200 ms | Lighthouse CI on production build |

## 8. Platform support

| Area | Support |
|---|---|
| React | 19.0+ (incl. React Server Components: chart components are client components; they can be rendered from Server Components with serializable props, see `API.md` §4.1.2). Next.js 15+ (App Router & Pages Router), Vite 6+. |
| Angular | 20.0+. Standalone components only (no NgModules shipped), Signals (`input()`, `output()`, `model()`, `computed()`), `ChangeDetectionStrategy.OnPush`, works with `provideZonelessChangeDetection()` and with Zone.js, `@angular/ssr` with hydration. |
| SSR | Server render produces the full SVG at a fallback size (`initialWidth`, default 640 px), with no hydration mismatch. ResizeObserver attaches only in the browser. |
| Browsers | Last 2 versions of Chrome, Edge, Firefox, Safari; iOS Safari ≥ 16.4; Chrome Android latest. Required platform features: ResizeObserver, Pointer Events, `Intl.NumberFormat`/`DateTimeFormat`, CSS custom properties, `color-mix()` (fallback tokens only). Default (can change). |
| Node (CLI, SSR, core) | ≥ 20 |
| TypeScript | ≥ 5.6 for consumers, `strict`. No `any` in public types. |
| Styling | Tailwind CSS v4 (utilities via `@source`) or no Tailwind (prebuilt `styles.css`). |

## 9. Definition of done (v0.1.0, from MASTER_PROMPT §10 plus spec-derived checks)

- [ ] The 4 packages are on npm with provenance and install with npm, pnpm, yarn and bun.
- [ ] `npx @noir-ui/chart init && npx @noir-ui/chart add line-chart` works on a freshly created Next.js app and a freshly created Angular app.
- [ ] `npx shadcn add https://chart.noir.io.vn/r/react/line-chart.json` works in a shadcn React project.
- [ ] Website live at `chart.noir.io.vn` and `chart.hoangntm.cv`, meeting MASTER_PROMPT §5.4.
- [ ] README, docs (Introduction, Installation, CLI, React, Angular, Core API, Theming, Accessibility) and changelog are complete; CI is green.
- [ ] Spec-derived: all ten presets exist for both frameworks; parity suite green; core budget and 0-dependency check green; core coverage ≥ 90%; every edge case in `API.md` §2.12 has a unit test; axe 0 serious/critical; no hydration warnings in both example apps.

## 10. Open questions (owner decision needed)

1. **Palette size.** The spec reserves `--chart-1` … `--chart-8` and series colours cycle modulo 8. Is 8 right, or should it match shadcn's 5? Interim: 8.
2. **Default time zone for time scales and date labels.** `'UTC'` keeps server and client output identical (no hydration mismatch) but shows UTC to end users unless the developer passes `timeZone`. The alternative `'local'` matches user expectation but can mismatch between server and client. Interim: `'UTC'`.
3. **Adapter bundle budgets.** React < 12 kB and Angular < 16 kB (excluding core) are author estimates. Confirm, or set different limits.
4. **Browser support floor.** "Last 2 versions + iOS Safari 16.4" is proposed. Confirm.
5. **Built-in string language.** v0.1.0 ships English built-in strings (descriptions, announcements, "Show data table"), all overridable. Should Vietnamese (`vi`) messages ship too? Interim: English only.
6. **Hiding all series via legend.** Allowed (the chart shows an empty state). The alternative is to prevent hiding the last visible series. Interim: allowed.
