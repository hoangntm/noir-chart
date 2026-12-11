#!/usr/bin/env node
// Builds docs/design/chart-theme.tokens.json from tokens.css (the single source of truth).
// The output has exactly the `cssVars` / `css` shape of the `chart-theme` registry item
// (REGISTRY.md §3.5): keys without the leading `--`, light + dark + Tailwind `theme` map.
// C5 copies it to registry/shared/chart-theme.tokens.json.
//
//   node docs/design/tools/build-theme-json.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESIGN = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(resolve(DESIGN, 'tokens.css'), 'utf8');

const block = (selectorStart) => {
  const i = css.indexOf(selectorStart);
  if (i < 0) throw new Error(`selector not found: ${selectorStart}`);
  const open = css.indexOf('{', i);
  let depth = 0, j = open;
  for (; j < css.length; j++) { if (css[j] === '{') depth++; if (css[j] === '}' && --depth === 0) break; }
  const body = css.slice(open + 1, j).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = {};
  for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return out;
};

const light = block(':root {');
const dark = block('.dark,');
const theme = block('@theme inline');

const json = {
  $comment: 'Generated from docs/design/tokens.css by tools/build-theme-json.mjs. Do not edit by hand.',
  cssVars: { theme, light, dark },
  css: {
    '@media (prefers-reduced-motion: reduce)': {
      ':root': { '--chart-motion-duration': '0ms', '--chart-motion-duration-fast': '0ms' },
    },
  },
};
writeFileSync(resolve(DESIGN, 'chart-theme.tokens.json'), `${JSON.stringify(json, null, 2)}\n`);
console.log(`chart-theme.tokens.json: ${Object.keys(light).length} light, ${Object.keys(dark).length} dark, ${Object.keys(theme).length} theme keys`);
