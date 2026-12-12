import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import ts from 'typescript';
import { typecheckItems } from './typecheck-registry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const frameworks = ['react', 'angular'];
const site = 'https://chart.noir.io.vn';
const schemaUrl = 'https://ui.shadcn.com/schema/registry';
const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const packagePattern =
  /^(@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*|[a-z0-9][\w.-]*)@\^(\d+\.\d+\.\d+(?:-[\w.-]+)?)$/;
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function ordered(value, schema) {
  const keys = new Set([
    ...Object.keys(schema.properties),
    ...Object.keys(value),
  ]);
  return Object.fromEntries(
    [...keys]
      .filter((key) => Object.hasOwn(value, key))
      .map((key) => [key, value[key]]),
  );
}

async function loadSchemas() {
  const [registry, item, config] = await Promise.all([
    readJson(join(root, 'registry/schema/registry.json')),
    readJson(join(root, 'registry/schema/registry-item.json')),
    readJson(join(root, 'registry/schema/noir-chart.json')),
  ]);
  const ajv = new Ajv({ strict: false });
  const draft07 = 'http://json-schema.org/draft-07/schema#';
  // Ajv registers draft-07 under HTTP; shadcn declares its HTTPS equivalent.
  ajv.addSchema({ ...item, $schema: draft07 }, `${schemaUrl}-item.json`);
  const validators = {
    registry: ajv.compile({ ...registry, $schema: draft07 }),
    item: ajv.getSchema(`${schemaUrl}-item.json`),
  };
  ajv.compile(config);
  return {
    registry,
    item,
    config,
    validate(kind, value, label) {
      const validator = validators[kind];
      check(validator(value), `${label}: ${ajv.errorsText(validator.errors)}`);
    },
  };
}

async function loadVersions() {
  const versions = new Map();
  for (const directory of ['cli', 'core', ...frameworks]) {
    const { name, version } = await readJson(
      join(root, 'packages', directory, 'package.json'),
    );
    versions.set(name, version);
  }
  return versions;
}

function packageNames(item, versions, label) {
  check(
    !item.devDependencies?.length,
    `${label}: devDependencies are unsupported`,
  );
  const names = new Set();
  for (const spec of item.dependencies ?? []) {
    const match = packagePattern.exec(spec);
    check(match, `${label}: expected a caret package range for ${spec}`);
    const [, name, version] = match;
    check(!names.has(name), `${label}: duplicate npm dependency ${name}`);
    check(
      !name.startsWith('@noir-ui/') || versions.get(name) === version,
      `${label}: ${spec} does not match the workspace version (${versions.get(name) ?? 'unknown'})`,
    );
    names.add(name);
  }
  return names;
}

function checkImports(path, content, dependencies, label) {
  const { importedFiles, referencedFiles } = ts.preProcessFile(
    content,
    true,
    true,
  );
  for (const { fileName } of [...importedFiles, ...referencedFiles]) {
    if (/^\.\/[^/]+$/.test(fileName)) continue;
    const name = fileName
      .split('/')
      .slice(0, fileName.startsWith('@') ? 2 : 1)
      .join('/');
    check(
      dependencies.has(name),
      `${label}: ${path} imports ${fileName}; declare ${name} or use a sibling import`,
    );
  }
}

const colorTokens = [
  ...Array.from({ length: 8 }, (_, i) => `chart-${i + 1}`),
  ...[
    'surface',
    'foreground',
    'muted',
    'grid',
    'axis',
    'crosshair',
    'band-highlight',
    'track',
    'active-ring',
    'tooltip-bg',
    'tooltip-fg',
    'tooltip-muted',
    'tooltip-border',
    'legend-fg',
    'focus-ring',
  ].map((name) => `chart-${name}`),
];
// API.md §5.1 is the source of truth for the allowed custom properties.
const tokens = new Set([
  ...colorTokens,
  ...Array.from({ length: 8 }, (_, i) => `chart-${i + 1}-dash`),
  ...[
    'grid-width',
    'grid-dash',
    'axis-width',
    'crosshair-width',
    'stroke-width',
    'stroke-width-active',
    'dot-radius',
    'active-dot-radius',
    'bar-radius',
    'area-opacity',
    'area-opacity-end',
    'inactive-opacity',
    'tooltip-radius',
    'tooltip-shadow',
    'tooltip-padding',
    'legend-hidden-opacity',
    'legend-gap',
    'focus-ring-width',
    'focus-ring-offset',
    'font-family',
    'font-size',
    'font-size-tooltip',
    'font-weight-value',
    'numeric',
    'motion-duration',
    'motion-duration-fast',
    'motion-easing',
  ].map((name) => `chart-${name}`),
]);

