import { CliError, lf } from './shared.js';
import type { Context } from './shared.js';
import type { CssRules, Item } from './registry.js';

const selectors = {
  light: ':root',
  dark: '.dark, [data-theme="dark"]',
  theme: '@theme inline',
};
interface Selector {
  source: string;
  global?: string;
}
interface Rule {
  selectors: Selector[];
  conditions: string[];
  anchor: number;
  end: number;
}
interface Declaration {
  name: string;
  rule: Rule;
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

const cssTokens =
  /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\[\s\S]|[()[\]{};,]/g;

function selectorList(header: string): Selector[] {
  const selectors: Selector[] = [];
  let start = 0;
  let depth = 0;
  function add(end: number) {
    const source = header.slice(start, end).trim();
    const selector = source.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
    let global;
    if (selector === ':root' || selector === '.dark') global = selector;
    if (/^\[\s*data-theme\s*=\s*(?:"dark"|'dark'|dark)\s*\]$/.test(selector))
      global = '[data-theme="dark"]';
    selectors.push({ source, global });
  }
  for (const { 0: token, index } of header.matchAll(cssTokens)) {
    if (token === '(' || token === '[') depth++;
    if (token === ')' || token === ']') depth--;
    if (token !== ',' || depth) continue;
    add(index);
    start = index + 1;
  }
  add(header.length);
  return selectors;
}

function paletteDeclarations(css: string): Declaration[] {
  const declarations: Declaration[] = [];
  const frames: {
    rule?: Rule;
    condition?: string;
    scoped?: boolean;
    start: number;
  }[] = [];
  let start = 0;
  let grouped = 0;
  for (const { 0: token, index } of css.matchAll(cssTokens)) {
    if (token === '(' || token === '[') grouped++;
    if (token === ')' || token === ']') grouped--;
    if (grouped || !['{', '}', ';'].includes(token)) continue;
    const raw = css.slice(start, index);
    // Strip leading trivia for classification while retaining it in the user's CSS.
    const prefix = /^(?:\s|\/\*[\s\S]*?\*\/)*/.exec(raw)?.[0].length ?? 0;
    const statement = raw.slice(prefix);
    if (token === '{') {
      const header = statement.trim();
      const position = start + prefix;
      if (/^@layer(?:\s|$)/.test(header)) frames.push({ start: position });
      else if (
        /^@(media|supports|container|scope|starting-style)(?:\s|\(|$)/.test(
          header,
        )
      )
        frames.push({ condition: header, start: position });
      else if (
        header.startsWith('@') ||
        frames.some(({ rule, scoped }) => rule || scoped)
      )
        frames.push({ scoped: true, start: position });
      else
        frames.push({
          start: position,
          rule: {
            selectors: selectorList(header),
            conditions: frames.flatMap(({ condition }) =>
              condition ? [condition] : [],
            ),
            anchor: frames[0]?.start ?? position,
            end: 0,
          },
        });
    } else {
      const rule = frames.at(-1)?.rule;
      const name = /^(--chart-\d+)\s*:/.exec(statement)?.[1];
      if (rule?.selectors.some(({ global }) => global) && name)
        declarations.push({
          name,
          rule,
          start: start + prefix,
          end: index + Number(token === ';'),
        });
      if (token === '}') {
        if (rule) rule.end = index + 1;
        frames.pop();
      }
    }
    start = index + 1;
  }
  return declarations.filter(({ rule }) => rule.end > 0);
}

function removeDeclarations(
  source: string,
  declarations: Declaration[],
  remove: (key: string) => boolean,
): string {
  const edits: { start: number; end: number; text: string }[] = [];
  const retained = new Map<number, string[]>();
  for (const declaration of declarations) {
    const { start, end, rule } = declaration;
    const keep = rule.selectors.filter(
      ({ global }) => !global || !remove(paletteKey(declaration, global)),
    );
    if (keep.length === rule.selectors.length) continue;
    edits.push({ start, end, text: '' });
    if (!keep.length) continue;
    const body = source.slice(start, end).replace(/;?\s*$/, ';');
    const rules = retained.get(rule.end) ?? [];
    rules.push(`\n${keep.map(({ source }) => source).join(', ')} { ${body} }`);
    retained.set(rule.end, rules);
  }
  for (const [position, rules] of retained)
    edits.push({ start: position, end: position, text: rules.join('') });
  let cursor = 0;
  let result = '';
  for (const { start, end, text } of edits.sort((a, b) => a.start - b.start)) {
    result += source.slice(cursor, start) + text;
    cursor = end;
  }
  return result + source.slice(cursor);
}

function paletteKey(
  { rule, name }: Declaration,
  selector: string,
  useConditions = true,
): string {
  return JSON.stringify([
    ...(useConditions ? rule.conditions : []),
    selector,
    name,
  ]);
}

function keys(declaration: Declaration, useConditions = true): string[] {
  return declaration.rule.selectors.flatMap(({ global }) =>
    global ? [paletteKey(declaration, global, useConditions)] : [],
  );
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
  const styles = items.map((item) => itemStyles(item, tailwind));
  if (!styles.length) return source;
  const parts = fragments(lf(source));
  const supplied = new Set(
    styles.flatMap(({ declarations }) =>
      declarations.flatMap((declaration) => keys(declaration)),
    ),
  );
  const local = parts.map(({ key, text }) =>
    key
      ? []
      : paletteDeclarations(text).filter((declaration) =>
          keys(declaration).some((key) => supplied.has(key)),
        ),
  );
  const collisions = new Set(
    local
      .flat()
      .flatMap((declaration) => keys(declaration))
      .filter((key) => supplied.has(key)),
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
        part.text = removeDeclarations(part.text, local[index], (key) =>
          collisions.has(key),
        );
      collisions.clear();
    } else {
      const names = new Set(local.flat().map(({ name }) => name));
      ctx.warn(`Keeping existing chart values: ${[...names].join(', ')}.`);
    }
  }

  const updated = new Map<string, string>();
  const placements = new Map<string, { part: Fragment; offset: number }>();
  const conditional = parts.flatMap((part) =>
    part.key
      ? []
      : paletteDeclarations(part.text)
          .filter(({ rule }) => rule.conditions.length)
          .map((declaration) => ({ part, declaration })),
  );
  for (const { key, css, declarations } of styles) {
    const filtered = removeDeclarations(css, declarations, (key) =>
      collisions.has(key),
    );
    updated.set(
      key,
      filtered
        ? `/* noir-chart:${key}:start */\n${filtered}\n/* noir-chart:${key}:end */`
        : '',
    );
    const defaults = new Set(
      declarations
        .filter(({ rule }) => !rule.conditions.length)
        .flatMap((declaration) => keys(declaration))
        .filter((key) => !collisions.has(key)),
    );
    const firstOverride = conditional.find(({ declaration }) =>
      keys(declaration, false).some((key) => defaults.has(key)),
    );
    if (firstOverride) {
      const existing = parts.findIndex((part) => part.key === key);
      // Keep author conditionals later in the cascade than the palette they override.
      if (existing < 0 || existing > parts.indexOf(firstOverride.part)) {
        placements.set(key, {
          part: firstOverride.part,
          offset: firstOverride.declaration.rule.anchor,
        });
      }
    }
  }
  let result = parts
    .map((part) => {
      const { key, text } = part;
      if (!key) {
        let output = text;
        const here = [...placements]
          .filter(([, placement]) => placement.part === part)
          .sort((a, b) => b[1].offset - a[1].offset);
        for (const [id, { offset }] of here) {
          const before = output.slice(0, offset);
          const newline = before && !before.endsWith('\n') ? '\n' : '';
          output = `${before}${newline}${updated.get(id)}\n\n${output.slice(offset)}`;
          updated.set(id, '');
        }
        return output;
      }
      if (!updated.has(key)) return text;
      const block = updated.get(key);
      updated.delete(key);
      return block;
    })
    .join('');
  for (const block of updated.values()) {
    if (!block) continue;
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
