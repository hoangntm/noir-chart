#!/usr/bin/env node
// noir-chart design-token verifier (C3). Zero dependencies, Node >= 20.
//
//   node docs/design/tools/check-contrast.mjs            # prints the Markdown report
//   node docs/design/tools/check-contrast.mjs --check    # exit 1 on any failure (for CI)
//
// Checks:
//   1. Every token named in docs/spec/API.md §5.1 has a value in tokens.css, in light AND dark.
//   2. WCAG 2.2 contrast: text >= 4.5:1, meaningful graphics >= 3:1, against the worst-case
//      surface of each theme.
//   3. Colour-vision-deficiency separation of every palette preset (Machado et al. 2009,
//      severity 1.0, OKLab ΔE × 100). Reported, with a floor for the first four series.
//
// Paths resolve from this file, so it can run from any cwd. When the files move into the
// monorepo (registry/shared/…), update ROOT/paths below.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DESIGN = resolve(HERE, '..');
const ROOT = resolve(DESIGN, '..', '..');
const CHECK = process.argv.includes('--check');

const apiMd = readFileSync(resolve(ROOT, 'docs/spec/API.md'), 'utf8');
const css = readFileSync(resolve(DESIGN, 'tokens.css'), 'utf8');
const siteCss = readFileSync(resolve(DESIGN, 'site-tokens.css'), 'utf8');
const palettes = JSON.parse(readFileSync(resolve(DESIGN, 'palettes.json'), 'utf8'));

// ── colour maths ─────────────────────────────────────────────────────────
const hex2rgb = (h) => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
};
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (h) => {
  const [r, g, b] = hex2rgb(h).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
};
const mul = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const oklab = (lin) => {
  const lms = mul([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], lin).map(Math.cbrt);
  return mul([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], lms);
};
const labOf = (h, m) => oklab(mul(m, hex2rgb(h).map(toLin)).map((c) => Math.min(1, Math.max(0, c))));
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;

// ── token parsing ────────────────────────────────────────────────────────
const section = apiMd.split('### 5.1 Tokens')[1].split('### 5.2')[0];
const required = new Set();
for (const m of section.matchAll(/`(--chart-[a-z0-9-]+)`/g)) required.add(m[1]);
// "--chart-1 … --chart-8" and "--chart-1-dash … --chart-8-dash" ranges
for (let i = 1; i <= 8; i++) { required.add(`--chart-${i}`); required.add(`--chart-${i}-dash`); }

const block = (selectorStart, src = css) => {
  const css = src;
  const i = css.indexOf(selectorStart);
  const open = css.indexOf('{', i);
  let depth = 0, j = open;
  for (; j < css.length; j++) { if (css[j] === '{') depth++; if (css[j] === '}' && --depth === 0) break; }
  const body = css.slice(open + 1, j).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return out;
};
const light = block(':root {');
const dark = block('.dark,');

const results = [];
const fail = (msg) => results.push(msg);

const missing = { light: [], dark: [] };
for (const n of required) { if (!(n in light)) missing.light.push(n); if (!(n in dark)) missing.dark.push(n); }
if (missing.light.length) fail(`missing in light: ${missing.light.join(', ')}`);
if (missing.dark.length) fail(`missing in dark: ${missing.dark.join(', ')}`);

const resolveVar = (theme, v) => { const m = /^var\((--[a-z0-9-]+)\)$/.exec(v); return m ? theme[m[1]] : v; };
const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(v);

// ── contrast pairs ───────────────────────────────────────────────────────
const SURF = { light: { worst: '#E5E6E8', label: 'site ground #E5E6E8 (worst case)' }, dark: { worst: '#1B1C20', label: 'raised panel #1B1C20 (worst case)' } };
const rows = [];
const pair = (themeName, theme, fgTok, bg, min, kind, bgLabel) => {
  const fg = resolveVar(theme, theme[fgTok]);
  const bgv = bg.startsWith('--') ? resolveVar(theme, theme[bg]) : bg;
  if (!hexOk(fg) || !hexOk(bgv)) { fail(`${themeName} ${fgTok}: not a hex value`); return; }
  const r = contrast(fg, bgv);
  const pass = r >= min;
  if (!pass) fail(`${themeName} ${fgTok} on ${bgLabel ?? bg}: ${r.toFixed(2)} < ${min}`);
  rows.push(`| ${themeName} | \`${fgTok}\` ${fg.toUpperCase()} | ${bgLabel ?? `\`${bg}\` ${bgv.toUpperCase()}`} | ${kind} | ${r.toFixed(2)}:1 | ${min}:1 | ${pass ? 'PASS' : '**FAIL**'} |`);
};
for (const [name, theme] of [['light', light], ['dark', dark]]) {
  const w = SURF[name].worst;
  for (let i = 1; i <= 8; i++) pair(name, theme, `--chart-${i}`, w, 3, 'series graphic', SURF[name].label);
  pair(name, theme, '--chart-foreground', '--chart-surface', 4.5, 'text');
  pair(name, theme, '--chart-muted', w, 4.5, 'text (ticks)', SURF[name].label);
  pair(name, theme, '--chart-muted', '--chart-surface', 4.5, 'text (ticks)');
  pair(name, theme, '--chart-legend-fg', w, 4.5, 'text (legend)', SURF[name].label);
  pair(name, theme, '--chart-axis', w, 3, 'graphic (axis)', SURF[name].label);
  pair(name, theme, '--chart-crosshair', w, 3, 'graphic (cursor)', SURF[name].label);
  pair(name, theme, '--chart-focus-ring', w, 3, 'graphic (focus)', SURF[name].label);
  pair(name, theme, '--chart-focus-ring', '--chart-surface', 3, 'graphic (focus)');
  pair(name, theme, '--chart-tooltip-fg', '--chart-tooltip-bg', 4.5, 'text');
  pair(name, theme, '--chart-tooltip-muted', '--chart-tooltip-bg', 4.5, 'text');
  for (let i = 1; i <= 8; i++) pair(name, theme, `--chart-${i}`, '--chart-tooltip-bg', 3, 'tooltip indicator');
  const grid = contrast(theme['--chart-grid'], w);
  rows.push(`| ${name} | \`--chart-grid\` ${theme['--chart-grid'].toUpperCase()} | ${SURF[name].label} | decorative (exempt; values are read from labels/tooltip/table) | ${grid.toFixed(2)}:1 | n/a | info |`);
}