export async function loadTheme(
  path = join(root, 'registry/shared/chart-theme.tokens.json'),
) {
  let palette;
  try {
    palette = await readJson(path);
  } catch (error) {
    if (
      error.code !== 'ENOENT' ||
      path !== join(root, 'registry/shared/chart-theme.tokens.json')
    )
      throw error;
    path = join(root, 'docs/design/chart-theme.tokens.json');
    palette = await readJson(path);
  }
  const { cssVars, css } = palette ?? {};
  check(
    cssVars && Object.keys(cssVars).sort().join(',') === 'dark,light,theme',
    `${path}: expected cssVars with light, dark and theme maps`,
  );
  for (const mode of ['light', 'dark']) {
    check(
      cssVars[mode] &&
        typeof cssVars[mode] === 'object' &&
        !Array.isArray(cssVars[mode]),
      `${path}: expected ${mode} tokens`,
    );
    for (const [key, value] of Object.entries(cssVars[mode])) {
      check(tokens.has(key), `${path}: unknown ${mode} token ${key}`);
      check(
        typeof value === 'string' && value.trim(),
        `${path}: missing value for ${mode} token ${key}`,
      );
    }
    for (const name of tokens)
      check(
        Object.hasOwn(cssVars[mode], name),
        `${path}: missing ${mode} token ${name}`,
      );
  }
  function rules(value) {
    return (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.entries(value).every(
        ([key, entry]) =>
          (!key.startsWith('--chart-') || tokens.has(key.slice(2))) &&
          (typeof entry === 'string' ? entry.trim() : rules(entry)),
      )
    );
  }
  check(rules(css), `${path}: invalid css payload`);
  const motion = css['@media (prefers-reduced-motion: reduce)']?.[':root'];
  for (const name of [
    '--chart-motion-duration',
    '--chart-motion-duration-fast',
  ]) {
    check(
      motion?.[name] === '0ms',
      `${path}: reduced motion must set ${name} to 0ms`,
    );
  }
  const mappings = Object.fromEntries([
    ...Array.from({ length: 8 }, (_, i) => [
      `color-chart-${i + 1}`,
      `var(--chart-${i + 1})`,
    ]),
    ...['grid', 'axis', 'surface'].map((name) => [
      `color-chart-${name}`,
      `var(--chart-${name})`,
    ]),
    ['color-chart-tooltip', 'var(--chart-tooltip-bg)'],
  ]);
  check(
    cssVars.theme &&
      typeof cssVars.theme === 'object' &&
      !Array.isArray(cssVars.theme),
    `${path}: invalid Tailwind token map`,
  );
  for (const [key, value] of Object.entries(cssVars.theme))
    check(mappings[key] === value, `${path}: invalid Tailwind mapping ${key}`);
  for (const key of Object.keys(mappings))
    check(
      Object.hasOwn(cssVars.theme, key),
      `${path}: missing Tailwind mapping ${key}`,
    );
  return { cssVars, css };
}

