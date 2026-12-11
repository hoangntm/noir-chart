# Motion spec: noir-chart

Normative for chart components (C4a/C4b) and the website (C6). Principle from `DESIGN.md`: **only data moves.** Values arrive, change or are pointed at; chrome stays still. Measured sources: `VIDEO-ANALYSIS.md` §7.

Lenses used (design-motion-principles): components follow Emil Kowalski's restraint (frequent, task-bound interactions: fast or instant; keyboard never animates). The website follows Jakub Krehel's production polish with one expressive moment per page.

## 1. Vocabulary

### 1.1 Easings

| Name | CSS | Core (`@noir-ui/chart-core`) | GSAP | Source | Use |
|---|---|---|---|---|---|
| **settle** | `cubic-bezier(0.25, 0.9, 0.55, 1)` | `cubicBezier(0.25, 0.9, 0.55, 1)` | `CustomEase.create("settle", "0.25,0.9,0.55,1")` | Measured: number count-up (max error 0.006) | Data arriving: draw, grow, morph, count. `--chart-motion-easing`. |
| **glide** | `cubic-bezier(0.4, 0, 0.6, 1)` | `cubicBezier(0.4, 0, 0.6, 1)` | `"sine.inOut"` (≈ 0.37, 0, 0.63, 1) | Measured: page scroll (max error 0.003–0.005) | Scroll-story snaps, programmatic in-page scrolls, symmetric there-and-back moves. |
| **quick** | `cubic-bezier(0.2, 0.8, 0.2, 1)` | `cubicBezier(0.2, 0.8, 0.2, 1)` | `"power3.out"` | Chosen | UI feedback: hover, press, toggles, tooltip and crosshair follow. |
| linear | `linear` | `easeLinear` | `"none"` | | Scrubbed timelines (the scroll position is the easing), ambient pulse phase. |

No springs or overshoot anywhere: overshoot would misstate a value for a moment.

### 1.2 Durations

