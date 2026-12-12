import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { chmod, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { once } from 'node:events';
import { basename, delimiter, join } from 'node:path';
import { applyPatch } from 'diff';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from 'vitest';
import { buildRegistry } from '../../../scripts/build-registry.mjs';
import { jsonc } from '../src/jsonc.js';
import {
  angularPackage,
  project,
  put,
  reactConfig,
  reactPackage,
  temp,
} from './fixtures.js';

test.each([false, true])(
  'rejects planned file and directory collisions with dry-run=%s',
  async (dryRun) => {
    await addProject();
    const item = JSON.parse(
      await readFile(join(publicDir, 'r/react/fixture-panel.json'), 'utf8'),
    );
    const file = item.files[0];
    const parent = '@components/charts/group';
    item.files.push(
      { ...file, target: parent },
      { ...file, target: parent + '/child.tsx' },
    );
    await put(root, 'collision.json', item);
    const result = await cli([
      'add',
      './collision.json',
      '--no-install',
      ...(dryRun ? ['--dry-run'] : []),
    ]);
    expect(result).toMatchObject({
      code: 4,
      stderr: expect.stringContaining('Conflicting file targets'),
    });
    await expect(stat(join(root, fixtureFile))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  },
);

test('inserts Tailwind source after a modified multiline import and finds a hoisted adapter', async () => {
  await put(root, 'package.json', { private: true, workspaces: ['apps/*'] });
  // The package manager has hoisted the adapter into the workspace root.
  await put(root, 'node_modules/@noir-ui/chart-react/package.json', {
    name: '@noir-ui/chart-react',
  });
  const app = join(root, 'apps/site');
  const css = await project(app, 'next-tailwind', {
    packageManager: 'npm@11.0.0',
  });
  const tailwind =
    '@import "tailwindcss"\n  source("../src;generated") layer(utilities) prefix(tw);';
  await put(
    app,
    css,
    `/* @import "tailwindcss"; */\n${tailwind}\nbody { margin: 0; }\n`,
  );
  const init = () => cli(['init', '--yes', '--no-install'], {}, [], app);
  expect((await init()).code).toBe(0);
  const output = await readFile(join(app, css), 'utf8');
  expect(output).toContain(
    `${tailwind}\n@source "../../../../node_modules/@noir-ui/chart-react";\nbody`,
  );
  expect(
    JSON.parse(await readFile(join(app, 'noir-chart.json'), 'utf8')).style
      .tailwind,
  ).toBe(true);
  expect((await init()).code).toBe(0);
  expect(await readFile(join(app, css), 'utf8')).toBe(output);
});

test('emits a unified patch that round-trips when the last context lines are blank', async () => {
  await addProject();
  const source = 'first\nbefore\n\n\n';
  const local = 'first\nafter\n\n\n';
  const item = JSON.parse(
    await readFile(join(publicDir, 'r/react/fixture-panel.json'), 'utf8'),
  );
  item.files[0].content = source;
  await put(root, 'version.json', item);
  await put(root, fixtureFile, local);
  const result = await cli(['diff', './version.json', '--check']);
  expect(result.code).toBe(10);
  const patch = result.stdout.slice(result.stdout.indexOf('--- registry'));
  expect(patch.endsWith(' \n \n')).toBe(true);
  expect(applyPatch(source, patch)).toBe(local);
});

const bin = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const fixtureFile = 'src/components/charts/fixture-panel.tsx';
const catalogPath = '/r/index.json';
const requests: { path: string; agent?: string }[] = [];
let intercept: ((path: string) => number | undefined) | undefined;
let server: Server;
let publicDir: string;
let root: string;
let base: string;

beforeAll(async () => {
  publicDir = await temp('noir-registry-');
  await buildRegistry({ fixtures: true, checkTypes: false, output: publicDir });
  server = createServer(async (req, res) => {
    const path = req.url ?? '';
    requests.push({ path, agent: req.headers['user-agent'] });
    const status = intercept?.(path);
    if (status) {
      res.writeHead(status).end();
      return;
    }
    // init requests the production theme name; the test server answers with the synthetic payload.
    const fixture = path.replace(/\/chart-theme\.json$/, '/fixture-theme.json');
    try {
      const data = await readFile(join(publicDir, fixture));
      res
        .writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Fixture HTTP server has no address.');
  base = `http://127.0.0.1:${address.port}/r`;
});

afterAll(async () => {
  if (server) await new Promise<void>((done) => server.close(() => done()));
  await rm(publicDir, { force: true, recursive: true });
});
beforeEach(async () => {
  root = await temp('noir-cli-project-');
  requests.length = 0;
  intercept = undefined;
});
afterEach(async () => {
  await rm(root, { force: true, recursive: true });
});

function cli(
  args: string[],
  env: NodeJS.ProcessEnv = {},
  nodeArgs: string[] = [],
  cwd = root,
) {
  return new Promise<{
    code: number | string | null | undefined;
    stdout: string;
    stderr: string;
  }>((done) => {
    execFile(
      process.execPath,
      [...nodeArgs, bin, ...args, '--cwd', cwd],
      {
        env: {
          ...process.env,
          NOIR_CHART_REGISTRY_URL: base,
          NO_COLOR: '1',
          DEBUG: '',
          ...env,
        },
        timeout: 15_000,
      },
      (error, stdout, stderr) =>
        done({ code: error ? error.code : 0, stdout, stderr }),
    );
  });
}

async function addProject() {
  await project(root, 'vite');
  await put(root, 'noir-chart.json', {
    ...reactConfig,
    registry: 'https://unused.example.test/r',
  });
}

test.each(['css', 'angular.json'])(
  'preserves edits to %s made while the palette prompt is open',
  async (target) => {
    const css = await project(root, 'angular');
    const cssSource = ':root { --chart-1: green; }\n';
    await put(root, css, cssSource);
    const edited = target === 'css' ? css : target;
    const original = await readFile(join(root, edited), 'utf8');
    const addition =
      target === 'css'
        ? '/* live stylesheet edit */\n'
        : '// live workspace edit\n';
    const tty = await put(
      root,
      'tty.mjs',
      'process.stdin.isTTY = process.stdout.isTTY = true;',
    );
    const child = spawn(
      process.execPath,
      [
        '--import',
        pathToFileURL(tty).href,
        bin,
        'init',
        '--no-install',
        '--cwd',
        root,
      ],
      {
        env: {
          ...process.env,
          NOIR_CHART_REGISTRY_URL: base,
          NO_COLOR: '1',
          DEBUG: '',
        },
        timeout: 7_000,
      },
    );
    const exit = once(child, 'close');
    // Keep streams drained and only answer once the CLI's own prompt is visible.
    child.stdout.resume();
    let stderr = '';
    let answeredConfig = false;
    let answeredPalette = false;
    try {
      for await (const chunk of child.stderr.setEncoding('utf8')) {
        stderr += chunk;
        if (!answeredConfig && stderr.includes('Use angular,')) {
          answeredConfig = true;
          child.stdin.write('y\n');
        }
        if (
          !answeredPalette &&
          stderr.includes('Replace existing global chart colors')
        ) {
          answeredPalette = true;
          await put(root, edited, original + addition);
          child.stdin.write('y\n');
        }
      }
      expect(await exit).toEqual([4, null]);
      expect(stderr).toContain(
        `File target changed during install: ${edited}.`,
      );
      expect(await readFile(join(root, edited), 'utf8')).toBe(
        original + addition,
      );
      await expect(stat(join(root, 'noir-chart.json'))).rejects.toMatchObject({
        code: 'ENOENT',
      });
    } finally {
      if (child.exitCode === null) child.kill();
    }
  },
  10_000,
);

test.each(['/* keep this comment */ ', '  '])(
  'initializes twice when a conditional begins after %j',
  async (prefix) => {
    const css = await project(root, 'next');
    const file = await put(
      root,
      css,
      `${prefix}@media (prefers-contrast: more) { :root { --chart-1: lime; } }\n`,
    );
    const init = () => cli(['init', '--yes', '--no-install']);
    expect((await init()).code).toBe(0);
    const installed = await readFile(file, 'utf8');
    expect(installed).toMatch(
      /^\/\* noir-chart:item:fixture-theme:start \*\/$/m,
    );
    expect(installed).toMatch(/^\/\* noir-chart:item:fixture-theme:end \*\/$/m);
    expect((await init()).code).toBe(0);
    expect(await readFile(file, 'utf8')).toBe(installed);
  },
);

test('removes a resolved item’s managed CSS block when its revision drops styles', async () => {
  await addProject();
  const item = (name: string, css?: object) => ({
    name,
    type: 'registry:component',
    meta: { framework: 'react' },
    css,
  });
  await put(
    root,
    'theme.json',
    item('chart-theme', { ':root': { '--chart-1': 'red' } }),
  );
  await put(root, 'badge.json', item('badge', { '.badge': { color: 'blue' } }));
  const css = join(root, reactConfig.style.css);
  expect(
    (await cli(['add', './theme.json', './badge.json', '--no-install'])).code,
  ).toBe(0);
  expect(await readFile(css, 'utf8')).toContain(
    '/* noir-chart:item:badge:start */',
  );
  await put(root, 'badge.json', item('badge'));
  expect((await cli(['add', './badge.json', '--no-install'])).code).toBe(0);
  const updated = await readFile(css, 'utf8');
  expect(updated).not.toContain('noir-chart:item:badge');
  expect(updated).not.toContain('color: blue');
  expect(updated).toContain('/* noir-chart:theme:start */');
  expect(updated).toContain('--chart-1: red;');
});

test('uses hoisted adapter paths for pnpm YAML and npm Angular styles', async () => {
  const react = join(root, 'apps/react');
  await put(
    root,
    'pnpm-workspace.yaml',
    'packages: [apps/*]\nnodeLinker: "hoisted" # workspace linker\n',
  );
  const css = await project(react, 'next-tailwind', {
    packageManager: 'pnpm@10.34.10',
  });
  expect(
    (await cli(['init', '--yes', '--no-install'], {}, [], react)).code,
  ).toBe(0);
  expect(await readFile(join(react, css), 'utf8')).toContain(
    '@source "../../../../node_modules/@noir-ui/chart-react";',
  );

  const angular = join(root, 'apps/angular');
  await put(root, 'package.json', { private: true, workspaces: ['apps/*'] });
  await project(angular, 'angular', {
    ...angularPackage,
    packageManager: 'npm@11.0.0',
  });
  await put(
    root,
    'node_modules/@noir-ui/chart-angular/styles.css',
    '/* hoisted */',
  );
  expect(
    (await cli(['init', '--yes', '--no-install'], {}, [], angular)).code,
  ).toBe(0);
  const config = await readFile(join(angular, 'angular.json'), 'utf8');
  expect(config).toContain(
    '../../node_modules/@noir-ui/chart-angular/styles.css',
  );
});

test('initializes an Angular JSONC workspace and preserves its comments and trailing commas', async () => {
  await project(root, 'angular');
  const source = `{
  // keep the fake "styles": ["unrelated.css"] here
  "projects": { "demo": { "projectType": "application", "targets": { "build": { "options": {
    "styles": [
      /* user global stylesheet */
      "src/styles.scss", // keep trailing comma
    ],
    "outputPath": "dist/demo",
  } } } } },
}\n`;
  const file = await put(root, 'angular.json', source);
  const init = () => cli(['init', '--yes', '--no-install']);
  expect((await init()).code).toBe(0);
  const result = await readFile(file, 'utf8');
  expect(
    result.replace(
      '\n      "node_modules/@noir-ui/chart-angular/styles.css",',
      '',
    ),
  ).toBe(source);
  expect(jsonc(result)).toMatchObject({
    projects: {
      demo: {
        targets: {
          build: {
            options: {
              styles: [
                'node_modules/@noir-ui/chart-angular/styles.css',
                'src/styles.scss',
              ],
            },
          },
        },
      },
    },
  });
  expect((await init()).code).toBe(0);
  expect(await readFile(file, 'utf8')).toBe(result);
});

test('installs dependencies at --path when their default destination is unusable', async () => {
  await addProject();
  const blocked = await put(root, 'src/components', 'local file');
  const result = await cli([
    'add',
    'fixture-panel',
    '--path',
    'src/alternate',
    '--no-install',
  ]);
  expect(result.code).toBe(0);
  expect(
    await readFile(join(root, 'src/alternate/fixture-label.tsx'), 'utf8'),
  ).toContain('fixtureLabel');
  expect(await readFile(blocked, 'utf8')).toBe('local file');
});

test('builds deterministic inlined items with hashes and fileless catalog and manifest entries', async () => {
  const itemPath = 'r/react/fixture-panel.json';
  const first = await readFile(join(publicDir, itemPath), 'utf8');
  const item = JSON.parse(first);
  const { content, target } = item.files[0];
  expect(target).toBe('@components/charts/fixture-panel.tsx');
  expect(content.endsWith('\n')).toBe(true);
  expect(item.meta.noirChart.files[basename(target)]).toBe(
    `sha256-${createHash('sha256').update(content).digest('hex')}`,
  );
  const manifest = JSON.parse(
    await readFile(join(publicDir, 'r/react/registry.json'), 'utf8'),
  );
  expect(
    manifest.items.find(
      (entry: { name: string }) => entry.name === 'fixture-panel',
    ).files[0],
  ).not.toHaveProperty('content');
  const catalog = JSON.parse(
    await readFile(join(publicDir, catalogPath), 'utf8'),
  );
  expect(catalog.items).toHaveLength(3);
  expect(
    catalog.items.every((entry: object) => !Object.hasOwn(entry, 'files')),
  ).toBe(true);
  await buildRegistry({ fixtures: true, checkTypes: false, output: publicDir });
  expect(await readFile(join(publicDir, itemPath), 'utf8')).toBe(first);
  expect(
    await readFile(join(publicDir, 'schema/noir-chart.json'), 'utf8'),
  ).toContain('noir-chart project configuration');
});

test.each([
  ['next-tailwind', 'pnpm-lock.yaml', 'pnpm', 'react', true],
  ['next', 'package-lock.json', 'npm', 'react', false],
  ['angular', 'yarn.lock', 'yarn', 'angular', false],
  ['angular-tailwind', 'bun.lock', 'bun', 'angular', true],
] as const)(
  'initializes %s with %s, then installs the HTTP fixture graph',
  async (kind, lock, manager, framework, tailwind) => {
    const css = await project(root, kind);
    await put(root, lock, '');
    const result = await cli(['init', '--yes', '--no-install']);
    expect(result).toMatchObject({
      code: 0,
      stdout: expect.stringContaining(
        `Install command: ${manager} ${manager === 'npm' ? 'install' : 'add'}`,
      ),
    });
    const config = await readFile(join(root, 'noir-chart.json'), 'utf8');
    expect(JSON.parse(config)).toMatchObject({
      framework,
      packageManager: manager,
      style: { css, tailwind },
    });
    const styles = await readFile(join(root, css), 'utf8');
    expect(styles).toContain('/* noir-chart:item:fixture-theme:start */');
    expect(styles.includes('@theme inline')).toBe(tailwind);
    if (tailwind) {
      expect(styles).toContain(
        `@import "tailwindcss";\n@source "${framework === 'react' ? '../../' : '../'}node_modules/@noir-ui/chart-${framework}";`,
      );
    } else if (framework === 'react') {
      expect(result.stdout).toContain(
        "import '@noir-ui/chart-react/styles.css'",
      );
    } else {
      const angular = JSON.parse(
        await readFile(join(root, 'angular.json'), 'utf8'),
      );
      expect(angular.projects.demo.architect.build.options.styles).toEqual([
        'node_modules/@noir-ui/chart-angular/styles.css',
        'src/styles.scss',
      ]);
    }
    const target =
      framework === 'react'
        ? fixtureFile
        : 'src/app/components/charts/fixture-panel.ts';
    expect(
      (await cli(['add', 'fixture-panel', 'fixture-label', '--no-install']))
        .code,
    ).toBe(0);
    expect(await readFile(join(root, target), 'utf8')).toContain(
      'fixture-label',
    );
    expect(
      requests.filter(({ path }) => path.endsWith('/fixture-label.json')),
    ).toHaveLength(1);
    expect(
      requests.find(({ path }) => path.endsWith('/fixture-panel.json'))?.agent,
    ).toMatch(/^noir-chart-cli\/\d/);
    expect((await cli(['init', '--yes', '--no-install'])).code).toBe(0);
    expect(await readFile(join(root, 'noir-chart.json'), 'utf8')).toBe(config);
    expect(await readFile(join(root, css), 'utf8')).toBe(styles);
  },
);

test('supports list without a project, raw JSON and explicit framework filtering', async () => {
  const result = await cli(['list', '--json', '--framework', 'angular']);
  expect(result.code).toBe(0);
  const catalog = JSON.parse(
    await readFile(join(publicDir, catalogPath), 'utf8'),
  );
  expect(JSON.parse(result.stdout)).toEqual(catalog.items);
  expect((await cli(['list'])).stdout).toContain(
    'fixture-panel  Fixture panel  [react, angular]',
  );
});

test('previews init and custom-path add without mutation, then installs sibling dependencies there', async () => {
  const css = await project(root, 'next-tailwind');
  const initial = await readFile(join(root, css), 'utf8');
  expect((await cli(['init', '--dry-run'])).stdout).toContain(
    'Install command:',
  );
  await expect(stat(join(root, 'noir-chart.json'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
  expect(await readFile(join(root, css), 'utf8')).toBe(initial);
  expect((await cli(['init', '--no-install'])).code).toBe(0);
  await put(
    root,
    'src/components/charts/fixture-label.tsx',
    'already at the default location',
  );
  const preview = await cli([
    'add',
    'fixture-panel',
    '--path',
    'src/plots',
    '--dry-run',
  ]);
  expect(preview).toMatchObject({
    code: 0,
    stdout: expect.stringContaining('src/plots/fixture-label.tsx'),
    stderr: expect.stringContaining('already exists'),
  });
  await expect(stat(join(root, 'src/plots'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
  expect(
    (
      await cli([
        'add',
        'fixture-panel',
        '--path',
        'src/plots',
        '--no-install',
        '--framework',
        'react',
      ])
    ).code,
  ).toBe(0);
  expect(
    await readFile(join(root, 'src/plots/fixture-panel.tsx'), 'utf8'),
  ).toContain("from './fixture-label'");
  expect(
    await readFile(join(root, 'src/plots/fixture-label.tsx'), 'utf8'),
  ).toContain('Synthetic');
});

test('skips conflicts with status 5, reports unified diffs, and overwrites on request', async () => {
  await addProject();
  const local = await put(root, fixtureFile, '// local edit\n');
  const skip = await cli(['add', 'fixture-panel', '--yes', '--no-install']);
  expect(skip).toMatchObject({
    code: 5,
    stdout: expect.stringContaining(`Skipped: ${fixtureFile}`),
  });
  expect(await readFile(local, 'utf8')).toBe('// local edit\n');
  const diff = await cli(['diff', '--check']);
  expect(diff).toMatchObject({
    code: 10,
    stdout: expect.stringContaining('--- registry\n+++ local\n'),
  });
  expect(diff.stdout).toContain('+// local edit');
  expect((await cli(['diff', 'fixture-panel'])).code).toBe(0);
  expect(
    (
      await cli([
        'add',
        'fixture-panel',
        '--yes',
        '--no-install',
        '--overwrite',
      ])
    ).code,
  ).toBe(0);
  expect((await cli(['diff', '--check'])).code).toBe(0);
  expect((await stat(local)).mode & 0o777).toBe(0o644);
});

test('uses the config base if no env override is set and reads direct URL, disk and file base arguments', async () => {
  await addProject();
  await put(root, 'noir-chart.json', { ...reactConfig, registry: base });
  expect(
    (await cli(['list', '--json'], { NOIR_CHART_REGISTRY_URL: undefined }))
      .code,
  ).toBe(0);
  const bytes = await readFile(
    join(publicDir, 'r/react/fixture-panel.json'),
    'utf8',
  );
  await put(root, 'download.json', bytes);
  expect((await cli(['add', './download.json', '--no-install'])).code).toBe(0);
  expect(
    (await cli(['add', `${base}/react/fixture-panel.json`, '--no-install']))
      .code,
  ).toBe(0);
  expect(
    (
      await cli(['add', 'fixture-panel', '--no-install'], {
        NOIR_CHART_REGISTRY_URL: pathToFileURL(join(publicDir, 'r')).href,
      })
    ).code,
  ).toBe(0);
  expect(
    (await cli(['add', `${base}/angular/fixture-panel.json`, '--no-install']))
      .code,
  ).toBe(2);
});

test('returns status 2 or 3 for usage and project errors', async () => {
  expect((await cli(['add'])).code).toBe(2);
  expect((await cli(['init', '--typo'])).stderr).toContain('Usage:');
  expect((await cli(['init'])).code).toBe(3);
  await project(root, 'vite');
  const missing = await cli(['add', 'fixture-panel']);
  expect(missing).toMatchObject({
    code: 3,
    stderr: expect.stringContaining('noir-chart init'),
  });
  await put(root, 'noir-chart.json', {
    ...reactConfig,
    style: { tailwind: true, css: 'does-not-exist.css' },
  });
  expect((await cli(['add', 'fixture-panel', '--no-install'])).code).toBe(3);
  await expect(stat(join(root, fixtureFile))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

test('returns status 4 without retrying 404 and prevents writes from a malformed graph', async () => {
  await addProject();
  expect((await cli(['add', 'missing'])).code).toBe(4);
  expect(
    requests.filter(({ path }) => path.endsWith('/missing.json')),
  ).toHaveLength(1);
  const item = JSON.parse(
    await readFile(join(publicDir, 'r/react/fixture-panel.json'), 'utf8'),
  );
  item.files[0].target = '@components/../../escape.tsx';
  await put(root, 'unsafe.json', item);
  expect((await cli(['add', './unsafe.json', '--no-install'])).code).toBe(4);
  await expect(stat(join(root, 'src/components'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

test('retries transient failures using the cached graph within the run', async () => {
  await addProject();
  let tries = 0;
  intercept = (path) =>
    path.endsWith('/fixture-label.json') && ++tries < 3 ? 503 : undefined;
  expect(
    (await cli(['add', 'fixture-panel', 'fixture-label', '--no-install'])).code,
  ).toBe(0);
  expect(tries).toBe(3);
});

test('keeps written files and returns status 6 when the package manager fails', async () => {
  await project(root, 'vite', { packageManager: 'npm@11.0.0' });
  await put(root, 'noir-chart.json', reactConfig);
  const item = JSON.parse(
    await readFile(join(publicDir, 'r/react/fixture-panel.json'), 'utf8'),
  );
  item.dependencies = ['demo@^1.0.0'];
  await put(root, 'install.json', item);
  const shim = await put(
    root,
    'bin/npm',
    '#!/bin/sh\nprintf "%s\\n" "$@"\nexit 1\n',
  );
  await chmod(shim, 0o755);
  const result = await cli(['add', './install.json'], {
    PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}`,
  });
  expect(result).toMatchObject({
    code: 6,
    stdout: expect.stringContaining('install\ndemo@^1.0.0'),
    stderr: expect.stringContaining('Retry with: npm install demo@^1.0.0'),
  });
  expect(await readFile(join(root, fixtureFile), 'utf8')).toContain(
    'fixture-label',
  );
});

test('reports status 7 before registry access for unsupported frameworks and Node versions', async () => {
  await project(root, 'next', {
    dependencies: { ...reactPackage.dependencies, react: '^18.0.0' },
  });
  expect((await cli(['init', '--yes'])).code).toBe(7);
  const preload = await put(
    root,
    'node-version.mjs',
    'Object.defineProperty(process.versions, "node", { value: "18.20.0" });',
  );
  const unsupported = await cli(['init'], {}, ['--import', preload]);
  expect(unsupported).toMatchObject({
    code: 7,
    stderr: expect.stringContaining('Node.js 20'),
  });
  expect(requests).toHaveLength(0);
});

test('returns 1 for unexpected errors and only shows a stack in debug mode', async () => {
  await mkdir(join(root, 'package.json'));
  const normal = await cli(['init']);
  const debug = await cli(['init'], { DEBUG: 'noir-chart' });
  expect(normal.code).toBe(1);
  expect(debug.code).toBe(1);
  expect(normal.stderr).not.toMatch(/\n\s+at /);
  expect(debug.stderr).toMatch(/\n\s+at /);
});

test('returns 130 on SIGINT while waiting for the registry', async () => {
  await addProject();
  intercept = () => 503;
  const request = once(server, 'request');
  const child = spawn(
    process.execPath,
    [bin, 'add', 'fixture-panel', '--cwd', root, '--yes'],
    {
      env: { ...process.env, NOIR_CHART_REGISTRY_URL: base },
      stdio: 'ignore',
    },
  );
  const exited = once(child, 'exit');
  await request;
  child.kill('SIGINT');
  await expect(exited).resolves.toEqual([130, null]);
});
