import { realpath, stat } from 'node:fs/promises';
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
import { jsonc, prependJsoncArrayString } from './jsonc.js';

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
      const workspace =
        manager === 'pnpm'
          ? await readOptional(join(dir, 'pnpm-workspace.yaml'))
          : undefined;
      const yamlLinker =
        /^(?:nodeLinker|["']nodeLinker["']):[\t ]*["']?(\w+)["']?[\t ]*(?:#.*)?$/m.exec(
          workspace ?? '',
        )?.[1];
      const iniLinker =
        /^[\t ]*node-linker[\t ]*=[\t ]*["']?(\w+)["']?[\t ]*(?:[;#].*)?$/m.exec(
          npmrc ?? '',
        )?.[1];
      if (
        manager === 'npm' ||
        (process.env.npm_config_node_linker ?? yamlLinker ?? iniLinker) ===
          'hoisted'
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

function angularBuild(config: JsonObject) {
  const projects = dict(config.projects);
  const options = (name: string) => {
    const candidate = dict(projects[name]);
    const key = candidate.architect == null ? 'targets' : 'architect';
    const build = dict(dict(candidate[key]).build);
    if (object(build.options))
      return {
        options: build.options,
        path: ['projects', name, key, 'build', 'options'],
      };
  };
  if (typeof config.defaultProject === 'string')
    return options(config.defaultProject);
  const names = Object.keys(projects);
  const applications = names.filter(
    (name) => dict(projects[name]).projectType === 'application',
  );
  return [...applications, ...names].map(options).find(Boolean);
}

async function readAngular(path: string) {
  const source = await readOptional(path);
  if (source === undefined) return;
  try {
    return { source, config: jsonc(source) };
  } catch (cause) {
    throw new CliError(3, 'Invalid angular.json.', { cause });
  }
}

export async function angularWithAdapter(
  path: string,
  adapter: string,
): Promise<{ source: string; updated: string } | undefined> {
  const angular = await readAngular(path);
  const build = angular && angularBuild(angular.config);
  if (!build)
    throw new CliError(3, 'Angular build options not found in angular.json.');
  const styles = build.options.styles;
  if (Array.isArray(styles) && styles.includes(adapter)) return;
  try {
    const { source } = angular;
    return {
      source,
      updated: prependJsoncArrayString(source, build.path, 'styles', adapter),
    };
  } catch (cause) {
    throw new CliError(3, 'Cannot edit styles in angular.json.', { cause });
  }
}

interface Aliases {
  baseUrl?: string;
  paths?: { directory: string; entries: JsonObject };
}

async function configFile(path: string): Promise<string | undefined> {
  for (const candidate of path.endsWith('.json')
    ? [path]
    : [path, `${path}.json`]) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch (error) {
      if (!missing(error)) throw error;
    }
  }
}

function exportedConfig(
  exports: unknown,
  subpath: string,
): { target: unknown; wildcard: string } {
  if (
    !object(exports) ||
    !Object.keys(exports).some((key) => key.startsWith('.'))
  ) {
    return { target: subpath === '.' ? exports : undefined, wildcard: '' };
  }
  if (Object.hasOwn(exports, subpath))
    return { target: exports[subpath], wildcard: '' };
  const patterns = Object.keys(exports)
    .filter((key) => key.includes('*'))
    .sort((a, b) => b.indexOf('*') - a.indexOf('*') || b.length - a.length);
  for (const pattern of patterns) {
    const [prefix, suffix] = pattern.split('*');
    if (
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix) &&
      subpath.length >= prefix.length + suffix.length
    ) {
      return {
        target: exports[pattern],
        wildcard: subpath.slice(prefix.length, subpath.length - suffix.length),
      };
    }
  }
  return { target: undefined, wildcard: '' };
}