| Token | Value | Use |
|---|---|---|
| `--dur-instant` | 80 ms | Button press scale |
| `--chart-motion-duration-fast` / `--dur-fast` | 140 ms | Tooltip and active-dot show/hide, emphasis opacity, icon swaps |
| `--dur-base` | 240 ms | Card lift, segmented thumb, hover-follow number tween |
| `--chart-motion-duration` / `--dur-chart` | **520 ms** | Data morph, bar/arc update, series hide/show |
| `--dur-draw` | **1040 ms** (= 2 × 520) | First draw of line/area/pie/radial (≈ the reference's 1.07 s scroll beat) |
| `--dur-glide` | 1070 ms | Programmatic in-page scroll per screen (measured) |
| `--dur-count` | **1600 ms** | Number count-up (measured) |
| `--ripple-period` | 3000 ms | One pulse of the hero's live point (measured ambient period) |

### 1.3 Staggers

| Token | Value | Use |
|---|---|---|
| `--stagger-series` | 80 ms per series, total cap 400 ms | Multi-series draw, radial rings |
| per-category (bars) | 24 ms per category, total cap 240 ms | Bar grow |
| `--stagger-row` | 150 ms per row (measured) | Stat count-ups |

## 2. Chart components: first draw ("enter")

Adapters own timing (one rAF loop per chart, API §4.5); core gives `progress`, `cubicBezier`, `interpolate*`. GSAP is **not** a dependency of any package.

### 2.1 When enter plays (no-flash rule)

1. Only when `animate` is true, motion is allowed, and status is `ok`.
2. The server renders the final state. On mount, **if the chart already intersects the viewport, skip the enter animation entirely** (no flash of final → empty → drawn). If it does not intersect yet, set the hidden start state immediately (it is off-screen, so nobody sees the swap), then play when IntersectionObserver reports ≥ 0.2 visible. Once per chart instance.
3. Resize, theme change and hydration never animate.
4. Axes, grid, legend, tick labels and the table are never animated. Only marks.

### 2.2 Per mark

| Mark | Start state | Animation | Duration / easing | Stagger |
|---|---|---|---|---|
| Line | Plot clip rect width 0 | Clip rect grows left → right (attribute `width`, one rect) | 1040 ms settle | series 80 ms |
| Line "pen" (single-series line and area only) | hidden | A dot (r 3, series colour) rides the wipe edge at the line's y (core: binary search on drawn points); opacity 1 during draw, fades out 140 ms at the end | with the wipe | — |
| Area | as Line | Same clip wipe; the fill and the line wipe together | 1040 ms settle | series 80 ms |
| Bar | each bar length 0 at the baseline | Length 0 → value (core interpolation; for stacked, the whole stack grows as one per category) | 520 ms settle | 24 ms per category (cap 240) |
| Pie / donut | total sweep 0 at 12 o'clock | Every arc's angles scale with one global sweep 0 → 360° | 1040 ms settle | none |
| Radial | each ring span 0 at its start angle | Span 0 → value | 1040 ms settle | rings 80 ms, outer → inner |
| Scatter | each symbol `scale(0)` | `transform: scale(0 → 1)` on the symbol's `<g>` (origin at its centre); order by x | 240 ms settle each | spread over 400 ms total by x rank |
| Sparkline | clip width 0 | Clip wipe; end dot appears (opacity 140 ms) after | 780 ms settle | — |

Rationale: the wipe reveals values in reading/time order, which is what a count-up does for a single number in the reference.

## 3. Chart components: interaction and data change

### 3.1 Data morph (API §2.8, adapters)

- Duration `--chart-motion-duration` 520 ms, easing `--chart-motion-easing` (settle).
- Line/area: point-array interpolation (`interpolatePoints`), exact path on the final frame. Bars: `matchByKey`, enter from baseline, exit to baseline. Arcs: angle interpolation.
- **Ticks and grid update instantly** at the start of a morph (no tick tweening); marks glide into the new scale. Honest and cheap.
- Interrupts start from the current interpolated state (API rule 7).

### 3.2 Legend toggle

- Hidden series exits to the baseline (or collapses its arc) in 520 ms settle while the remaining series morph to the new domain in the same 520 ms. Shown series enters from the baseline.
- Legend hover/focus emphasis: other series `opacity → --chart-inactive-opacity` with `transition: opacity 140ms quick`. Legend item hidden state: opacity 140 ms.

### 3.3 Tooltip, crosshair, active dot, band highlight

| Element | Show | Hide | Move (pointer/touch) | Move (keyboard) |
|---|---|---|---|---|
| Tooltip (`div`) | `opacity 0 → 1`, 140 ms quick | 140 ms quick, **80 ms delay** (avoids flicker across gaps) | `transform: translate3d()` with `transition: transform 120ms quick` | **instant** (no transition) |
| Crosshair line | opacity 140 ms | opacity 140 ms | `transform: translateX()` 90 ms quick | instant |
| Band highlight | opacity 140 ms | opacity 140 ms | `translateX` 90 ms quick | instant |
| Active dot + halo | `opacity` + `scale(0.6 → 1)`, 140 ms quick | opacity 140 ms | `transform: translate()` 90 ms quick | instant |
| Pie/radial active emphasis | others' opacity → 0.3, 140 ms | 140 ms | — | instant |

- Implementation: the adapter sets `data-input="pointer|keyboard"` on the chart root; CSS removes transitions for `[data-input="keyboard"]`.
- Tooltip content changes swap text instantly; its size change is not animated.
- `will-change: transform` on tooltip, crosshair and active dot only while the pointer is inside the plot.

## 4. Website hero: cursor response

The hero chart is a real `line-chart` preset (focusable, keyboard explorer, sr-only table) with a site-only overlay layer. Data: monthly CO₂ (≈ 800 points), LTTB-downsampled to 2 × plot width.

### 4.1 On load (the hero entrance, once)

| t (ms) | What |
|---|---|
| 0 | Headline, lede and actions are already painted (they are the LCP; never animated). |
| 120 → 1160 | Line wipes in left → right, 1040 ms settle. A pen dot rides the edge. |
| 120 → 1160 | The Stat numeral beside the chart shows **the value under the pen**, so it counts from the first month's value to the latest one in step with the line. |
| 1160 | Pen fades (140 ms). The end point appears as the Deep Water dot and plays **one** pulse: a ring `scale(1 → 2.6)`, `opacity 0.35 → 0`, 3000 ms settle. Then everything rests. |

Pre-paint state: an inline `<head>` script adds `html.js-motion` only when JS runs **and** `prefers-reduced-motion: no-preference`. CSS hides the hero line (`clip` width 0) only under `.js-motion`. No JS or reduced motion → the final chart is painted directly.

### 4.2 Pointer inside the hero chart

- **Spotlight.** The pointer's x is smoothed: `sx += (x − sx) × (1 − e^(−dt/τ))`, τ = 90 ms (GSAP: `gsap.quickTo(state, "sx", { duration: 0.25, ease: "power3.out" })`). On pointer enter the base line crossfades from Ink to Ink 3 (240 ms); an overlay copy of the line at 2.25 px Ink is shown through a mask: a 200 px-wide horizontal gradient (transparent → black 35 % → black 65 % → transparent) centred on `sx`. Under the same mask, an area fill in Deep Water at 12 % → 0 % rises to the line. The mask moves with `transform: translateX(sx)` only.
- **Readout.** The vertical crosshair (1 px `--chart-crosshair`) and the pebble tooltip (month + value) follow per §3.3. The large Stat numeral tweens to the hovered value (240 ms quick, retargeted on every move with `quickTo`), unit stays.
- **Leave.** Spotlight and overlay fade out (400 ms settle), base line returns to Ink, the Stat tweens back to the latest value (520 ms settle) and the end dot plays one pulse.
- **Touch.** Press-and-drag = pointer. Releasing keeps the readout 1.5 s, then behaves like leave.
- **Keyboard.** The chart's own keyboard explorer drives the same spotlight with **no smoothing and no tweens** (instant).
- **Idle.** Nothing loops. (WCAG 2.2.2: no motion longer than 5 s without a pause control.)

### 4.3 Budget

One `d` attribute is never rewritten during hover: the line paths are static; only the mask's transform, two opacities and a text node change per frame. The rAF loop stops when `|x − sx| < 0.5 px` and no tween is active, and when the hero leaves the viewport.

## 5. Website scroll story: line → area → bar (GSAP ScrollTrigger)

### 5.1 Structure

```html
<section class="story" aria-labelledby="story-h">  <!-- label row + headline above -->
  <div class="story-pin">                           <!-- pinned -->
    <ol class="story-steps"> <li data-step="line">… <li data-step="area">… <li data-step="bar">… </ol>
    <div class="story-chart">  <!-- raised card, 420 px; real chart + sr-only table --> </div>
  </div>
</section>
```

```js
gsap.registerPlugin(ScrollTrigger, CustomEase);
const mm = gsap.matchMedia();
mm.add({ desktop: "(min-width: 768px)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
  const { desktop, reduce } = ctx.conditions;
  if (!desktop || reduce) return;                 // §5.4 fallback handles these
  const tl = gsap.timeline({
    defaults: { ease: "none" },                   // scrub: scroll position is the easing
    scrollTrigger: {
      trigger: ".story-pin", start: "top top", end: "+=220%",
      pin: true, pinSpacing: true, scrub: 0.6,    // 0.6 s catch-up smoothing
      snap: { snapTo: "labels", duration: { min: 0.3, max: 0.8 }, delay: 0.1, ease: "sine.inOut" }, // glide
      onUpdate: (self) => setActiveStep(self.progress),   // 0–⅓ line, ⅓–⅔ area, ⅔–1 bar
    },
  });
  // labels "line" 0, "area" 0.45, "bar" 1 (timeline seconds = progress units)
  return () => tl.scrollTrigger?.kill();
});
```

### 5.2 Timeline (progress 0 → 1)

| Progress | Change | Technique |
|---|---|---|
| 0.00–0.10 | Hold: line (`--chart-1`, 1.75 px). Label `line` at 0 | — |
| 0.10–0.35 | **Line → area.** Area fill (gradient 0.22 → 0) rises from the baseline | `transform: scaleY(0 → 1)` on the fill path, origin at the baseline; line untouched |
| 0.35–0.45 | Hold: area. Label `area` at 0.45 | — |
| 0.45–0.70 | **Area → steps.** Curve morphs monotone → step | Point-array interpolation: both curves sampled once to the same N = 240 points (core `resamplePoints`), interpolated per frame, written to 2 `d` attributes (line + fill). Precomputed on resize, not per frame. |
| 0.70–0.72 | Invisible swap: the step area is replaced by 12 full-width rects with identical geometry | `opacity` swap in one frame |
| 0.72–0.95 | **Steps → bars.** Rects narrow to the bar width; corners round; fill goes solid; the step line fades | `transform: scaleX(1 → 0.8)` per rect around its band centre (categoryGap 0.2), `rx 0 → 4`, fill-opacity 0.22 → 1, line opacity 1 → 0 |
| 0.95–1.00 | Hold: bar. Label `bar` at 1 | — |

- Step list: the active step's text is Ink, others Ink 3 (`color` transition 240 ms quick; paint on small text is acceptable). A 2 px Deep Water marker beside the list moves with `transform: translateY()`. The code sample under each step is in the DOM for all steps; inactive ones are `hidden` (no animation).
- The chart's accessible name changes with the step ("Line chart…", "Area chart…", "Bar chart…") via the adapter's `description`; the sr-only table does not change.
- Scrolling backwards reverses everything (scrub).

### 5.3 Snapping and feel

Snap uses the measured glide curve (sine.inOut ≈ 0.4, 0, 0.6, 1), 0.3–0.8 s depending on distance, after 0.1 s of no scrolling. Native scrolling everywhere: **no smooth-scroll library, no scroll hijacking.** In-page anchor jumps use `gsap.to(window, { scrollTo, duration: 1.07, ease: "sine.inOut" })` (ScrollToPlugin) when motion is allowed; instant otherwise.

### 5.4 Fallbacks

- **< 768 px (motion allowed):** no pin, no scrub. Three stacked chart cards (line, area, bar) each with its step text above; each chart draws once on enter (§2).
- **Reduced motion (any width):** the same three static cards, final state, no draw.
- **No JS:** three SSR charts, final state, tables present.

## 6. Website: other moments

### 6.1 Proof count-up (landing §3)

- Trigger: ScrollTrigger `start: "top 80%"`, once. Each row: number tweens from 0 to its value (a countdown from a larger value is allowed only when the number means "reduced to"), 1600 ms settle, rows 150 ms apart (measured).
- Formatting: `Intl.NumberFormat('en', …)` every frame; tabular figures so width never jitters. Units stay static.
- A11y: the visible animated number is `aria-hidden="true"`; an sr-only sibling holds the final value. SSR prints final values; the no-flash rule (§2.1) applies.

### 6.2 Statement ink reveal (landing §6)

- Words wrapped in spans at build time (Astro), text remains in the DOM once.
- ScrollTrigger `start: "top 75%"`, `end: "bottom 45%"`, `scrub: 0.4`. Each word `opacity 0.62 → 1` with `stagger: 0.04` across the scrubbed range. Base is Ink at 0.62 opacity ≈ Ink 3, which keeps every word ≥ 4.5:1 at all times (never hide or dim text below AA).
- Reduced motion / no JS: opacity 1.

### 6.3 Micro-interactions (all pages)

| Element | Hover | Press | Focus |
|---|---|---|---|
| Primary button | bg lightens, arrow `translateX(3px)`, 140 ms quick | `scale(0.98)` 80 ms | ring appears instantly |
| Secondary / pebble | relief → raised-hover, 140 ms | relief → inset, 80 ms | instant ring |
| Linked card | `translateY(-2px)` + relief-hover, 240 ms quick | — | instant ring |
| Text link | underline `scaleX(0 → 1)` from left, 240 ms quick | — | instant ring |
| Segmented control | — | thumb `translateX`, 240 ms quick | instant ring |
| Copy button | — | icon crossfade copy → check 140 ms; back after 1.6 s | instant ring |
| Theme toggle | — | sun/moon crossfade 140 ms; **page colours switch instantly** (no global colour transition) | instant ring |
| Gallery code sheet | — | `translateX(100% → 0)` 240 ms quick + scrim opacity; close 200 ms | focus moves into the sheet |

No page transitions (Astro View Transitions off). No hover effects on touch-only devices (`@media (hover: hover)`).

## 7. Reduced motion (`prefers-reduced-motion: reduce`)

| Thing | Behaviour |
|---|---|
| Chart enter (all marks) | Skipped: final state renders immediately |
| Chart morph / legend toggle | Instant swap to the new state |
| Tooltip, crosshair, active dot | Appear/disappear and move with no transition |
| Emphasis opacity | Instant |
| Hero | Final line painted; Stat shows latest value; spotlight still follows the pointer **without smoothing**; no pulse |
| Scroll story | Three static cards (§5.4) |
| Count-up | Final numbers |
| Ink reveal | All words opaque |
| Micro-interactions | Colour/relief changes stay (they are state, not motion); translate/scale removed |
| CSS | `tokens.css` sets `--chart-motion-duration` and `--chart-motion-duration-fast` to `0ms`; `site-tokens.css` zeroes all `--dur-*` |
| JS | Adapters subscribe to the media query (API §4.5); site code wraps every GSAP setup in `gsap.matchMedia()` with the `reduce` condition |

Nothing is hidden waiting for an animation in any mode.

## 8. Performance rules

1. **UI chrome animates `transform` and `opacity` only.** Exceptions, each one-shot and small: the clip-rect `width` wipe (one rect per chart), `rx` on ≤ 24 story bars, `color` on ≤ 3 step labels.
2. **Path `d` budget.** Per chart per frame: ≤ 4 `d` writes and ≤ 600 interpolated points in total. Line/area series above 2 × plot-width points are LTTB-downsampled before morphing (API). The scroll story writes exactly 2 paths × 240 points. The hero writes none during hover.
3. **Compute, then write.** Interpolation happens on numbers in core; the adapter writes attributes once per frame. No layout reads inside rAF (tooltip size is measured once per content change, API §4.6.10). Geometry precomputed on resize via ResizeObserver.
4. **One loop.** One rAF per chart, stopped when idle, cancelled on destroy; GSAP's single ticker on the site. No `scroll` event listeners: ScrollTrigger or IntersectionObserver only.
5. **Off-screen = asleep.** Charts and hero stop their loops when not intersecting and when `document.hidden`.
6. **`will-change`** only on elements while they animate (tooltip/crosshair while the pointer is in the plot; story layers while the pin is active), removed after.
7. **No blur, no `filter` animation, no `backdrop-filter`.** The CVD simulation filter on `/themes` is static (not animated).
8. **Budgets (mobile, Lighthouse 4× CPU):** scripting ≤ 4 ms per frame during the story scrub and hero hover; INP < 200 ms; CLS < 0.05 (fixed chart heights, `aspect-ratio`, font fallback metrics); no long task > 50 ms after load.
9. **Audit:** C6 runs the `fixing-motion-performance` checklist and a Chrome performance trace of the story scrub and hero hover before Gate C6.
