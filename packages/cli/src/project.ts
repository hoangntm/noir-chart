import { stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  configName,
  configSchema,
  defaultRegistry,
  CliError,
  dict,
  object,
  isFramework,
  isManager,
  missing,
  projectPath,
  readOptional,
  within,
} from './shared.js';
import type {
  Config,
  Context,
  Framework,
  JsonObject,
  Manager,
} from './shared.js';
import { minimum } from './ranges.js';

const cssCandidates = [
  'src/app/globals.css',
  'app/globals.css',
  'src/styles/globals.css',
  'styles/globals.css',
  'src/index.css',
  'src/styles.css',
  'src/main.css',
];
const lockfiles = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['yarn.lock', 'yarn'],
  ['package-lock.json', 'npm'],
] as const;
export function tailwindImport(css: string): RegExpExecArray | undefined {
  const tokens =
    /\/\*[\s\S]*?\*\/|(@import\s+(['"])tailwindcss\2)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
  // Consume the full at-rule, including multiline modifiers and quoted semicolons.
  const statement =
    /(?:\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^@;{}"'])*;/y;
  for (const match of css.matchAll(tokens)) {
    if (!match[1]) continue;
    statement.lastIndex = match.index + match[0].length;
    const suffix = statement.exec(css)?.[0];
    if (suffix) match[0] += suffix;
    return match;
  }
}

export async function projectJson(
  root: string,
  file: string,
): Promise<JsonObject | undefined> {
  const source = await readOptional(join(root, file));
  if (source === undefined) return;
  try {
    const value: unknown = JSON.parse(source);
    if (!object(value)) throw new Error('expected an object');
    return value;
  } catch (cause) {
    throw new CliError(3, `Invalid ${file}: ${String(cause)}.`, { cause });
  }
}

export async function readPackage(root: string): Promise<JsonObject> {
  const value = await projectJson(root, 'package.json');
  if (!value)
    throw new CliError(3, 'No package.json found. This is not a JS project.');
  return value;
}

function url(value: unknown): boolean {
  if (typeof value !== 'string' || /\/$/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return (
      ['http:', 'https:', 'file:'].includes(parsed.protocol) &&
      !parsed.search &&
      !parsed.hash &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export async function readConfig(
  ctx: Context,
  required: boolean,
): Promise<Config | undefined> {
  const data = await projectJson(ctx.cwd, configName).catch(
    (cause: unknown) => {
      if (!(cause instanceof CliError)) throw cause;
      throw new CliError(3, `${cause.message} Run \`noir-chart init\`.`, {
        cause,
      });
    },
  );
  if (!data && !required) return;
  const message = `${data ? 'Invalid' : 'Missing'} ${configName}. Run \`noir-chart init\`.`;
  if (!data) throw new CliError(3, message);

  const { $schema, framework, registry, packageManager, style, paths } = data;
  if (
    !isFramework(framework) ||
    ($schema !== undefined && typeof $schema !== 'string') ||
    (registry !== undefined && !url(registry)) ||
    (packageManager !== undefined && !isManager(packageManager)) ||
    !object(style) ||
    typeof style.tailwind !== 'boolean' ||
    typeof style.css !== 'string' ||
    !object(paths) ||
    typeof paths.components !== 'string' ||
    (paths.lib !== undefined && typeof paths.lib !== 'string') ||
    (paths.hooks !== undefined && typeof paths.hooks !== 'string')
  ) {
    throw new CliError(3, message);
  }
  for (const path of [style.css, paths.components, paths.lib, paths.hooks]) {
    if (path === undefined) continue;
    try {
      projectPath(ctx.cwd, path, 3);
    } catch (cause) {
      throw new CliError(3, `${message} ${String(cause)}`, { cause });
    }
  }
  for (const [scope, value, known] of [
    [
      '',
      data,
      ['$schema', 'framework', 'registry', 'packageManager', 'style', 'paths'],
    ],
    ['style.', style, ['tailwind', 'css']],
    ['paths.', paths, ['components', 'lib', 'hooks']],
  ] as const) {
    for (const key of Object.keys(value)) {
      if (!known.some((field) => field === key))
        ctx.warn(`Unknown ${configName} field: ${scope}${key}.`);
    }
  }
  const prefix = (await exists(join(ctx.cwd, 'src'), true)) ? 'src/' : '';
  return {
    $schema,
    framework,
    registry: typeof registry === 'string' ? registry : undefined,
    packageManager,
    style: { css: style.css, tailwind: style.tailwind },
    paths: {
      components: paths.components,
      lib: paths.lib ?? `${prefix}lib`,
      hooks: paths.hooks ?? `${prefix}hooks`,
    },
  };
}

async function exists(path: string, directory = false): Promise<boolean> {
  try {
    const info = await stat(path);
    return directory ? info.isDirectory() : true;
  } catch (error) {
    if (!missing(error)) throw error;
    return false;
  }
}

async function isWorkspace(dir: string, pkg?: JsonObject): Promise<boolean> {
  return (
    Boolean((pkg ?? (await projectJson(dir, 'package.json')))?.workspaces) ||
    (await exists(join(dir, 'pnpm-workspace.yaml')))
  );
}

export async function resolveAdapterDirectory(
  root: string,
  framework: Framework,
  manager: Manager,
): Promise<string> {
  const packagePath = `node_modules/@noir-ui/chart-${framework}`;
  for (let dir = root; ; dir = dirname(dir)) {
    const candidate = join(dir, packagePath);
    if (await exists(candidate, true)) return candidate;
    if (await isWorkspace(dir)) {
      const npmrc =
        manager === 'pnpm'
          ? await readOptional(join(dir, '.npmrc'))
          : undefined;
      if (
        manager === 'npm' ||
        /^\s*node-linker\s*=\s*hoisted\s*$/m.test(npmrc ?? '')
      )
        return candidate;
      break;
    }
    if (dirname(dir) === dir || (await exists(join(dir, '.git')))) break;
  }
  return join(root, packagePath);
}

export async function detectFramework(
  ctx: Context,
  pkg: JsonObject,
  forced?: Framework,
): Promise<Framework> {
  if (forced) return forced;
  const deps = dict(pkg.dependencies);
  const angular =
    Boolean(
      deps['@angular/core'] ?? dict(pkg.devDependencies)['@angular/core'],
    ) || (await exists(join(ctx.cwd, 'angular.json')));
  const react = Boolean(deps.react);
  if (angular && react) {
    if (ctx.yes)
      throw new CliError(
        2,
        'Both React and Angular were detected. Set --framework react or --framework angular.',
      );
    while (true) {
      const answer = (await ctx.ask('Which framework? (react/angular) '))
        .trim()
        .toLowerCase();
      if (isFramework(answer)) return answer;
    }
  }
  if (angular) return 'angular';
  if (react) return 'react';
  const hint = (await isWorkspace(ctx.cwd, pkg))
    ? ' Set --cwd to the app package in this workspace.'
    : '';
  throw new CliError(3, `No supported framework detected.${hint}`);
}

export async function requireSupportedFramework(
  root: string,
  pkg: JsonObject,
  framework: Framework,
): Promise<void> {
  const name = framework === 'react' ? 'react' : '@angular/core';
  let installed: unknown;
  for (let dir = root; ; dir = dirname(dir)) {
    installed = (await projectJson(dir, `node_modules/${name}/package.json`))
      ?.version;
    if (typeof installed === 'string' || dirname(dir) === dir) break;
  }
  const declared =
    dict(pkg.dependencies)[name] ?? dict(pkg.devDependencies)[name];
  const range = typeof installed === 'string' ? installed : declared;
  const major = typeof range === 'string' ? minimum(range)?.[0] : undefined;
  const supported = framework === 'react' ? 19 : 20;
  if (major !== undefined && major < supported) {
    throw new CliError(
      7,
      `Unsupported ${name} version ${String(range)}. Upgrade to ${name} ${supported} or newer.`,
    );
  }
}

export async function detectManager(
  root: string,
  pkg: JsonObject,
  agent = process.env.npm_config_user_agent,
): Promise<Manager> {
  const declared =
    typeof pkg.packageManager === 'string'
      ? pkg.packageManager.split('@')[0]
      : undefined;
  if (isManager(declared)) return declared;
  for (let dir = root; ; dir = dirname(dir)) {
    for (const [name, manager] of lockfiles) {
      if (await exists(join(dir, name))) return manager;
    }
    if (
      dirname(dir) === dir ||
      (await exists(join(dir, '.git'))) ||
      (await isWorkspace(dir, dir === root ? pkg : undefined))
    )
      break;
  }
  const fallback = agent?.split('/')[0];
  return isManager(fallback) ? fallback : 'npm';
}

export function angularOptions(config: JsonObject): JsonObject | undefined {
  const projects = dict(config.projects);
  const options = (project: unknown) => {
    const candidate = dict(project);
    const build = dict(dict(candidate.architect ?? candidate.targets).build);
    return object(build.options) ? build.options : undefined;
  };
  if (typeof config.defaultProject === 'string')
    return options(projects[config.defaultProject]);
  const applications = Object.values(projects).filter(
    (project) => dict(project).projectType === 'application',
  );
  return [...applications, ...Object.values(projects)]
    .map(options)
    .find(Boolean);
}

function jsonc(source: string): JsonObject {
  // Match quoted strings first so comment markers and commas inside strings stay intact.
  const tokens = /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
  const withoutComments = source.replace(tokens, (token) =>
    token.startsWith('"') ? token : ' ',
  );
  return dict(
    JSON.parse(
      withoutComments.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (token) =>
        token === ',' ? '' : token,
      ),
    ),
  );
}

interface Aliases {
  baseUrl?: string;
  paths?: { directory: string; entries: JsonObject };
}

async function aliases(
  path: string,
  visited = new Set<string>(),
): Promise<Aliases | undefined> {
  if (visited.has(path)) return;
  visited.add(path);
  const source = await readOptional(path);
  if (!source) return;
  let config: JsonObject;
  try {
    config = jsonc(source);
  } catch (cause) {
    throw new CliError(3, `Invalid TypeScript config ${path}.`, { cause });
  }
  const dir = dirname(path);
  const parents = Array.isArray(config.extends)
    ? config.extends
    : [config.extends];
  let inherited: Aliases = {};
  for (const parent of parents) {
    if (
      typeof parent !== 'string' ||
      (!parent.startsWith('.') && !isAbsolute(parent))
    )
      continue;
    const absolute = resolve(dir, parent);
    inherited = {
      ...inherited,
      ...(await aliases(
        absolute.endsWith('.json') ? absolute : `${absolute}.json`,
        new Set(visited),
      )),
    };
  }
  const options = dict(config.compilerOptions);
  const baseUrl =
    typeof options.baseUrl === 'string'
      ? resolve(dir, options.baseUrl)
      : inherited.baseUrl;
  const paths = object(options.paths)
    ? { directory: dir, entries: options.paths }
    : inherited.paths;
  return {
    ...(baseUrl === undefined ? {} : { baseUrl }),
    ...(paths === undefined ? {} : { paths }),
  };
}

export async function resolveAlias(
  root: string,
  alias: unknown,
): Promise<string | undefined> {
  if (typeof alias !== 'string') return;
  const config =
    (await aliases(join(root, 'tsconfig.json'))) ??
    (await aliases(join(root, 'jsconfig.json')));
  if (!config?.paths) return;
  const matches = [];
  for (const [pattern, values] of Object.entries(config.paths.entries)) {
    if (!Array.isArray(values) || typeof values[0] !== 'string') continue;
    const star = pattern.indexOf('*');
    if (star < 0 && alias === pattern)
      matches.push({ rank: Infinity, value: values[0] });
    if (star < 0) continue;
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    if (
      alias.length >= prefix.length + suffix.length &&
      alias.startsWith(prefix) &&
      alias.endsWith(suffix)
    ) {
      matches.push({
        rank: prefix.length,
        value: values[0].replace(
          '*',
          alias.slice(star, alias.length - suffix.length),
        ),
      });
    }
  }
  const best = matches.sort((a, b) => b.rank - a.rank)[0];
  if (!best) return;
  const target = resolve(config.baseUrl ?? config.paths.directory, best.value);
  if (!within(root, target))
    throw new CliError(
      3,
      `Shadcn alias ${alias} resolves outside the project.`,
    );
  return relative(root, target).split(sep).join('/') || '.';
}

async function detectCss(
  ctx: Context,
  shadcn: JsonObject,
  angular: JsonObject,
): Promise<string> {
  const configured = dict(shadcn.tailwind).css;
  if (typeof configured === 'string' && configured) return configured;
  const styles = angularOptions(angular)?.styles;
  if (Array.isArray(styles)) {
    for (const style of styles) {
      const path = typeof style === 'string' ? style : dict(style).input;
      if (
        typeof path === 'string' &&
        /\.(css|scss)$/.test(path) &&
        !path.startsWith('node_modules/')
      )
        return path;
    }
  }
  for (const path of cssCandidates)
    if (await exists(join(ctx.cwd, path))) return path;
  if (ctx.yes) throw new CliError(3, 'Global CSS file not found.');
  const path = (await ctx.ask('Path to the global CSS file: ')).trim();
  if (!path) throw new CliError(3, 'Global CSS file not found.');
  return path;
}

export async function readCss(root: string, path: string): Promise<string> {
  const content = await readOptional(projectPath(root, path, 3));
  if (content === undefined)
    throw new CliError(3, `CSS file not found: ${path}.`);
  return content;
}

export async function detectConfig(
  ctx: Context,
  pkg: JsonObject,
  framework: Framework,
): Promise<Config> {
  const shadcn = (await projectJson(ctx.cwd, 'components.json')) ?? {};
  const angular =
    framework === 'angular'
      ? ((await projectJson(ctx.cwd, 'angular.json')) ?? {})
      : {};
  const css = await detectCss(ctx, shadcn, angular);
  const source = await readCss(ctx.cwd, css);
  const version =
    dict(pkg.dependencies).tailwindcss ?? dict(pkg.devDependencies).tailwindcss;
  const major = typeof version === 'string' ? minimum(version)?.[0] : undefined;
  if (major === 3)
    ctx.warn('Tailwind CSS v3 detected. Using the prebuilt chart styles.');
  const prefix = (await exists(join(ctx.cwd, 'src'), true)) ? 'src/' : '';
  const entries = dict(shadcn.aliases);
  const components =
    framework === 'angular'
      ? 'src/app/components'
      : ((await resolveAlias(ctx.cwd, entries.components)) ??
        `${prefix}components`);
  return {
    $schema: configSchema,
    framework,
    registry: defaultRegistry,
    packageManager: await detectManager(ctx.cwd, pkg),
    style: {
      tailwind:
        (major ?? 0) >= 4 &&
        Boolean(tailwindImport(source.replace(/\r\n?/g, '\n'))),
      css,
    },
    paths: {
      components,
      lib: (await resolveAlias(ctx.cwd, entries.lib)) ?? `${prefix}lib`,
      hooks: (await resolveAlias(ctx.cwd, entries.hooks)) ?? `${prefix}hooks`,
    },
  };
}