// ── website tokens (site-tokens.css) ─────────────────────────────────────
const siteRows = [];
const siteL = block(':root {', siteCss), siteD = { ...siteL, ...block('.dark,', siteCss) };
for (const [name, t] of [['light', siteL], ['dark', siteD]]) {
  for (const [fg, bg, min, kind] of [
    ['--ink', '--ground', 4.5, 'text'], ['--ink-2', '--ground', 4.5, 'text'], ['--ink-3', '--ground', 4.5, 'text (labels)'],
    ['--ink-3', '--raised', 4.5, 'text (labels on cards)'], ['--accent', '--ground', 4.5, 'link text'], ['--accent', '--raised', 4.5, 'link text'],
    ['--on-ink', '--ink', 4.5, 'button text'], ['--ink', '--pebble', 4.5, 'text on chips'], ['--control-border', '--ground', 3, 'control boundary'],
    ['--control-border', '--raised', 3, 'control boundary'], ['--accent', '--ground-sunk', 3, 'focus ring in wells'],
  ]) {
    const r = contrast(t[fg], t[bg]); const pass = r >= min;
    if (!pass) fail(`site ${name} ${fg} on ${bg}: ${r.toFixed(2)} < ${min}`);
    siteRows.push(`| ${name} | \`${fg}\` ${t[fg].toUpperCase()} | \`${bg}\` ${t[bg].toUpperCase()} | ${kind} | ${r.toFixed(2)}:1 | ${min}:1 | ${pass ? 'PASS' : '**FAIL**'} |`);
  }
}

// ── palette presets: contrast + CVD ──────────────────────────────────────
const palRows = [];
for (const [key, p] of Object.entries(palettes.presets)) {
  for (const mode of ['light', 'dark']) {
    const cols = p[mode];
    const w = SURF[mode].worst;
    const minC = Math.min(...cols.map((c) => contrast(c, w)));
    if (minC < 3) fail(`palette ${key}/${mode}: min contrast ${minC.toFixed(2)} < 3`);
    const cells = [];
    for (const [v, m] of Object.entries(CVD)) {
      const labs = cols.map((c) => labOf(c, m));
      let min8 = Infinity, min4 = Infinity, worst = '';
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
        const d = dE(labs[i], labs[j]);
        if (d < min8) { min8 = d; worst = `${i + 1}–${j + 1}`; }
        if (i < 4 && j < 4) min4 = Math.min(min4, d);
      }
      cells.push(`${min8.toFixed(1)} (${worst}) / ${min4.toFixed(1)}`);
      if (p.kind === 'categorical' && min4 < 10) fail(`palette ${key}/${mode} ${v}: first-4 ΔE ${min4.toFixed(1)} < 10`);
      if (p.kind === 'categorical' && min8 < 5) fail(`palette ${key}/${mode} ${v}: all-8 ΔE ${min8.toFixed(1)} < 5`);
    }
    palRows.push(`| ${p.title} (${p.kind}) | ${mode} | ${minC.toFixed(2)}:1 | ${cells.join(' | ')} |`);
  }
}

// ── report ───────────────────────────────────────────────────────────────
const out = [];
out.push('<!-- Generated by docs/design/tools/check-contrast.mjs. Do not edit by hand. -->');
out.push('# Contrast & colour-vision report');
out.push('');
out.push(`Token coverage: ${required.size} names required by API.md §5.1; missing in light: ${missing.light.length}, missing in dark: ${missing.dark.length}.`);
out.push('');
out.push('## WCAG 2.2 contrast (tokens.css)');
out.push('');
out.push('| Theme | Token | Against | Kind | Ratio | Required | Result |');
out.push('|---|---|---|---|---|---|---|');
out.push(...rows);
out.push('');
out.push('## Website tokens (site-tokens.css)');
out.push('');
out.push('| Theme | Token | Against | Kind | Ratio | Required | Result |');
out.push('|---|---|---|---|---|---|---|');
out.push(...siteRows);
out.push('');
out.push('## Palette presets (palettes.json)');
out.push('');
out.push('ΔE = OKLab distance × 100 after simulating full-severity colour-vision deficiency (Machado 2009). Cell = `min over all 8 (pair) / min over series 1–4`. Rule for categorical palettes: first four ≥ 10, all eight ≥ 5. Monochrome and sequential palettes rely on dash patterns / order and are reported for information.');
out.push('');
out.push('| Palette | Theme | Min contrast vs worst surface | Normal vision | Protanopia | Deuteranopia | Tritanopia |');
out.push('|---|---|---|---|---|---|---|');
out.push(...palRows);
out.push('');
out.push(results.length ? `## Failures\n\n${results.map((r) => `- ${r}`).join('\n')}` : '## Result\n\nAll checks pass.');
console.log(out.join('\n'));
if (CHECK && results.length) process.exit(1);
