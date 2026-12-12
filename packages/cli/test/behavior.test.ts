import { mkdir, readFile, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fileDecision, resolveTarget, WritePlan } from '../src/files.js';
import { installPlan } from '../src/install.js';
import { overlaps } from '../src/ranges.js';
import { Registry, validateItem } from '../src/registry.js';
import type { Item } from '../src/registry.js';
import { defaultRegistry } from '../src/shared.js';
import { themeCss } from '../src/styles.js';
import { context, put, reactConfig, temp } from './fixtures.js';

let root: string;
beforeEach(async () => {
  root = await temp('noir-behavior-');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function source(
  name: string,
  registryDependencies: string[] = [],
  framework = 'react',
) {
  return {
    name,
    type: 'registry:component',
    registryDependencies,
    meta: { framework },
  };
}

function canonical(name: string, framework = 'react') {
  return `${defaultRegistry}/${framework}/${name}.json`;
}

test('resolves file URLs and local paths in stable dependency order, de-duplicating by URL', async () => {
  await put(root, 'react/leaf.json', source('leaf'));
  await put(root, 'react/left.json', source('left', [canonical('leaf')]));
  await put(root, 'react/right.json', source('right', [canonical('leaf')]));
  await put(
    root,
    'parent.json',
    source('parent', [canonical('left'), canonical('right')]),
  );
  const registry = new Registry(
    context(root),
    'https://unused.example.test',
    pathToFileURL(root).href,
  );
  const result = await registry.resolve(
    ['./parent.json', join(root, 'react', 'right.json')],
    'react',
  );
  expect(result.map(({ item, dependency }) => [item.name, dependency])).toEqual(
    [
      ['leaf', true],
      ['left', true],
      ['right', false],
      ['parent', false],
    ],
  );
});

test('fails cycles with their path and refuses cross-framework items', async () => {
  await put(root, 'react/start.json', source('start', [canonical('end')]));
  await put(root, 'react/end.json', source('end', [canonical('start')]));
  await put(root, 'react/other.json', source('other', [], 'angular'));
  const registry = new Registry(context(root), pathToFileURL(root).href);
  await expect(registry.resolve(['start'], 'react')).rejects.toMatchObject({
    code: 4,
    message: expect.stringMatching(/cycle.*start.*end.*start/i),
  });
  await expect(registry.resolve(['other'], 'react')).rejects.toMatchObject({
    code: 2,
  });
});

test('rejects malformed item shapes', () => {
  const value = source('test');
  for (const invalid of [
    null,
    { ...value, files: [{}] },
    { ...value, meta: {} },
    { ...value, dependencies: null },
    { ...value, css: { bad: 42 } },
  ]) {
    expect(() => validateItem(invalid, 'fixture')).toThrow(
      'Invalid registry data',
    );
  }
});

test('ignores bare shadcn dependencies and rejects non-local plain HTTP', async () => {
  const warn = vi.fn();
  await put(root, 'react/start.json', source('start', ['avatar']));
  const registry = new Registry(
    context(root, { warn }),
    pathToFileURL(root).href,
  );
  expect(
    (await registry.resolve(['start'], 'react')).map(({ item }) => item.name),
  ).toEqual(['start']);
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('npx shadcn add avatar'),
  );
  await expect(
    registry.resolve(['http://registry.example.test/item.json'], 'react'),
  ).rejects.toMatchObject({ code: 4 });
});

test('rejects an invalid shadcn dependency before suggesting a command', async () => {
  const warn = vi.fn();
  await put(
    root,
    'react/start.json',
    source('start', ['avatar and invalid option']),
  );
  const registry = new Registry(
    context(root, { warn }),
    pathToFileURL(root).href,
  );
  await expect(registry.resolve(['start'], 'react')).rejects.toMatchObject({
    code: 4,
  });
  expect(warn).not.toHaveBeenCalled();
});

test('installs the stable caret dependency over a pinned prerelease', () => {
  const item = validateItem(
    { ...source('demo'), dependencies: ['chart@^1.2.0'] },
    'demo',
  );
  expect(
    installPlan(
      [item],
      { dependencies: { chart: '1.3.0-beta.2' } },
      'npm',
      () => {},
    ),
  ).toEqual([{ manager: 'npm', args: ['install', 'chart@^1.2.0'] }]);
  expect(overlaps('1.3.0-beta.10', '^1.3.0-beta.2')).toBe(true);
  expect(overlaps('1.3.0-beta.2', '^1.3.0-beta.10')).toBe(false);
  expect(overlaps('1.4.0-beta.1', '^1.3.0-beta.2')).toBe(false);
  expect(overlaps('1.3.0', '^1.3.0-beta.2')).toBe(true);
  expect(overlaps('1.3.0-beta.2', '^1.3.0-beta.2 || ^2.0.0')).toBe(true);
});

test('uses the highest package minimum and preserves intersecting or incompatible declared majors', () => {
  const a = validateItem(
    {
      ...source('a'),
      dependencies: [
        '@noir-ui/chart-core@^0.1.0',
        'large@^1.1.0',
        'small@^0.1.2',
        'range@^2.3.0',
      ],
      devDependencies: ['test@^1.0.0'],
    },
    'a',
  );
  const b = validateItem(
    {
      ...source('b'),
      dependencies: ['@noir-ui/chart-core@^0.2.0', 'test@^2.0.0'],
      devDependencies: ['dev-only@^3.0.0'],
    },
    'b',
  );
  const warn = vi.fn();
  expect(
    installPlan(
      [a, b],
      {
        dependencies: { large: '^2.0.0', small: '~0.1.0', range: '>=2.2.0 <3' },
      },
      'bun',
      warn,
    ),
  ).toEqual([
    {
      manager: 'bun',
      args: ['add', '@noir-ui/chart-core@^0.2.0', 'test@^2.0.0'],
    },
    { manager: 'bun', args: ['add', '-d', 'dev-only@^3.0.0'] },
  ]);
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining('large'),
  );
});

