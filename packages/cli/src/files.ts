import {
  copyFile,
  lstat,
  link,
  mkdir,
  open,
  realpath,
  rename,
  rm,
  stat,
} from 'node:fs/promises';
import { constants } from 'node:fs';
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
import type { ResolvedItem } from './registry.js';
import { PathKeys } from './path-case.js';

type Decision = 'created' | 'overwritten' | 'unchanged' | 'skipped';
interface Write {
  path: string;
  content: string;
  action: Decision;
  current: string | undefined;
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
  beforeWrite: () => Promise<void>,
  create: boolean,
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
    await beforeWrite();
    signal.throwIfAborted();
    if (create) {
      try {
        // A hard link publishes the complete file without replacing a concurrent creation.
        await link(temp, path).catch(async (error: NodeJS.ErrnoException) => {
          if (
            !['ENOSYS', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'EXDEV'].includes(
              error.code ?? '',
            )
          )
            throw error;
          // Filesystems such as exFAT still support an exclusive create during a copy.
          signal.throwIfAborted();
          await copyFile(temp, path, constants.COPYFILE_EXCL);
        });
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code !== 'EEXIST') throw cause;
        throw new CliError(4, `A file appeared during install: ${path}.`, {
          cause,
        });
      }
    } else {
      await rename(temp, path);
      owned = false;
    }
  } finally {
    if (owned) await rm(temp, { force: true });
  }
}

export class WritePlan {
  readonly #writes = new Map<string, Write>();
  readonly #paths: PathKeys;
  #overwriteAll = false;

  constructor(
    private readonly ctx: Context,
    private readonly overwrite = false,
  ) {
    this.#paths = new PathKeys(ctx.cwd);
  }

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

  async edit(
    path: string,
    content: string,
    current: string | undefined,
  ): Promise<void> {
    const key = await this.#paths.key(path);
    const registryWrite = this.#writes.get(key);
    if (registryWrite && lf(registryWrite.content) !== lf(content)) {
      throw new CliError(
        4,
        `Registry source and project edit target the same file: ${relative(this.ctx.cwd, path)}.`,
      );
    }
    const action = fileDecision(current, content, true);
    if (action !== 'conflict')
      this.#writes.set(key, { path, content, action, current });
  }

  async #decide(
    path: string,
    content: string,
    current: string | undefined,
  ): Promise<Decision> {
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
    for (const { item, dependency } of items) {
      for (const file of item.files) {
        const path = await resolveTarget(
          this.ctx.cwd,
          config,
          file.target,
          override,
        );
        const content = lf(file.content);
        const key = await this.#paths.key(path);
        const planned = this.#writes.get(key);
        if (planned) {
          if (planned.content !== content)
            throw new CliError(
              4,
              `Multiple registry files target ${relative(this.ctx.cwd, path)}.`,
            );
          continue;
        }
        if (
          override !== undefined &&
          dependency &&
          file.target.startsWith('@components/')
        ) {
          const original = await resolveTarget(
            this.ctx.cwd,
            config,
            file.target,
          )
            .then(async (candidate) =>
              (await this.#current(candidate, 4)) === undefined
                ? undefined
                : candidate,
            )
            .catch(() => undefined);
          if (original && (await this.#paths.key(original)) !== key) {
            this.ctx.warn(
              `${item.name} already exists at ${relative(this.ctx.cwd, original)}; installing its requested copy at ${relative(this.ctx.cwd, path)}.`,
            );
          }
        }
        const current = await this.#current(path, 4);
        const action = await this.#decide(path, content, current);
        this.#writes.set(key, { path, content, action, current });
      }
    }
  }

  async write(): Promise<void> {
    this.validate();
    const changes = [...this.#writes.values()].filter(
      ({ action }) => action === 'created' || action === 'overwritten',
    );
    const verify = async ({ path, current }: Write) => {
      const display = relative(this.ctx.cwd, path);
      const verified = await safePath(
        this.ctx.cwd,
        display.replace(/\\/g, '/'),
        4,
      );
      if (verified !== path || (await this.#current(verified, 4)) !== current) {
        throw new CliError(
          4,
          `File target changed during install: ${display}.`,
        );
      }
    };
    for (const change of changes) await verify(change);
    for (const change of changes) {
      await atomicWrite(
        change.path,
        change.content,
        this.ctx.signal,
        () => verify(change),
        change.action === 'created',
      );
    }
  }

  validate(): void {
    for (const [key, { path }] of this.#writes) {
      for (let dir = dirname(key); dir !== this.ctx.cwd; dir = dirname(dir)) {
        const ancestor = this.#writes.get(dir);
        if (ancestor) {
          throw new CliError(
            4,
            `Conflicting file targets: ${relative(this.ctx.cwd, ancestor.path)} and ${relative(this.ctx.cwd, path)}.`,
          );
        }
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
