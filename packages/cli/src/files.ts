import {
  lstat,
  mkdir,
  open,
  realpath,
  rename,
  rm,
  stat,
} from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import {
  CliError,
  lf,
  missing,
  projectPath,
  readOptional,
  within,
} from './shared.js';
import type { Config, Context } from './shared.js';
import type { CssRules, Item, ResolvedItem } from './registry.js';

const themeStart = '/* noir-chart:theme:start */';
const themeEnd = '/* noir-chart:theme:end */';
type Decision = 'created' | 'overwritten' | 'unchanged' | 'skipped';
interface Write {
  path: string;
  content: string;
  action: Decision;
}

export async function safePath(
  root: string,
  path: string,
  code: number,
): Promise<string> {
  const absolute = projectPath(root, path, code);
  if (absolute === root)
    throw new CliError(code, `Expected a file target: ${path}.`);
  for (let end = absolute; ; end = dirname(end)) {
    try {
      const info = await lstat(end);
      const actual = await realpath(end).catch((cause: unknown) => {
        throw new CliError(code, `Cannot resolve path ${path}.`, { cause });
      });
      if (!within(root, actual)) {
        throw new CliError(
          code,
          `Path escapes the project through a symlink: ${path}.`,
        );
      }
      const resolved = info.isSymbolicLink() ? await stat(actual) : info;
      if (end === absolute ? !resolved.isFile() : !resolved.isDirectory()) {
        throw new CliError(code, `Expected a file target: ${path}.`);
      }
      return resolve(actual, relative(end, absolute));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') {
        throw new CliError(code, `Expected a file target: ${path}.`, {
          cause: error,
        });
      }
      if (!missing(error) || end === root) throw error;
    }
  }
}

export async function resolveTarget(
  root: string,
  config: Config,
  target: string,
  override?: string,
): Promise<string> {
  const match = /^@(components|lib|hooks)\/(.+)$/.exec(target);
  if (
    !match ||
    /[\\\0:]/.test(match[2]) ||
    match[2].split('/').some((part) => !part || part === '..' || part === '.')
  ) {
    throw new CliError(4, `Unsafe registry target: ${target}.`);
  }
  const [, kind, suffix] = match;
  const base = config.paths[kind as keyof Config['paths']];
  if (kind === 'components' && override !== undefined) {
    return safePath(root, `${override}/${suffix.replace(/^charts\//, '')}`, 4);
  }
  if (!base) throw new CliError(4, `Configure paths.${kind} to use ${target}.`);
  return safePath(root, `${base}/${suffix}`, 4);
}

export function fileDecision(
  current: string | undefined,
  content: string,
  overwrite: boolean,
): Decision | 'conflict' {
  if (current === undefined) return 'created';
  if (lf(current) === lf(content)) return 'unchanged';
  return overwrite ? 'overwritten' : 'conflict';
}

