import * as readline from 'node:readline';
import { dirname, join, relative, sep } from 'node:path';
import { realpath } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { ParseArgsConfig } from 'node:util';
import { WritePlan, resolveTarget, safePath } from './files.js';
import { themeCss } from './styles.js';
import { install, installPlan } from './install.js';
import {
  angularWithAdapter,
  detectConfig,
  detectFramework,
  detectManager,
  readConfig,
  readPackage,
  requireSupportedFramework,
  resolveAdapterDirectory,
  tailwindImport,
} from './project.js';
import { Registry } from './registry.js';
import type { Item } from './registry.js';
import {
  CliError,
  configName,
  formatJson,
  isFramework,
  lf,
  missing,
  readOptional,
} from './shared.js';
import type { Config, Context, Framework, Manager } from './shared.js';

declare const CLI_VERSION: string;

const syntax = {
  init: 'noir-chart init [--framework react|angular] [--yes] [--cwd <dir>] [--no-install] [--dry-run]',
  add: 'noir-chart add <item|url|path>... [--overwrite] [--path <dir>] [--yes] [--cwd <dir>] [--no-install] [--dry-run] [--framework react|angular]',
  diff: 'noir-chart diff [item...] [--cwd <dir>] [--check]',
  list: 'noir-chart list [--framework react|angular] [--cwd <dir>] [--json]',
};
const usage = `Usage:\n  ${Object.values(syntax).join('\n  ')}\n  noir-chart --help | -h\n  noir-chart --version | -v`;
type Command = keyof typeof syntax;
const yesOption = { type: 'boolean', short: 'y' } as const;
const boolean = { type: 'boolean' } as const;
const string = { type: 'string' } as const;
const installOptions = {
  yes: yesOption,
  'no-install': boolean,
  'dry-run': boolean,
  framework: string,
};
const options: Record<Command, ParseArgsConfig['options']> = {
  init: installOptions,
  add: { ...installOptions, overwrite: boolean, path: string },
  diff: { check: boolean },
  list: { json: boolean, framework: string },
};

function commandName(value: string): value is Command {
  return Object.hasOwn(syntax, value);
}

function commandArgs(command: Command, args: string[]) {
  try {
    const parsed = parseArgs<ParseArgsConfig>({
      args,
      allowPositionals: true,
      options: {
        ...options[command],
        cwd: string,
        help: { type: 'boolean', short: 'h' },
      },
    });
    const { values, positionals } = parsed;
    if (
      !values.help &&
      ((command === 'add' && !positionals.length) ||
        ((command === 'init' || command === 'list') && positionals.length))
    ) {
      throw new Error(`Invalid arguments for ${command}.`);
    }
    if (values.framework !== undefined && !isFramework(values.framework)) {
      throw new Error('--framework must be react or angular.');
    }
    return parsed;
  } catch (cause) {
    throw new CliError(
      2,
      cause instanceof Error ? cause.message : String(cause),
      { cause },
    );
  }
}

async function cssEdits(
  ctx: Context,
  config: Config,
  plan: WritePlan,
  items: Item[],
  init: boolean,
  manager: Manager,
): Promise<void> {
  const needsCss = init || items.some((item) => item.cssVars || item.css);
  // A CSS-free revision can still remove a block from the configured stylesheet.
  const path = await safePath(ctx.cwd, config.style.css, 3);
  const original = await readOptional(path);
  if (original === undefined) {
    if (needsCss)
      throw new CliError(3, `CSS file not found: ${config.style.css}.`);
    return;
  }
  let content = original;
  if (init && config.style.tailwind) {
    content = lf(content);
    const imported = tailwindImport(content);
    if (!imported)
      throw new CliError(
        3,
        `Tailwind CSS import not found in ${config.style.css}.`,
      );
    const directory = await resolveAdapterDirectory(
      ctx.cwd,
      config.framework,
      manager,
    );
    const route = relative(dirname(path), directory).split(sep).join('/');
    const directive = `@source ${JSON.stringify(route.startsWith('.') ? route : `./${route}`)};`;
    if (!content.split('\n').includes(directive)) {
      const end = imported.index + imported[0].length;
      const remainder = content.slice(end);
      const semicolon = imported[0].endsWith(';') ? '' : ';';
      const newline = remainder.startsWith('\n') ? '' : '\n';
      content = `${content.slice(0, end)}${semicolon}\n${directive}${newline}${remainder}`;
    }
  } else if (init && config.framework === 'angular') {
    const directory = await resolveAdapterDirectory(
      ctx.cwd,
      config.framework,
      manager,
    );
    const adapter = relative(ctx.cwd, join(directory, 'styles.css'))
      .split(sep)
      .join('/');
    const angularPath = await safePath(ctx.cwd, 'angular.json', 3);
    const angular = await angularWithAdapter(angularPath, adapter);
    if (angular !== undefined) {
      await plan.edit(angularPath, angular.updated, angular.source);
    }
  }
  const updated = await themeCss(content, items, config.style.tailwind, ctx);
  if (updated !== original) await plan.edit(path, updated, original);
}