test('updates a disjoint range with the same major and rejects invalid install arguments', () => {
  const item = validateItem(
    {
      ...source('a'),
      dependencies: ['a@^0.2.0'],
      devDependencies: ['b@^2.0.0'],
    },
    'a',
  );
  expect(
    installPlan([item], { dependencies: { a: '^0.1.0' } }, 'npm', () => {}),
  ).toEqual([
    { manager: 'npm', args: ['install', 'a@^0.2.0'] },
    { manager: 'npm', args: ['install', '-D', 'b@^2.0.0'] },
  ]);
  for (const dependency of ['--ignore-scripts', 'a@^1.0.0 || "invalid"']) {
    expect(() =>
      installPlan(
        [{ ...item, dependencies: [dependency] }],
        {},
        'npm',
        () => {},
      ),
    ).toThrow('Invalid npm dependency');
  }
});

test('resolves component, hook and lib placeholders and rejects escaping targets', async () => {
  await expect(
    resolveTarget(root, reactConfig, '@components/charts/x.tsx'),
  ).resolves.toBe(join(root, 'src/components/charts/x.tsx'));
  await expect(
    resolveTarget(root, reactConfig, '@components/charts/x.tsx', 'custom'),
  ).resolves.toBe(join(root, 'custom/x.tsx'));
  await expect(resolveTarget(root, reactConfig, '@hooks/x.ts')).resolves.toBe(
    join(root, 'src/hooks/x.ts'),
  );
  await expect(resolveTarget(root, reactConfig, '@lib/x.ts')).resolves.toBe(
    join(root, 'src/lib/x.ts'),
  );
  for (const target of [
    '@ui/x.ts',
    '@components/../../x.ts',
    '@components//x.ts',
    '@hooks/..\\x.ts',
    '/x.ts',
  ]) {
    await expect(
      resolveTarget(root, reactConfig, target),
    ).rejects.toMatchObject({ code: 4 });
  }
  await expect(
    resolveTarget(root, reactConfig, '@components/charts/x.tsx', '../outside'),
  ).rejects.toMatchObject({ code: 4 });
});