async function atomicWrite(
  path: string,
  content: string,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.noir-tmp`;
  let owned = false;
  try {
    signal.throwIfAborted();
    const file = await open(temp, 'wx', 0o644);
    owned = true;
    try {
      await file.writeFile(lf(content), { encoding: 'utf8', signal });
      await file.chmod(0o644);
    } finally {
      await file.close();
    }
    signal.throwIfAborted();
    await rename(temp, path);
    owned = false;
  } finally {
    if (owned) await rm(temp, { force: true });
  }
}

export class WritePlan {
  readonly #writes = new Map<string, Write>();
  #overwriteAll = false;

  constructor(
    private readonly ctx: Context,
    private readonly overwrite = false,
  ) {}

  async #current(path: string, code: number): Promise<string | undefined> {
    try {
      return await readOptional(path);
    } catch (cause) {
      if (
        ['EISDIR', 'ENOTDIR'].includes(
          (cause as NodeJS.ErrnoException).code ?? '',
        )
      ) {
        throw new CliError(
          code,
          `Expected a file at ${relative(this.ctx.cwd, path)}.`,
          { cause },
        );
      }
      throw cause;
    }
  }

  async edit(path: string, content: string): Promise<void> {
    const registryWrite = this.#writes.get(path);
    if (registryWrite && lf(registryWrite.content) !== lf(content)) {
      throw new CliError(
        4,
        `Registry source and project edit target the same file: ${relative(this.ctx.cwd, path)}.`,
      );
    }
    const current = await this.#current(path, 3);
    const action = fileDecision(current, content, true);
    if (action !== 'conflict')
      this.#writes.set(path, { path, content, action });
  }

  async #decide(path: string, content: string): Promise<Decision> {
    const current = await this.#current(path, 4);
    const action = fileDecision(
      current,
      content,
      this.overwrite || this.#overwriteAll,
    );
    if (action !== 'conflict') return action;
    if (this.ctx.yes || this.ctx.dryRun) return 'skipped';
    while (true) {
      const decision = (
        await this.ctx.ask(
          `Overwrite ${relative(this.ctx.cwd, path)}? (y/N/a=all/q=quit) `,
        )
      )
        .trim()
        .toLowerCase();
      if (decision === 'q')
        throw new CliError(130, 'Quit before writing files.');
      if (decision === 'a') this.#overwriteAll = true;
      if (decision === 'a' || decision === 'y' || decision === 'yes')
        return 'overwritten';
      if (decision === '' || decision === 'n' || decision === 'no')
        return 'skipped';
    }
  }

  async items(
    config: Config,
    items: ResolvedItem[],
    override?: string,
  ): Promise<void> {
    const seen = new Map<string, string>();
    for (const { item, dependency } of items) {
      for (const file of item.files) {
        const path = await resolveTarget(
          this.ctx.cwd,
          config,
          file.target,
          override,
        );
        const content = lf(file.content);
        if (seen.has(path)) {
          if (seen.get(path) !== content)
            throw new CliError(
              4,
              `Multiple registry files target ${relative(this.ctx.cwd, path)}.`,
            );
          continue;
        }
        seen.set(path, content);
        if (
          override !== undefined &&
          dependency &&
          file.target.startsWith('@components/')
        ) {
          const original = await resolveTarget(
            this.ctx.cwd,
            config,
            file.target,
          );
          if (
            original !== path &&
            (await this.#current(original, 4)) !== undefined
          ) {
            this.ctx.warn(
              `${item.name} already exists at ${relative(this.ctx.cwd, original)}; installing its requested copy at ${relative(this.ctx.cwd, path)}.`,
            );
          }
        }
        const action = await this.#decide(path, content);
        this.#writes.set(path, { path, content, action });
      }
    }
  }

  async write(): Promise<void> {
    for (const { path, content, action } of this.#writes.values()) {
      if (action === 'created' || action === 'overwritten') {
        const verified = await safePath(
          this.ctx.cwd,
          relative(this.ctx.cwd, path).replace(/\\/g, '/'),
          4,
        );
        if (verified !== path)
          throw new CliError(
            4,
            `File target changed during install: ${relative(this.ctx.cwd, path)}.`,
          );
        await atomicWrite(verified, content, this.ctx.signal);
      }
    }
  }

  summary(): boolean {
    const groups: Record<Decision, string[]> = {
      created: [],
      overwritten: [],
      unchanged: [],
      skipped: [],
    };
    for (const { path, action } of this.#writes.values())
      groups[action].push(relative(this.ctx.cwd, path));
    for (const [action, paths] of Object.entries(groups)) {
      this.ctx.log(
        `${action[0].toUpperCase()}${action.slice(1)}: ${paths.join(', ') || 'none'}`,
      );
    }
    return groups.skipped.length > 0;
  }
}

function cssLines(rules: CssRules, indent = ''): string[] {
  return Object.entries(rules).flatMap(([key, value]) => {
    if (typeof value === 'string') {
      if (key.startsWith('@'))
        return [`${indent}${key} ${value.replace(/;$/, '')};`];
      return [`${indent}${key}: ${value.replace(/;$/, '')};`];
    }
    return [
      `${indent}${key} {`,
      ...cssLines(value, `${indent}  `),
      `${indent}}`,
    ];
  });
}

// Consume CSS strings and comments as whole tokens when looking for custom-property declarations.
const declarations =
  /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(--chart-\d+)\s*:\s*((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|[^;{}"'])*)(;|(?=}))/g;

function withoutTokens(rules: CssRules, ignored: Set<string>): CssRules {
  return Object.fromEntries(
    Object.entries(rules).flatMap<[string, string | CssRules]>(
      ([key, value]) => {
        if (ignored.has(key)) return [];
        if (typeof value === 'string') return [[key, value]];
        return [[key, withoutTokens(value, ignored)]];
      },
    ),
  );
}

export async function themeCss(
  source: string,
  items: Item[],
  tailwind: boolean,
  ctx: Context,
): Promise<string> {
  const themed = items.filter((item) => item.cssVars || item.css);
  if (!themed.length) return source;
  source = lf(source);
  const start = source.indexOf(themeStart);
  const end = source.indexOf(themeEnd);
  if (
    start < 0 !== end < 0 ||
    (start >= 0 &&
      (start > end ||
        source.indexOf(themeStart, start + themeStart.length) >= 0 ||
        source.indexOf(themeEnd, end + themeEnd.length) >= 0))
  ) {
    throw new CliError(
      3,
      'Invalid noir-chart theme markers in the global CSS file.',
    );
  }
  let before = start < 0 ? source : source.slice(0, start);
  let after = start < 0 ? '' : source.slice(end + themeEnd.length);
  const settings = {
    light: new Map<string, string>(),
    dark: new Map<string, string>(),
    theme: new Map<string, string>(),
  };
  const overrides = new Set<string>();
  for (const item of themed) {
    for (const mode of ['light', 'dark', 'theme'] as const) {
      for (const [key, value] of Object.entries(item.cssVars?.[mode] ?? {})) {
        const name = `--${key.replace(/^--/, '')}`;
        settings[mode].set(name, value);
        if (mode !== 'theme') overrides.add(name);
      }
    }
  }
  const collisions = new Set<string>();
  for (const fragment of [before, after]) {
    for (const [, name] of fragment.matchAll(declarations))
      if (overrides.has(name)) collisions.add(name);
  }
  if (collisions.size) {
    const replace =
      !ctx.yes &&
      !ctx.dryRun &&
      !/^n(o)?$/i.test(
        (
          await ctx.ask(
            "Replace existing --chart-1..5 values with noir-chart's palette? (Y/n) ",
          )
        ).trim(),
      );
    if (replace) {
      const clear = (fragment: string) =>
        fragment.replace(declarations, (match, name: string) =>
          collisions.has(name) ? '' : match,
        );
      before = clear(before);
      after = clear(after);
      collisions.clear();
    } else {
      ctx.warn(`Keeping existing chart values: ${[...collisions].join(', ')}.`);
    }
  }

  const rules: CssRules = Object.create(null);
  for (const [mode, selector] of [
    ['light', ':root'],
    ['dark', '.dark, [data-theme="dark"]'],
    ['theme', '@theme inline'],
  ] as const) {
    const entries = [...settings[mode]].filter(
      ([name]) => !collisions.has(name),
    );
    if (entries.length && (mode !== 'theme' || tailwind))
      rules[selector] = Object.fromEntries(entries);
  }
  const nested = themed.flatMap((item) =>
    cssLines(withoutTokens(item.css ?? {}, collisions)),
  );
  const block = [themeStart, ...cssLines(rules), ...nested, themeEnd].join(
    '\n',
  );
  if (start >= 0) return `${before}${block}${after}`;
  const separator = before.endsWith('\n\n')
    ? ''
    : before.endsWith('\n')
      ? '\n'
      : before
        ? '\n\n'
        : '';
  return `${before}${separator}${block}\n`;
}
