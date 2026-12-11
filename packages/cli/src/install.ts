import { spawn } from 'node:child_process';
import { CliError, dict } from './shared.js';
import type { Context, JsonObject, Manager } from './shared.js';
import type { Item } from './registry.js';
import { compareMinimum, minimum, overlaps } from './ranges.js';

const packageSpec =
  /^(@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*|[a-z0-9][\w.-]*)(?:@([\w.^~+*<>=| -]+))?$/;
interface Dependency {
  spec: string;
  range: string;
  dev: boolean;
}
export interface InstallCommand {
  manager: Manager;
  args: string[];
}

export function installPlan(
  items: Item[],
  pkg: JsonObject,
  manager: Manager,
  warn: Context['warn'],
  extra: string[] = [],
): InstallCommand[] {
  const desired = new Map<string, Dependency>();
  function include(spec: string, dev: boolean) {
    const match = packageSpec.exec(spec);
    if (!match || (match[2] && !minimum(match[2])))
      throw new CliError(4, `Invalid npm dependency: ${spec}.`);
    const [, name, version] = match;
    const range = version ?? '*';
    const previous = desired.get(name);
    const strongest =
      !previous || compareMinimum(range, previous.range) > 0
        ? { spec, range }
        : previous;
    desired.set(name, { ...strongest, dev: dev && (previous?.dev ?? true) });
  }
  for (const item of items) {
    for (const spec of item.dependencies) include(spec, false);
    for (const spec of item.devDependencies) include(spec, true);
  }
  for (const spec of extra) include(spec, false);

  const groups: { prod: string[]; dev: string[] } = { prod: [], dev: [] };
  for (const [name, { spec, range, dev }] of desired) {
    const declared =
      dict(pkg.dependencies)[name] ??
      dict(pkg.devDependencies)[name] ??
      dict(pkg.peerDependencies)[name];
    if (typeof declared === 'string') {
      if (range === '*' || overlaps(declared, range)) continue;
      const currentMajor = minimum(declared)?.[0];
      const requestedMajor = minimum(range)?.[0];
      if (currentMajor === undefined || currentMajor !== requestedMajor) {
        warn(
          `${name} declares ${declared}, which does not overlap ${range}. Leaving it unchanged.`,
        );
        continue;
      }
    }
    groups[dev ? 'dev' : 'prod'].push(spec);
  }
  const commands: InstallCommand[] = [];
  const action = manager === 'npm' ? 'install' : 'add';
  if (groups.prod.length)
    commands.push({ manager, args: [action, ...groups.prod] });
  if (groups.dev.length)
    commands.push({
      manager,
      args: [action, manager === 'bun' ? '-d' : '-D', ...groups.dev],
    });
  return commands;
}

function shellArg(arg: string): string {
  if (
    /^[\w@./-]+$/.test(arg) ||
    (process.platform !== 'win32' && /^[\w@./^-]+$/.test(arg))
  )
    return arg;
  // The install plan only accepts package names and semver range characters.
  return process.platform === 'win32' ? `"${arg}"` : `'${arg}'`;
}

export async function install(
  ctx: Context,
  commands: InstallCommand[],
  noInstall: boolean,
): Promise<void> {
  if (!commands.length) {
    ctx.log('Dependencies: already satisfied.');
    return;
  }
  for (const { manager, args } of commands) {
    ctx.signal.throwIfAborted();
    const command = [manager, ...args.map(shellArg)].join(' ');
    if (noInstall || ctx.dryRun) {
      ctx.log(`Install command: ${command}`);
      continue;
    }
    try {
      await new Promise<void>((done, fail) => {
        // Windows package managers other than Bun are usually installed as .cmd shims.
        const windowsShim = process.platform === 'win32' && manager !== 'bun';
        const child = windowsShim
          ? spawn(`${manager}.cmd ${args.map(shellArg).join(' ')}`, {
              shell: true,
              cwd: ctx.cwd,
              stdio: 'inherit',
              signal: ctx.signal,
            })
          : spawn(manager, args, {
              cwd: ctx.cwd,
              stdio: 'inherit',
              signal: ctx.signal,
            });
        child.once('error', fail);
        child.once('exit', (code, signal) => {
          if (code === 0) done();
          else
            fail(new Error(signal ? `signal ${signal}` : `exit code ${code}`));
        });
      });
      ctx.log(`Installed: ${command}`);
    } catch (cause) {
      ctx.signal.throwIfAborted();
      throw new CliError(
        6,
        `Package manager install failed. Retry with: ${command}`,
        { cause },
      );
    }
  }
}
