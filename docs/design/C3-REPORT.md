# C3 report (Gate C3): video analysis → DESIGN.md

## Visual direction ("The Quiet Instrument")

- **Surface:** cool grey ground #E5E6E8 (measured), near-black ink #0B0B0C; dark theme on #0E0F11 (the video's outer frame colour). 83–96 % of every reference screen is bare ground; we keep ≥ 80 %.
- **Colour is data:** chrome is achromatic; hue appears only in series (`--chart-1..8`, palette "Still") plus one accent, Deep Water #21459D, for focus and links. The reference also spends its single chromatic note on a number.
- **Light shapes containers, ink shapes data:** soft top-left relief (blue-grey shadows) on cards, chips and controls; plot areas stay flat with no shadows, so values read exactly. Engraved 1 + 1 px rules and small-caps labels open each section.
- **Type:** Geist (OFL) as the neo-grotesk stand-in; display 88 px at weight 400 with −0.045 em tracking; light (300) tabular numerals; two-voice headlines (an ink sentence, then a grey clause).
- **Motion is data:** measured curves: settle `cubic-bezier(0.25, 0.9, 0.55, 1)` from the count-up (1.6 s), glide `cubic-bezier(0.4, 0, 0.6, 1)` from the scroll (1.07 s). Charts morph in 520 ms and draw in 1040 ms; ticks never tween; keyboard moves are instant.
- **Hero:** a real CO₂ line (NOAA, public domain) drawn in ink. The cursor moves a spotlight and readout, and a large numeral tracks the value under the cursor. Nothing loops.
- **Scroll story:** one dataset morphs line → area → steps → bars, scrubbed and pinned with snap. On mobile, with reduced motion, or without JS it becomes three static cards.
- **Kept from the reference: style only.** Its name, copy, water/ripple story, hero effect and cursor-spotlight wordmark are not reused.

## Files written

- `DESIGN.md` (repo root)
- `docs/design/tokens.css`: all 58 API §5.1 tokens, light and dark, plus the Tailwind `@theme` map
- `docs/design/chart-theme.tokens.json`: registry `cssVars` shape, generated from tokens.css
- `docs/design/palettes.json`: presets Still (default), Ink (monochrome with dashes), Tide (sequential)
- `docs/design/site-tokens.css`: website tokens (relief, type scale, spacing, motion)
- `docs/design/MOTION.md`, `docs/design/WIREFRAMES.md`, `docs/design/VIDEO-ANALYSIS.md`
- `docs/design/CONTRAST.md`: generated report, all checks pass
- `docs/design/tools/check-contrast.mjs` (CI gate: `--check`) and `docs/design/tools/build-theme-json.mjs`
- `docs/design/frames/`: 34 JPEGs (contact sheet, 22 frames at 1 fps, 8 detail crops, 3 motion strips), each ≤ 176 kB

## Measured contrast (worst-case surface: light #E5E6E8, dark #1B1C20)

| Token | Light | Ratio | Dark | Ratio | Need |
|---|---|---|---|---|---|
| chart-1 Deep Water | #21459D | 7.00 | #6895F4 | 5.83 | 3 |
| chart-2 Ember | #C96617 | 3.12 | #FDA856 | 8.85 | 3 |
| chart-3 Reed | #1F906F | 3.19 | #6FD5B0 | 9.58 | 3 |
| chart-4 Garnet | #82222E | 7.58 | #DC5D63 | 4.69 | 3 |
| chart-5 Lake | #22749E | 4.14 | #A9E0FE | 11.98 | 3 |
| chart-6 Orchid | #A83876 | 4.82 | #E97AB2 | 6.40 | 3 |
| chart-7 Moss | #675B12 | 5.46 | #E9E38A | 12.82 | 3 |
| chart-8 Graphite | #27292D | 11.67 | #7D8085 | 4.30 | 3 |
| foreground (on surface) | #0B0B0C | 16.49 | #EDEEF0 | 15.44 | 4.5 |
| muted (ticks) | #5B5E64 | 5.21 | #9A9DA4 | 6.27 | 4.5 |
| legend-fg | #4E5156 | 6.38 | #B4B7BD | 8.47 | 4.5 |
| axis | #7A7D83 | 3.30 | #6C6F76 | 3.38 | 3 |
| crosshair | #6E7177 | 3.92 | #80838A | 4.48 | 3 |
| focus ring | #21459D | 7.00 | #8DB0FF | 7.93 | 3 |
| tooltip fg / muted (on tooltip bg) | #0B0B0C / #54575D | 18.34 / 6.76 | #EDEEF0 / #A3A6AD | 13.51 / 6.43 | 4.5 |
| grid (decorative, exempt) | #C9CCD0 | 1.29 | #2A2C31 | 1.22 | n/a |

**Colour vision (Still):** OKLab ΔE × 100 after full-severity simulation. Series 1–4 score ≥ 10.1 for protanopia, deuteranopia and tritanopia, and all eight series score ≥ 5.0, in both themes. Full tables, including the website tokens, are in `CONTRAST.md`.

## Open questions for the owner (Gate C3)

1. **Reference frames in the public repo?** Default: add `docs/design/frames/` to `.gitignore` when committing and keep the frames locally, because they are screenshots of a third-party design.
2. **Site default theme:** follow the OS (default), or light-first like the reference?
3. **Logo:** the line-mark placeholder, or an existing noir ecosystem mark?
4. **Hero and story data:** NOAA CO₂ and NASA GISTEMP (public domain) as the default, or other data?
5. **`--chart-surface` not painted:** presets keep chart backgrounds transparent. Confirm.
6. **shadcn `--chart-1..5` overwrite** by `chart-theme`: already flagged in REGISTRY; repeated here for visibility.

Note: the impeccable sidecar `.impeccable/design.json` was not written because that path is outside this task's write scope. The frontmatter in DESIGN.md and the token files carry the same data.