async function initOrAdd(
  ctx: Context,
  command: 'init' | 'add',
  values: ReturnType<typeof commandArgs>['values'],
  args: string[],
): Promise<number> {
  const init = command === 'init';
  const forced = isFramework(values.framework) ? values.framework : undefined;
  const pkg = await readPackage(ctx.cwd);
  const existing = await readConfig(ctx, !init);
  let config = existing;
  let writeConfig = false;
  if (init) {
    writeConfig =
      !existing ||
      (!ctx.yes &&
        !ctx.dryRun &&
        /^y(es)?$/i.test(
          (await ctx.ask(`Overwrite ${configName}? (y/N) `)).trim(),
        ));
    if (writeConfig) {
      const framework = await detectFramework(
        ctx,
        pkg,
        forced ?? existing?.framework,
      );
      await requireSupportedFramework(ctx.cwd, pkg, framework);
      config = await detectConfig(ctx, pkg, framework);
      if (!ctx.yes && !ctx.dryRun) {
        const answer = await ctx.ask(
          `Use ${framework}, ${config.packageManager}, ${config.style.tailwind ? 'Tailwind CSS v4' : 'prebuilt styles'}, CSS at ${config.style.css}, and components at ${config.paths.components}? (Y/n) `,
        );
        if (/^n(o)?$/i.test(answer.trim())) return 0;
      }
    }
  }
  if (!config)
    throw new CliError(3, `Run \`noir-chart init\` to create ${configName}.`);
  if (forced && forced !== config.framework) {
    throw new CliError(
      2,
      `--framework ${forced} conflicts with ${configName} (${config.framework}).`,
    );
  }
  if (!writeConfig)
    await requireSupportedFramework(ctx.cwd, pkg, config.framework);
  const registry = new Registry(ctx, config.registry);
  const resolved = await registry.resolve(
    init ? ['chart-theme'] : args,
    config.framework,
  );
  const items = resolved.map(({ item }) => item);
  const manager = config.packageManager ?? (await detectManager(ctx.cwd, pkg));
  const packages = init
    ? [`@noir-ui/chart-${config.framework}`, '@noir-ui/chart-core']
    : [];
  const commands = installPlan(items, pkg, manager, ctx.warn, packages);
  const plan = new WritePlan(ctx, values.overwrite === true);
  if (writeConfig) {
    const path = await safePath(ctx.cwd, configName, 3);
    await plan.edit(path, formatJson(config), await readOptional(path));
  }
  await plan.items(
    config,
    resolved,
    typeof values.path === 'string' ? values.path : undefined,
  );
  await cssEdits(ctx, config, plan, items, init, manager);
  if (ctx.dryRun) {
    plan.validate();
    ctx.log('Dry run. Planned file changes:');
  } else await plan.write();
  const skipped = plan.summary();
  if (init && !config.style.tailwind && config.framework === 'react') {
    ctx.log(
      "Add this import to your app: import '@noir-ui/chart-react/styles.css'",
    );
  }
  await install(ctx, commands, values['no-install'] === true);
  if (init && !ctx.dryRun) ctx.log('Next: noir-chart add line-chart');
  return skipped && ctx.yes && !ctx.dryRun ? 5 : 0;
}

async function diffItems(
  ctx: Context,
  args: string[],
  check: boolean,
): Promise<number> {
  const pkg = await readPackage(ctx.cwd);
  const config = await readConfig(ctx, true);
  if (!config)
    throw new CliError(3, `Run \`noir-chart init\` to create ${configName}.`);
  await requireSupportedFramework(ctx.cwd, pkg, config.framework);
  const registry = new Registry(ctx, config.registry);
  const names = args.length
    ? args
    : (await registry.catalog()).items
        .filter((item) => item.supported.includes(config.framework))
        .map((item) => item.name);
  const [{ createTwoFilesPatch }, { createColors }] = await Promise.all([
    import('diff'),
    import('picocolors'),
  ]);
  const forced = process.env.FORCE_COLOR;
  const colors = createColors(
    process.env.NO_COLOR === undefined &&
      (forced !== undefined ? forced !== '0' : Boolean(process.stdout.isTTY)),
  );
  let changed = false;
  for (const name of new Set(names)) {
    const item = await registry.item(name, config.framework);
    const files = await Promise.all(
      item.files.map(async (file) => {
        const path = await resolveTarget(ctx.cwd, config, file.target);
        return {
          path: relative(ctx.cwd, path),
          content: file.content,
          current: await readOptional(path),
        };
      }),
    );
    if (!args.length && files.every(({ current }) => current === undefined))
      continue;
    for (const { path, content, current } of files) {
      if (current === undefined) {
        ctx.log(`${path}: not installed`);
        changed = true;
      } else if (lf(content) !== lf(current)) {
        changed = true;
        const patch = createTwoFilesPatch(
          'registry',
          'local',
          lf(content),
          lf(current),
          undefined,
          undefined,
          {
            context: 3,
            headerOptions: {
              includeFileHeaders: true,
              includeIndex: false,
              includeUnderline: false,
            },
          },
        );
        ctx.log(
          `${path}\n${patch
            .replace(/\n$/, '')
            .split('\n')
            .map((line) => {
              if (line.startsWith('+')) return colors.green(line);
              if (line.startsWith('-')) return colors.red(line);
              if (line.startsWith('@@')) return colors.cyan(line);
              return line;
            })
            .join('\n')}`,
        );
      }
    }
  }
  return check && changed ? 10 : 0;
}