function* configExports(target: unknown, wildcard: string): Generator<string> {
  if (typeof target === 'string') {
    if (target.startsWith('./')) yield target.replaceAll('*', wildcard);
  } else if (Array.isArray(target)) {
    for (const alternative of target)
      yield* configExports(alternative, wildcard);
  } else if (object(target)) {
    for (const [condition, value] of Object.entries(target)) {
      if (['types', 'node', 'require', 'default'].includes(condition))
        yield* configExports(value, wildcard);
    }
  }
}

async function resolveExtendedConfig(
  dir: string,
  specifier: string,
): Promise<string | undefined> {
  const spec = specifier.replace(/\\/g, '/');
  if (isAbsolute(spec) || spec.startsWith('./') || spec.startsWith('../'))
    return configFile(resolve(dir, spec));
  const match = /^((?:@[\w.-]+\/)?[\w.-]+)(?:\/(.+))?$/.exec(spec);
  if (!match || spec.split('/').some((part) => part === '.' || part === '..'))
    return;
  const [, name, subpath] = match;
  for (let parent = dir; ; parent = dirname(parent)) {
    const directory = join(parent, 'node_modules', name);
    const packageJson = await projectJson(directory, 'package.json');
    if (packageJson?.exports != null) {
      const { target, wildcard } = exportedConfig(
        packageJson.exports,
        subpath ? `./${subpath}` : '.',
      );
      for (const candidate of configExports(target, wildcard)) {
        const path = resolve(directory, candidate);
        if (!within(directory, path)) continue;
        const config = await configFile(path);
        if (config) return realpath(config);
      }
    } else {
      const candidate = subpath ? join(directory, subpath) : directory;
      const file = await configFile(candidate);
      if (file) return realpath(file);
      const metadata = subpath
        ? await projectJson(candidate, 'package.json')
        : packageJson;
      if (typeof metadata?.tsconfig === 'string') {
        const declared = await configFile(
          resolve(candidate, metadata.tsconfig),
        );
        if (declared) return realpath(declared);
      }
      const fallback = await configFile(join(candidate, 'tsconfig.json'));
      if (fallback) return realpath(fallback);
    }
    if (dirname(parent) === parent) return;
  }
}

async function aliases(
  path: string,
  configDir: string,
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
    if (typeof parent !== 'string') continue;
    const absolute = await resolveExtendedConfig(dir, parent);
    if (!absolute)
      throw new CliError(
        3,
        `Cannot resolve TypeScript config ${parent} from ${path}.`,
      );
    inherited = {
      ...inherited,
      ...(await aliases(absolute, configDir, new Set(visited))),
    };
  }
  const options = dict(config.compilerOptions);
  const baseUrl =
    typeof options.baseUrl === 'string'
      ? resolveConfigPath(options.baseUrl, dir, configDir)
      : inherited.baseUrl;
  const paths = object(options.paths)
    ? { directory: dir, entries: options.paths }
    : inherited.paths;
  return {
    ...(baseUrl === undefined ? {} : { baseUrl }),
    ...(paths === undefined ? {} : { paths }),
  };
}

function resolveConfigPath(
  path: string,
  base: string,
  configDir: string,
): string {
  const expanded = path.replace(/^\$\{configDir\}/, './');
  return expanded === path ? resolve(base, path) : resolve(configDir, expanded);
}

export async function resolveAlias(
  root: string,
  alias: unknown,
): Promise<string | undefined> {
  if (typeof alias !== 'string') return;
  const config =
    (await aliases(join(root, 'tsconfig.json'), root)) ??
    (await aliases(join(root, 'jsconfig.json'), root));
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
  const target = resolveConfigPath(
    best.value,
    config.baseUrl ?? config.paths.directory,
    root,
  );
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
  const styles = angularBuild(angular)?.options.styles;
  if (Array.isArray(styles)) {
    for (const style of styles) {
      const path = typeof style === 'string' ? style : dict(style).input;
      if (
        typeof path === 'string' &&
        /\.(css|scss)$/.test(path) &&
        !/^(?:\.\.?\/)*node_modules\//.test(path)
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
      ? ((await readAngular(join(ctx.cwd, 'angular.json')))?.config ?? {})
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
