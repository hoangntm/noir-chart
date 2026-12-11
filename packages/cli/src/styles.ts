import { CliError, lf } from './shared.js';
import type { Context } from './shared.js';
import type { CssRules, Item } from './registry.js';

const selectors = {
  light: ':root',
  dark: '.dark, [data-theme="dark"]',
  theme: '@theme inline',
};
type Mode = keyof typeof selectors;
interface Declaration {
  name: string;
  mode: Mode;
  start: number;
  end: number;
}
interface Fragment {
  key?: string;
  text: string;
}

function cssLines(rules: CssRules, indent = ''): string[] {
  return Object.entries(rules).flatMap(([key, value]) => {
    if (typeof value === 'string') {
      const delimiter = key.startsWith('@') ? ' ' : ': ';
      return [`${indent}${key}${delimiter}${value.replace(/;$/, '')};`];
    }
    return [
      `${indent}${key} {`,
      ...cssLines(value, `${indent}  `),
      `${indent}}`,
    ];
  });
}

function globalMode(
  header: string,
  ancestors: (Mode | 'scoped' | undefined)[],
): Mode | 'scoped' | undefined {
  const parent = ancestors.at(-1);
  if (/^@(layer|media|supports|container)(?:\s|\()/.test(header)) return parent;
  if (ancestors.some(Boolean)) return 'scoped';
  const parts = header.split(',').map((part) => part.trim());
  if (parts.every((part) => part === ':root')) return 'light';
  if (
    parts.every(
      (part) =>
        part === '.dark' ||
        /^\[\s*data-theme\s*=\s*(?:"dark"|'dark'|dark)\s*\]$/.test(part),
    )
  )
    return 'dark';
  return 'scoped';
}

function paletteDeclarations(css: string): Declaration[] {
  const tokens =
    /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\[\s\S]|[()[\]{};]/g;
  const declarations: Declaration[] = [];
  const frames: (Mode | 'scoped' | undefined)[] = [];
  let start = 0;
  let grouped = 0;
  for (const { 0: token, index } of css.matchAll(tokens)) {
    if (token === '(' || token === '[') grouped++;
    if (token === ')' || token === ']') grouped--;
    if (grouped || !['{', '}', ';'].includes(token)) continue;
    const raw = css.slice(start, index);
    // Strip leading trivia for classification while retaining it in the user's CSS.
    const prefix = /^(?:\s|\/\*[\s\S]*?\*\/)*/.exec(raw)?.[0].length ?? 0;
    const statement = raw.slice(prefix);
    if (token === '{') {
      frames.push(
        globalMode(statement.replace(/\/\*[\s\S]*?\*\//g, ' ').trim(), frames),
      );
    } else {
      const mode = frames.at(-1);
      const name = /^(--chart-\d+)\s*:/.exec(statement)?.[1];
      if (mode && mode !== 'scoped' && name)
        declarations.push({
          name,
          mode,
          start: start + prefix,
          end: index + Number(token === ';'),
        });
      if (token === '}') frames.pop();
    }
    start = index + 1;
  }
  return declarations;
}

function removeDeclarations(
  source: string,
  declarations: Declaration[],
): string {
  let cursor = 0;
  let result = '';
  for (const { start, end } of declarations) {
    result += source.slice(cursor, start);
    cursor = end;
  }
  return result + source.slice(cursor);
}

function fragments(source: string): Fragment[] {
  const markers =
    /^\/\* noir-chart:(theme|item:[a-z0-9]+(?:-[a-z0-9]+)*):(start|end) \*\/$/gm;
  const result: Fragment[] = [];
  const seen = new Set<string>();
  let cursor = 0;
  let block: { key: string; index: number } | undefined;
  const invalid = () =>
    new CliError(3, 'Invalid noir-chart style markers in the global CSS file.');
  for (const { 0: marker, 1: key, 2: side, index } of source.matchAll(
    markers,
  )) {
    if (side === 'start') {
      if (block || seen.has(key)) throw invalid();
      result.push({ text: source.slice(cursor, index) });
      block = { key, index };
      seen.add(key);
    } else {
      if (block?.key !== key) throw invalid();
      cursor = index + marker.length;
      result.push({ key, text: source.slice(block.index, cursor) });
      block = undefined;
    }
  }
  if (block) throw invalid();
  result.push({ text: source.slice(cursor) });
  return result;
}

function itemStyles(item: Item, tailwind: boolean) {
  const key = item.name === 'chart-theme' ? 'theme' : `item:${item.name}`;
  const rules: CssRules = Object.create(null);
  for (const mode of ['light', 'dark', 'theme'] as const) {
    const variables = Object.entries(item.cssVars?.[mode] ?? {});
    if (variables.length && (mode !== 'theme' || tailwind)) {
      rules[selectors[mode]] = Object.fromEntries(
        variables.map(([name, value]) => [
          `--${name.replace(/^--/, '')}`,
          value,
        ]),
      );
    }
  }
  const css = [...cssLines(rules), ...cssLines(item.css ?? {})].join('\n');
  return { key, css, declarations: paletteDeclarations(css) };
}

export async function themeCss(
  source: string,
  items: Item[],
  tailwind: boolean,
  ctx: Context,
): Promise<string> {
  const styles = items
    .filter((item) => item.cssVars || item.css)
    .map((item) => itemStyles(item, tailwind));
  if (!styles.length) return source;
  const parts = fragments(lf(source));
  const supplied = new Set(
    styles.flatMap(({ declarations }) =>
      declarations.map(({ mode, name }) => `${mode}/${name}`),
    ),
  );
  const local = parts.map(({ key, text }) =>
    key
      ? []
      : paletteDeclarations(text).filter(({ mode, name }) =>
          supplied.has(`${mode}/${name}`),
        ),
  );
  const collisions = new Set(
    local.flat().map(({ mode, name }) => `${mode}/${name}`),
  );
  if (collisions.size) {
    const replace =
      !ctx.yes &&
      !ctx.dryRun &&
      !/^n(o)?$/i.test(
        (
          await ctx.ask(
            "Replace existing global chart colors with noir-chart's palette? (Y/n) ",
          )
        ).trim(),
      );
    if (replace) {
      for (const [index, part] of parts.entries())
        part.text = removeDeclarations(part.text, local[index]);
      collisions.clear();
    } else {
      const names = new Set(local.flat().map(({ name }) => name));
      ctx.warn(`Keeping existing chart values: ${[...names].join(', ')}.`);
    }
  }

  const updated = new Map<string, string>();
  for (const { key, css, declarations } of styles) {
    const filtered = removeDeclarations(
      css,
      declarations.filter(({ mode, name }) =>
        collisions.has(`${mode}/${name}`),
      ),
    );
    const body = filtered ? `\n${filtered}\n` : '\n';
    updated.set(
      key,
      `/* noir-chart:${key}:start */${body}/* noir-chart:${key}:end */`,
    );
  }
  let result = parts
    .map(({ key, text }) => {
      if (!key || !updated.has(key)) return text;
      const block = updated.get(key);
      updated.delete(key);
      return block;
    })
    .join('');
  for (const block of updated.values()) {
    const separator = result.endsWith('\n\n')
      ? ''
      : result.endsWith('\n')
        ? '\n'
        : result
          ? '\n\n'
          : '';
    result += `${separator}${block}\n`;
  }
  return result;
}