test('rejects targets through symlinks leaving the project', async () => {
  const outside = await temp('noir-outside-');
  try {
    await mkdir(join(root, 'src'));
    await symlink(outside, join(root, 'src/components'), 'junction');
    await expect(
      resolveTarget(root, reactConfig, '@components/charts/x.tsx'),
    ).rejects.toMatchObject({ code: 4 });
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test.each([
  [undefined, 'x', false, 'created'],
  ['x\r\n', 'x\n', false, 'unchanged'],
  ['edited', 'x', true, 'overwritten'],
  ['edited', 'x', false, 'conflict'],
] as const)(
  'decides %s vs %s with overwrite=%s',
  (current, content, overwrite, result) => {
    expect(fileDecision(current, content, overwrite)).toBe(result);
  },
);

test.each(['n', 'y', 'a', 'q'])(
  'handles interactive file decision %s',
  async (answer) => {
    const one = await put(root, 'src/components/charts/one.tsx', 'local one');
    const two = await put(root, 'src/components/charts/two.tsx', 'local two');
    const ask = vi.fn().mockResolvedValue(answer);
    const plan = new WritePlan(context(root, { yes: false, ask }));
    const files = ['one', 'two'].map((name) => ({
      path: `${name}.tsx`,
      content: 'registry\r\n',
      type: 'registry:component',
      target: `@components/charts/${name}.tsx`,
    }));
    const items = [
      {
        item: validateItem({ ...source('demo'), files }, 'demo'),
        dependency: false,
      },
    ];
    if (answer === 'q') {
      await expect(plan.items(reactConfig, items)).rejects.toMatchObject({
        code: 130,
      });
      expect(await readFile(one, 'utf8')).toBe('local one');
      return;
    }
    await plan.items(reactConfig, items);
    expect(await readFile(one, 'utf8')).toBe('local one');
    await plan.write();
    expect(ask).toHaveBeenCalledTimes(answer === 'a' ? 1 : 2);
    expect(await readFile(two, 'utf8')).toBe(
      answer === 'n' ? 'local two' : 'registry\n',
    );
  },
);

const theme: Item = {
  ...validateItem(source('chart-theme'), 'theme'),
  cssVars: {
    light: { 'chart-1': 'red', 'chart-2': 'blue' },
    dark: { 'chart-1': 'black' },
    theme: { 'color-chart-1': 'var(--chart-1)' },
  },
  css: {
    '@media (prefers-reduced-motion: reduce)': {
      ':root': { '--chart-motion-duration': '0ms' },
    },
  },
};

test('keeps colliding CSS values, serializes nested rules and replaces the block idempotently', async () => {
  const warn = vi.fn();
  const ctx = context(root, { warn });
  const original = ':root { --chart-1: green; }\n/* --chart-2: yellow; */\n';
  const output = await themeCss(original, [theme], true, ctx);
  expect(output).toContain(original);
  expect(output).toContain('--chart-2: blue;');
  expect(output).not.toContain('--chart-1: red;');
  expect(output).toContain('--chart-1: black;');
  expect(output).toContain(
    '@theme inline {\n  --color-chart-1: var(--chart-1);\n}',
  );
  expect(output).toContain(
    '@media (prefers-reduced-motion: reduce) {\n  :root {',
  );
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('--chart-1'));
  expect(await themeCss(output, [theme], true, ctx)).toBe(output);
});

test('replaces global palette declarations while preserving chart overrides', async () => {
  const scope =
    '.chart-card { --chart-1: orange; }\n.dark .chart-card { --chart-1: cyan; }';
  const source = `@layer base { :root { --chart-1: green; } .dark, [data-theme="dark"] { --chart-1: grey } }\n${scope}\n`;
  const ctx = context(root, {
    yes: false,
    ask: vi.fn().mockResolvedValue('y'),
  });
  const output = await themeCss(source, [theme], false, ctx);
  expect(output).toContain(scope);
  expect(output).not.toMatch(/green|grey/);
  expect(output).toContain('--chart-1: red;');
  expect(output).toContain('--chart-1: black;');
});

test('keeps other installed CSS blocks and replaces each item independently', async () => {
  const ctx = context(root);
  const installed = await themeCss('', [theme], false, ctx);
  const badge = {
    ...validateItem(source('badge'), 'badge'),
    css: { '.badge': { color: 'blue' } },
  };
  const added = await themeCss(installed, [badge], false, ctx);
  expect(added.startsWith(installed)).toBe(true);
  expect(added).toContain('/* noir-chart:item:badge:start */');
  expect(await themeCss(added, [theme], false, ctx)).toBe(added);
  const updated = await themeCss(
    added,
    [{ ...badge, css: { '.badge': { color: 'purple' } } }],
    false,
    ctx,
  );
  expect(updated.startsWith(installed)).toBe(true);
  expect(updated).toContain('color: purple;');
  expect(updated).not.toContain('color: blue;');
});

test('keeps the default palette when the only local color is conditional', async () => {
  const conditional =
    '@media (prefers-contrast: more) { :root { --chart-1: lime; } }';
  const warn = vi.fn();
  const output = await themeCss(
    conditional,
    [theme],
    false,
    context(root, { warn }),
  );
  expect(output).toContain(conditional);
  expect(output).toContain('--chart-1: red;');
  expect(output.indexOf('--chart-1: red;')).toBeLessThan(
    output.indexOf(conditional),
  );
  expect(await themeCss(output, [theme], false, context(root))).toBe(output);
  expect(warn).not.toHaveBeenCalled();
});

test('keeps mixed selector branches when replacing or preserving a global color', async () => {
  const source = ':root, :host { --chart-1: green; color: inherit; }';
  const keep = await themeCss(source, [theme], false, context(root));
  expect(keep).toContain(source);
  expect(keep).not.toContain('--chart-1: red;');
  const ask = vi.fn().mockResolvedValue('y');
  const replace = await themeCss(
    source,
    [theme],
    false,
    context(root, { yes: false, ask }),
  );
  expect(replace).toContain(':root, :host {  color: inherit; }');
  expect(replace).toContain(':host { --chart-1: green; }');
  expect(replace).toContain('--chart-1: red;');
  expect(ask).toHaveBeenCalledOnce();
});

test.each(['appeared', 'changed'])(
  'preserves a destination that %s after planning',
  async (change) => {
    const relative = 'src/components/charts/chart.tsx';
    if (change === 'changed') await put(root, relative, 'approved original');
    const plan = new WritePlan(context(root), change === 'changed');
    const item = validateItem(
      {
        ...source('chart'),
        files: [
          {
            path: 'chart.tsx',
            target: '@components/charts/chart.tsx',
            type: 'registry:component',
            content: 'registry',
          },
        ],
      },
      'chart',
    );
    await plan.items(reactConfig, [{ item, dependency: false }]);
    const path = await put(root, relative, 'new local edit');
    await expect(plan.write()).rejects.toMatchObject({ code: 4 });
    expect(await readFile(path, 'utf8')).toBe('new local edit');
  },
);

test('replaces colliding values only after approval and omits Tailwind mappings for plain CSS', async () => {
  const source = ':root { color: white; --chart-1: green; padding: 0; }\n';
  const ask = vi.fn().mockResolvedValue('');
  const output = await themeCss(
    source,
    [theme],
    false,
    context(root, { yes: false, ask }),
  );
  expect(ask).toHaveBeenCalledOnce();
  expect(output).toContain('color: white;  padding: 0;');
  expect(output).toContain('--chart-1: red;');
  expect(output).toContain('.dark, [data-theme="dark"]');
  expect(output).not.toContain('green');
  expect(output).not.toContain('@theme');
});