async function inlineItem(
  source,
  framework,
  sources,
  directory,
  versions,
  schemas,
) {
  const label = `${framework}/${source.name}`;
  check(
    namePattern.test(source.name) && source.name !== 'registry',
    `${label}: invalid item name`,
  );
  check(
    source.meta?.framework === framework,
    `${label}: meta.framework must be ${framework}`,
  );
  check(
    source.title?.trim() && source.description?.trim() && source.docs?.trim(),
    `${label}: title, description and docs are required`,
  );
  check(
    source.author === `noir-chart <${site}>` &&
      source.categories?.includes('charts'),
    `${label}: missing noir-chart author or charts category`,
  );
  const isTheme = source.type === 'registry:theme';
  check(
    isTheme
      ? !source.files?.length
      : source.type === 'registry:component' && source.files?.length,
    `${label}: expected a fileless theme or component with files`,
  );
  check(
    source.name !== 'chart-theme' || isTheme,
    `${label}: chart-theme must be a theme`,
  );

  const dependencies = packageNames(source, versions, label);
  const extension = framework === 'react' ? 'tsx' : 'ts';
  const targets = new Set();
  const hashes = {};
  const files = [];
  for (const file of source.files ?? []) {
    const filename = basename(file.path);
    const path = `${sources}/${framework}/${source.name}/${filename}`;
    const target = `@components/charts/${filename}`;
    check(
      file.path === path &&
        namePattern.test(filename.slice(0, -extension.length - 1)) &&
        filename.endsWith(`.${extension}`),
      `${label}: invalid source path ${file.path}`,
    );
    check(
      file.type === 'registry:component' &&
        file.target === target &&
        !targets.has(target),
      `${label}: invalid or duplicate target ${file.target}`,
    );
    targets.add(target);
    const input = join(directory, framework, source.name, filename);
    check(
      (await realpath(input)) === input,
      `${label}: symlinked source ${path}`,
    );
    const text = (await readFile(input, 'utf8')).replace(/\r\n?/g, '\n');
    const content = text.endsWith('\n') ? text : `${text}\n`;
    if (framework === 'react')
      check(
        /^(['"])use client\1;/.test(content),
        `${label}: ${path} must start with 'use client';`,
      );
    checkImports(path, content, dependencies, label);
    hashes[filename] =
      `sha256-${createHash('sha256').update(content).digest('hex')}`;
    files.push(
      ordered({ ...file, content }, schemas.item.properties.files.items),
    );
  }

  const item = ordered(
    {
      ...source,
      ...(source.name === 'chart-theme' ? await loadTheme() : {}),
      ...(source.files ? { files } : {}),
      meta: {
        ...source.meta,
        framework,
        noirChart: {
          ...source.meta.noirChart,
          itemVersion: versions.get('@noir-ui/chart'),
          minPackageVersion:
            source.meta.noirChart?.minPackageVersion ??
            versions.get(`@noir-ui/chart-${framework}`),
          files: hashes,
        },
      },
      $schema: `${schemaUrl}-item.json`,
    },
    schemas.item,
  );
  schemas.validate('item', item, label);
  return item;
}

function validateGraph(items, framework) {
  const prefix = `${site}/r/${framework}/`;
  const graph = new Map();
  const targets = new Set();
  for (const item of items.values()) {
    const dependencies = (item.registryDependencies ?? []).map((url) => {
      const name = url.slice(prefix.length, -5);
      check(
        url === `${prefix}${name}.json` && items.has(name),
        `${framework}/${item.name}: invalid registry dependency ${url}`,
      );
      return name;
    });
    graph.set(item.name, [...new Set(dependencies)].sort());
    for (const { target } of item.files ?? []) {
      check(
        !targets.has(target),
        `${framework}: multiple items write ${target}`,
      );
      targets.add(target);
    }
  }

  const checked = new Set();
  function visit(name, path) {
    if (checked.has(name)) return;
    check(
      !path.includes(name),
      `${framework}: dependency cycle ${[...path, name].join(' -> ')}`,
    );
    for (const dependency of graph.get(name))
      visit(dependency, [...path, name]);
    checked.add(name);
  }
  for (const name of graph.keys()) visit(name, []);
  return graph;
}

export async function buildRegistry({
  fixtures = false,
  checkTypes = true,
  sourceDirectory,
  output = join(root, 'apps/web/public'),
} = {}) {
  const sources = fixtures ? 'registry/examples' : 'registry';
  const directory = sourceDirectory
    ? await realpath(sourceDirectory)
    : join(root, sources);
  const [schemas, versions] = await Promise.all([
    loadSchemas(),
    loadVersions(),
  ]);
  const data = new Map();
  for (const framework of frameworks) {
    const path = `${sources}/${framework}/registry.json`;
    const manifest = await readJson(
      join(directory, framework, 'registry.json'),
    );
    schemas.validate('registry', manifest, path);
    check(
      Array.isArray(manifest.items) &&
        !manifest.include &&
        !manifest.pagination,
      `${path}: expected a static item list`,
    );
    const items = new Map();
    for (const source of manifest.items) {
      check(!items.has(source.name), `${path}: duplicate item ${source.name}`);
      const item = await inlineItem(
        source,
        framework,
        sources,
        directory,
        versions,
        schemas,
      );
      items.set(item.name, item);
    }
    data.set(framework, {
      manifest,
      items,
      graph: validateGraph(items, framework),
    });
  }

  const react = data.get('react');
  const angular = data.get('angular');
  check(
    react.items.size === angular.items.size,
    'React and Angular must have the same item names',
  );
  for (const [name, dependencies] of react.graph) {
    check(angular.graph.has(name), `Angular registry is missing ${name}`);
    check(
      json(dependencies) === json(angular.graph.get(name)),
      `Registry dependency parity mismatch for ${name}`,
    );
    check(
      react.items.get(name).type === angular.items.get(name).type,
      `Registry type parity mismatch for ${name}`,
    );
  }

  const catalog = {
    $schema: `${schemaUrl}.json`,
    name: 'noir-chart',
    homepage: site,
    items: Array.from(
      react.items.values(),
      ({ name, type, title, description, categories, meta }) =>
        ordered(
          {
            name,
            type,
            title,
            description,
            categories,
            meta: {
              frameworks,
              urls: Object.fromEntries(
                frameworks.map((fw) => [fw, `${site}/r/${fw}/${name}.json`]),
              ),
              itemVersion: meta.noirChart.itemVersion,
            },
          },
          schemas.item,
        ),
    ),
  };
  schemas.validate('registry', catalog, 'catalog');

  if (checkTypes) {
    for (const [framework, { items, graph }] of data) {
      for (const [name, { files }] of items) {
        if (!files?.length) continue;
        const installed = new Set();
        function include(dependency) {
          if (installed.has(dependency)) return;
          installed.add(dependency);
          for (const child of graph.get(dependency)) include(child);
        }
        include(name);
        await typecheckItems(
          framework,
          name,
          [...installed].flatMap(
            (dependency) => items.get(dependency).files ?? [],
          ),
          join(directory, 'shared', `${name}.inputs.ts`),
        );
      }
    }
  }

  // No output changes until both registries and the catalog pass validation.
  await rm(join(output, 'r'), { force: true, recursive: true });
  await mkdir(join(output, 'schema'), { recursive: true });
  for (const [framework, { manifest, items }] of data) {
    const destination = join(output, 'r', framework);
    const published = ordered(
      {
        ...manifest,
        items: [...items.values()].map((item) => {
          const copy = { ...item };
          if (item.files)
            copy.files = item.files.map((file) => ({
              path: file.path,
              type: file.type,
              target: file.target,
            }));
          return copy;
        }),
      },
      schemas.registry,
    );
    schemas.validate('registry', published, `${framework} output manifest`);
    await mkdir(destination, { recursive: true });
    for (const [name, item] of items)
      await writeFile(join(destination, `${name}.json`), json(item));
    await writeFile(join(destination, 'registry.json'), json(published));
  }
  await writeFile(
    join(output, 'r/index.json'),
    json(ordered(catalog, schemas.registry)),
  );
  await writeFile(join(output, 'schema/noir-chart.json'), json(schemas.config));
  console.log(`Built ${react.items.size} registry items per framework.`);
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    await buildRegistry();
  } catch (error) {
    console.error(`Registry build failed: ${error.message}`);
    process.exitCode = 1;
  }
}