async function list(
  ctx: Context,
  framework: Framework | undefined,
  json: boolean,
): Promise<number> {
  const config = await readConfig(ctx, false);
  const registry = new Registry(ctx, config?.registry);
  const { raw, items } = await registry.catalog();
  if (json) {
    ctx.log(
      formatJson(
        framework
          ? raw.filter((_, i) => items[i].supported.includes(framework))
          : raw,
      ).trimEnd(),
    );
    return 0;
  }
  for (const item of items) {
    if (framework && !item.supported.includes(framework)) continue;
    const unavailable =
      config && !item.supported.includes(config.framework)
        ? ` (unavailable for ${config.framework})`
        : '';
    ctx.log(
      `${item.name}  ${item.title ?? item.name}  [${item.supported.join(', ')}]${unavailable}`,
    );
  }
  return 0;
}

export async function run(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const controller = new AbortController();
  const interrupt = () => controller.abort(new CliError(130, 'Interrupted.'));
  let reader: readline.promises.Interface | undefined;
  process.on('SIGINT', interrupt);
  try {
    if (!command || command === '--help' || command === '-h') {
      if (args.length)
        throw new CliError(2, 'Unexpected arguments after --help.');
      console.log(usage);
      return;
    }
    if (command === '--version' || command === '-v') {
      if (args.length)
        throw new CliError(2, 'Unexpected arguments after --version.');
      console.log(CLI_VERSION);
      return;
    }
    if (!commandName(command))
      throw new CliError(2, `Unknown command: ${command}.`);
    const { values, positionals } = commandArgs(command, args);
    if (values.help) {
      console.log(`Usage: ${syntax[command]}`);
      return;
    }
    let cwd: string;
    try {
      cwd = await realpath(
        typeof values.cwd === 'string' ? values.cwd : process.cwd(),
      );
    } catch (cause) {
      if (!missing(cause)) throw cause;
      throw new CliError(
        3,
        `Project directory not found: ${String(values.cwd)}.`,
        { cause },
      );
    }
    const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
    const ctx: Context = {
      cwd,
      yes: values.yes === true || !interactive,
      dryRun: values['dry-run'] === true,
      signal: controller.signal,
      ask: (message) => {
        if (!reader) {
          reader = readline.promises.createInterface({
            input: process.stdin,
            output: process.stderr,
          });
          reader.on('SIGINT', interrupt);
          reader.on('close', interrupt);
        }
        return reader.question(message, { signal: controller.signal });
      },
      log: console.log,
      warn: (message) => console.error(`Warning: ${message}`),
    };
    if (
      (command === 'init' || command === 'add') &&
      !interactive &&
      values.yes !== true
    ) {
      ctx.warn('Non-interactive terminal; proceeding as with --yes.');
    }
    if (command === 'list')
      process.exitCode = await list(
        ctx,
        isFramework(values.framework) ? values.framework : undefined,
        values.json === true,
      );
    else if (command === 'diff')
      process.exitCode = await diffItems(
        ctx,
        positionals,
        values.check === true,
      );
    else process.exitCode = await initOrAdd(ctx, command, values, positionals);
    controller.signal.throwIfAborted();
  } catch (error) {
    const cause: unknown = controller.signal.aborted
      ? controller.signal.reason
      : error;
    process.exitCode = cause instanceof CliError ? cause.code : 1;
    console.error(
      process.env.DEBUG === 'noir-chart'
        ? cause
        : cause instanceof Error
          ? cause.message
          : cause,
    );
    if (process.exitCode === 2) console.error(usage);
  } finally {
    process.removeListener('SIGINT', interrupt);
    reader?.removeListener('close', interrupt);
    reader?.close();
  }
}
