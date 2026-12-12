import { cp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { buildRegistry, loadTheme } from '../../../scripts/build-registry.mjs';
import { put, temp } from './fixtures.js';

const fixtures = fileURLToPath(
  new URL('../../../registry/examples', import.meta.url),
);
const c3Path = fileURLToPath(
  new URL('../../../docs/design/chart-theme.tokens.json', import.meta.url),
);
const frameworks = ['react', 'angular'];
let root: string;
let output: string;

beforeEach(async () => {
  root = await temp('noir-registry-check-');
  await cp(fixtures, root, { recursive: true });
  output = join(root, 'built');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test('accepts React union branches that together match the shared input contract', async () => {
  const react = 'react/fixture-panel/fixture-panel.tsx';
  const angular = 'angular/fixture-panel/fixture-panel.ts';
  await put(
    root,
    'shared/fixture-panel.inputs.ts',
    'export interface Inputs { kind: "line" | "bar" }',
  );
  await put(
    root,
    react,
    `'use client';\nexport function FixturePanel({ kind }: {kind: 'line'} | {kind: 'bar'}) { return <span>{kind}</span>; }\n`,
  );
  const source = await readFile(join(root, angular), 'utf8');
  await put(
    root,
    angular,
    source
      .replace(
        "input.required<string>({ alias: 'caption' })",
        "input.required<'line' | 'bar'>({ alias: 'kind' })",
      )
      .replace(' [attr.data-emphasis]="emphasized()"', '')
      .replace(/.*readonly emphasized.*\n/, ''),
  );
  await expect(
    buildRegistry({ fixtures: true, sourceDirectory: root, output }),
  ).resolves.toBeUndefined();
}, 30_000);

test('publishes the C3 cssVars and css payload verbatim, including the tooltip mapping', async () => {
  const c3 = JSON.parse(await readFile(c3Path, 'utf8'));
  for (const framework of frameworks) {
    const path = `${framework}/registry.json`;
    const manifest = JSON.parse(await readFile(join(root, path), 'utf8'));
    manifest.items = [{ ...manifest.items[0], name: 'chart-theme' }];
    await put(root, path, manifest);
  }
  await buildRegistry({ fixtures: true, sourceDirectory: root, output });
  expect(c3.cssVars.theme['color-chart-tooltip']).toBe(
    'var(--chart-tooltip-bg)',
  );
  for (const framework of frameworks) {
    const theme = JSON.parse(
      await readFile(join(output, `r/${framework}/chart-theme.json`), 'utf8'),
    );
    expect(theme.cssVars).toEqual(c3.cssVars);
    expect(theme.css).toEqual(c3.css);
  }
  expect(await loadTheme(c3Path)).toEqual({ cssVars: c3.cssVars, css: c3.css });
  delete c3.cssVars.theme['color-chart-tooltip'];
  const invalid = await put(root, 'invalid-theme.json', c3);
  await expect(loadTheme(invalid)).rejects.toThrow(
    'missing Tailwind mapping color-chart-tooltip',
  );
});

test('rejects an undeclared sibling import even when both manifests omit the same dependency', async () => {
  for (const framework of frameworks) {
    const path = `${framework}/registry.json`;
    const manifest = JSON.parse(await readFile(join(root, path), 'utf8'));
    delete manifest.items.find(
      (item: { name: string }) => item.name === 'fixture-panel',
    ).registryDependencies;
    await put(root, path, manifest);
  }
  await expect(
    buildRegistry({ fixtures: true, sourceDirectory: root, output }),
  ).rejects.toThrow(
    /react\/fixture-panel:.*Cannot find module '\.\/fixture-label'/s,
  );
}, 30_000);

test('rejects Angular bindings that differ from the shared React and Angular contract', async () => {
  const path = 'angular/fixture-panel/fixture-panel.ts';
  const source = await readFile(join(root, path), 'utf8');
  await put(
    root,
    path,
    source.replace('input.required<string>', 'input.required<number>'),
  );
  await expect(
    buildRegistry({ fixtures: true, sourceDirectory: root, output }),
  ).rejects.toThrow(
    'angular/fixture-panel: Public input caption expected required string, got required number.',
  );
}, 30_000);

test.each([
  [
    'branch-specific required props',
    '({ caption }: ({ caption: string; emphasis?: boolean } & ({ first: number } | { second: number })))',
    'Public input first expected absent, got required number.',
  ],
  [
    'nested any',
    '({ caption }: { caption: string; emphasis?: any[] })',
    'Public input emphasis expected optional boolean | undefined, got optional any[] | undefined.',
  ],
])(
  'rejects React %s against the shared input contract',
  async (name, signature, expected) => {
    const path = 'react/fixture-panel/fixture-panel.tsx';
    await put(
      root,
      path,
      `'use client';\nexport function FixturePanel${signature} { return <span>{caption}</span>; }\n`,
    );
    if (name === 'nested any') {
      await put(
        root,
        'shared/fixture-panel.inputs.ts',
        'export interface Inputs { caption: string; emphasis?: string[] }',
      );
      expected = expected.replace('optional boolean', 'optional string[]');
    }
    await expect(
      buildRegistry({ fixtures: true, sourceDirectory: root, output }),
    ).rejects.toThrow(`react/fixture-panel: ${expected}`);
  },
  30_000,
);
