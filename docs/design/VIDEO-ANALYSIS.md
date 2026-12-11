# Reference video analysis: `website-style.mp4`

Phase C3 record. This file holds what was **measured**. What we **decided** from it lives in `/DESIGN.md`, `MOTION.md` and the token files.

> The reference shows a fictional data-observability product. We take its **style** only. No name, logo, wordmark, copy, metaphor ("still water", "drop", "ripple" as story) or signature WebGL effect is reused. Frames in `frames/` are analysis material; see open question Q1 in `/DESIGN.md` about publishing them.

## 1. Source

| Property | Value |
|---|---|
| File | `/Users/ccvs023/Downloads/website-style.mp4` |
| Container / codec | MP4, AV1 video + AAC audio |
| Size / length | 3.59 MB, 21.92 s, 654 frames at 30 fps |
| Frame | 1080 × 1920 (portrait screen recording) |
| Content | A desktop browser window (content box x 27–1053 = **1026 px wide**) recorded on a dark desk (#0F0F0F), page scaled to fit. One landing page, three programmatic scrolls, cursor hovers. |

**Scale assumption (uncertain).** The page is rendered at 1026 px in the recording. Assuming the original viewport was **1440 px**, multiply frame measurements by **1.40**. If it was 1280 px, use 1.25. Ratios (whitespace, proportions, colour) do not depend on this; absolute px values do. Every absolute size below gives both the frame value and the ×1.40 estimate.

## 2. Frames extracted (`frames/`, 34 JPEGs, max 176 kB)

| File | What |
|---|---|
| `contact-sheet.jpg` | All 44 frames at 2 fps, 11 × 4 |
| `frame-00s.jpg` … `frame-21s.jpg` | 1 fps, 540 px wide |
| `detail-hero.jpg`, `detail-nav.jpg` | Header and hero |
| `detail-proof-stats.jpg`, `detail-stat-rows.jpg` | Ring dial + four stat rows |
| `detail-feature-cards.jpg`, `detail-controls.jpg` | Bento cards with relief objects |
| `detail-cta-pill.jpg`, `detail-cta-footer.jpg` | Closing CTA pill, footer, embossed wordmark |
| `motion-countup-1.2-2.9s.jpg` | 10 fps strip of the stat count-up |
| `motion-scroll-reveal.jpg` | 5 fps strip of the scroll-linked text reveal |
| `motion-wordmark-spotlight.jpg` | 2 fps strip of the cursor spotlight on the footer wordmark |

Scene changes are scroll-driven, so the 1 fps set plus three motion strips covers every distinct state. Re-run: `ffmpeg -i website-style.mp4 -vf "fps=1,scale=540:-1" -q:v 5 frame-%02d.jpg`.

## 3. Palette (sampled from decoded frames)

Method: median of flat patches for surfaces; 1st–5th luminance percentile of glyph pixels for text cores. AV1 compression and sharpening halos shift values by about ±3 per channel.

| Role in reference | Sampled | Notes |
|---|---|---|
| Page ground | **#E5E6E8** | Identical at top and bottom of the page. Cool, very slightly blue grey. |
| Card fill | #E4E6E8 | Same as ground. Cards are defined by relief, not by fill. |
| Card highlight edge | #F2F5F6 | Top/left rim. |
| Card shadow edge | #BCC2C6 | Bottom/right falloff; blue-grey, never neutral black. |
| Hero relief, darkest / lightest | #A2ACB6 / #F9FBFB | The 3-D ripple object. Blue cast in shadows. |
| Hairline rule | **#C0C2C4 over #F7FAFC** | A 1 px dark line with a 1 px light line under it: an engraved rule. |
| Browser chrome | #DEE0E4 | Not ours; reference only. |
| Primary ink (headline, nav, stat numbers) | **#000000** | Pure black glyph cores. |
| Primary button fill | #0B090A | Near-black. White label. |
| Headline "grey half" | #3E4546 core, reads ≈ #55585E | Second clause of each headline is grey. Anti-aliasing makes the perceived tone lighter than the core. |
| Body copy | #515153 | |
| Small caps labels / meta | #69696C, #656769 | **4.38:1 on ground: fails AA**, corrected in our tokens. |
| Nav sub-labels | #5E5E5E | |
| Muted logo text | #797A7C | |
| The one chromatic note | **#16264B → #334C74** | A deep navy used once, for a zero that matters. |
| Desk / outer | #0F0F0F | Becomes our dark ground. |

**Observations.** The page is ~98 % achromatic. Colour appears exactly once, on a number, which tells us the language: colour is reserved for **data**. The grey has a blue undertone (b* < 0) everywhere, including shadows.

## 4. Whitespace & grid

| Measure | Frame | ≈ at 1440 | Ratio |
|---|---|---|---|
| Content column | x 112–967 = 855 px | 1200 px | **83.3 %** of viewport |
| Side margins | 85 px each | 120 px | **8.3 %** each |
| Hero text column | 112–410 = 298 px | 418 px | 35 % of the content width; the art takes the rest and bleeds right |
| Section rule → section content | ≈ 60 px | ≈ 84 px | |
| Section to section | ≈ 95 px | ≈ 133 px | |
| Bento card gap | 17 px | 24 px | |
| Card inner padding (label inset) | 22 px | 31 px | |
| Stats rows | 68 px pitch | 95 px | rows separated by hairlines |

Ink coverage (pixels > 60 levels from ground) and any-mark coverage (> 12 levels, includes relief):

| Section | Ink | Any mark | Bare ground |
|---|---|---|---|
| Hero | 3.3 % | 17.4 % | 82.6 % |
| Proof (dial + stats) | 1.9 % | 9.4 % | 90.6 % |
| Bento cards | 1.0 % | 11.0 % | 89.0 % |
| Footer | 0.7 % | 4.4 % | 95.6 % |

So **83–96 % of every screen is bare ground** and text is ≤ 3.3 %. Layout pattern for each section: a thin engraved rule, a small-caps label at left and a meta label at right on the same baseline, then a large two-tone statement, then the object.

## 5. Typography

| Role | Frame size | ≈ at 1440 | Weight | Tracking | Leading |
|---|---|---|---|---|---|
| Hero headline (3 lines) | line pitch 55 px, cap ≈ 38 px | ≈ 76–80 px | Regular/Book (≈ 400) | very tight, ≈ −0.04 to −0.05 em | ≈ 1.0 |
| Section headline | ≈ 32 px | ≈ 45 px | 400 | ≈ −0.03 em | ≈ 1.05 |
| Scroll statement paragraph | ≈ 28 px | ≈ 40 px | 400 | ≈ −0.02 em | ≈ 1.2 |
| Stat numerals | ≈ 36 px | ≈ 50 px | Light (≈ 300) | tight | 1.0; unit glyph ≈ 0.45 em, baseline-aligned |
| Card caption | ≈ 16 px | ≈ 22 px | 400 | ≈ −0.01 em | 1.3 |
| Body | ≈ 13 px, pitch 19.5 px | ≈ 18 px / 27 px | 400 | 0 | 1.5 |
| Nav | ≈ 11.5 px | ≈ 15 px | 500 | 0 | |
| Labels | cap ≈ 7 px | ≈ 11 px | 500, ALL CAPS | wide, ≈ +0.08 to +0.1 em | |

**Family.** A neutral neo-grotesk (Helvetica-Now / Neue-Haas-Display family traits: horizontal terminals on `e` and `s`, straight-tailed `y`, compact apertures, tight display spacing). The exact face cannot be identified from compressed video (**uncertain**). Closest open-licensed: **Geist** (OFL-1.1; chosen), alternative **Inter Tight** (OFL-1.1). Mono for code: **Geist Mono**.

Pattern: each headline is one sentence in ink followed by a second clause in grey. Numbers use a light weight and a small unit.

## 6. Stroke weights & radii

| Element | Frame | ≈ at 1440 |
|---|---|---|
| Rules | 1 px dark + 1 px light | 1 px + 1 px (device px, not scaled) |
| Icon strokes (+, ×, →, ↑) | ≈ 1.1 px | ≈ 1.5 px |
| Bento card radius | ≈ 17 px | ≈ 24 px |
| Square relief tiles (≈ 95 px) | ≈ 22 px | ≈ 30 px (≈ 23 % of side: squircle-ish) |
| Buttons, logo strip, CTA band, toggle | full pill | 999 px |
| Stat index badge | circle ≈ 14 px | ≈ 20 px |
| Ring dial | concentric rings, ≈ 10 px relief bands | |

## 7. Motion (measured with frame differencing at 30 fps)

| What moves | How it was measured | Result |
|---|---|---|
| **Page scroll** (3 programmatic scrolls: 4.73 s, 10.33 s, 18.35 s) | Per-frame vertical shift by least-squares block matching | Durations **1.07 s, 1.07 s, 1.60 s** for 736, 920 and 1684 frame px. Symmetric bell-shaped velocity. Best fit **`cubic-bezier(0.4, 0, 0.6, 1)`** (max error 0.003–0.005). Smooth-scroll library style, ease-in-out. |
| **Stat count-up** (on section enter) | Read values at 10 fps, normalised 0→1 | Starts 1.29 s, settles ≈ 2.9 s: **≈ 1.6 s**. Best fit **`cubic-bezier(0.25, 0.9, 0.55, 1)`** (max error 0.006); `easeOutQuint` over 2.16 s fits equally. Rows stagger ≈ **0.15 s** (94 % → 1,380 → 3.1 M → 0). A countdown (24 → 0) for the "zero" row. |
| **Hero relief** | Mean abs frame diff in the object vs a static patch | Continuous ambient loop with period **≈ 3.0 s** (frame similarity returns to baseline at 90 frames). Diff energy rises ≈ 1.5–2× when the cursor is over it: **cursor agitates it**. |
| **Scroll-linked text reveal** | 5 fps strip | The statement paragraph is set in grey and words turn to ink progressively with scroll position (scrubbed, not timed). |
| **Footer wordmark** | 2 fps strip | Embossed giant wordmark; a soft **cursor spotlight** (radius ≈ one letter, ≈ 120 frame px) lifts and brightens the letters under the pointer. Follows the cursor with lag (smoothing ≈ 150–250 ms, **estimated**). |
| **CTA band** | Visual | The closing pill has a slow distorted-relief background; the primary button sits on top. |
| **Buttons** | Visual | Hover on dark pill: no visible scale; arrow nudges right (≈ 2–3 px, **estimated**). |

Nothing fades in on scroll except data (numbers count, words ink in). Layout never animates.

## 8. Uncertain items (explicit)

1. Absolute px values depend on the assumed 1440 px viewport (§1).
2. Exact typeface: unidentifiable; Geist is a substitute by traits.
3. Hover micro-motions (button arrow nudge, spotlight lag) are below the recording's temporal clarity; values are estimates.
4. The hero relief may be WebGL or pre-rendered video. We do not copy it either way (DESIGN.md §9.2 defines our own hero).
5. Dark mode is **not shown** in the video. Our dark theme is derived (outer desk colour #0F0F0F + inverted relief logic).
