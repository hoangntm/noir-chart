import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ts from 'typescript';
import {
  detectConfig,
  detectFramework,
  detectManager,
  readConfig,
  readPackage,
  requireSupportedFramework,
  resolveAdapterDirectory,
  resolveAlias,
} from '../src/project.js';
import {
  angularPackage,
  context,
  project,
  put,
  reactConfig,
  reactPackage,
  temp,
} from './fixtures.js';

let root: string;
beforeEach(async () => {
  root = await temp('noir-detect-');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test('resolves child paths from their own config while honoring an explicit inherited baseUrl', async () => {
  const app = join(root, 'apps/site');
  const child = {
    extends: '../../tsconfig.base.json',
    compilerOptions: { paths: { '@/*': ['./src/*'] } },
  };
  await put(app, 'tsconfig.json', child);
  await put(root, 'tsconfig.base.json', {
    compilerOptions: { paths: { '@/*': ['./shared/*'] } },
  });
  await expect(resolveAlias(app, '@/components')).resolves.toBe(
    'src/components',
  );
  await put(root, 'tsconfig.base.json', {
    compilerOptions: {
      baseUrl: './apps/site/frontend',
      paths: { '@/*': ['./shared/*'] },
    },
  });
  await expect(resolveAlias(app, '@/components')).resolves.toBe(
    'frontend/src/components',
  );
});

test('falls back to the workspace directory for a hoisted install and the app for isolated pnpm', async () => {
  const app = join(root, 'apps/site');
  await put(root, 'pnpm-workspace.yaml', 'packages: [apps/*]');
  await project(app, 'next-tailwind');
  const relative = 'node_modules/@noir-ui/chart-react';
  await expect(resolveAdapterDirectory(app, 'react', 'npm')).resolves.toBe(
    join(root, relative),
  );
  await expect(resolveAdapterDirectory(app, 'react', 'pnpm')).resolves.toBe(
    join(app, relative),
  );
  await put(root, '.npmrc', 'node-linker=hoisted\n');
  await expect(resolveAdapterDirectory(app, 'react', 'pnpm')).resolves.toBe(
    join(root, relative),
  );
});

test('inherits baseUrl through scoped package configs, exports and tsconfig metadata', async () => {
  const app = join(root, 'apps/site');
  await put(app, 'tsconfig.json', {
    extends: ['@fixture/base', '@fixture/config/react'],
    compilerOptions: { paths: { '@/*': ['./src/*'] } },
  });
  await put(app, 'node_modules/@fixture/base/package.json', {
    tsconfig: './shared.json',
  });
  await put(app, 'node_modules/@fixture/base/shared.json', {
    compilerOptions: { baseUrl: '../../../frontend' },
  });
  await put(app, 'node_modules/@fixture/config/package.json', {
    exports: { './react': './configs/react.json' },
  });
  await put(app, 'node_modules/@fixture/config/configs/react.json', {
    compilerOptions: { paths: { 'else/*': ['./different/*'] } },
  });
  await expect(resolveAlias(app, '@/components')).resolves.toBe(
    'frontend/src/components',
  );
  await put(app, 'node_modules/@fixture/config/configs/react.json', {
    compilerOptions: { baseUrl: '../../../../site', paths: {} },
  });
  await expect(resolveAlias(app, '@/components')).resolves.toBe(
    'site/src/components',
  );
});

test('expands inherited configDir using the application tsconfig directory', async () => {
  const app = join(root, 'apps/site');
  const appConfig = await put(app, 'tsconfig.json', {
    extends: '@fixture/base',
  });
  await put(root, 'node_modules/@fixture/base/package.json', {
    tsconfig: './base.json',
  });
  await put(root, 'node_modules/@fixture/base/base.json', {
    compilerOptions: {
      baseUrl: '${configDir}',
      paths: { '@/*': ['./src/*'], '#/*': ['${configDir}/frontend/*'] },
    },
  });
  const parsed = ts.getParsedCommandLineOfConfigFile(
    appConfig,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  expect(parsed?.options.baseUrl).toBe(app);
  expect(parsed?.options.paths?.['#/*']).toEqual([`${app}/frontend/*`]);
  await expect(resolveAlias(app, '@/components')).resolves.toBe(
    'src/components',
  );
  await expect(resolveAlias(app, '#/components')).resolves.toBe(
    'frontend/components',
  );
});

describe('project detection', () => {
  test.each([
    ['next-tailwind', 'react', true],
    ['next', 'react', false],
    ['vite', 'react', false],
    ['angular-tailwind', 'angular', true],
    ['angular', 'angular', false],
  ] as const)('detects %s', async (kind, framework, tailwind) => {
    const css = await project(root, kind);
    const pkg = await readPackage(root);
    const ctx = context(root);
    await expect(detectFramework(ctx, pkg)).resolves.toBe(framework);
    await expect(detectConfig(ctx, pkg, framework)).resolves.toMatchObject({
      framework,
      style: { css, tailwind },
      paths: {
        components:
          framework === 'angular' ? 'src/app/components' : 'src/components',
      },
    });
  });

  test('uses shadcn CSS and the most specific inherited tsconfig alias', async () => {
    await project(root, 'vite');
    await put(root, 'components.json', {
      tailwind: { css: 'src/site.css' },
      aliases: { components: '@/ui/kit', lib: '@/lib' },
    });
    await put(root, 'src/site.css', '/* user CSS */');
    await put(
      root,
      'tsconfig.json',
      '{ // paths are defined in the base config\n "extends": "./tsconfig.base",\n}',
    );
    await put(root, 'tsconfig.base.json', {
      compilerOptions: {
        paths: { '@/*': ['./src/*'], '@/ui/*': ['./custom/*'] },
      },
    });
    await expect(
      detectConfig(context(root), reactPackage, 'react'),
    ).resolves.toMatchObject({
      style: { css: 'src/site.css' },
      paths: { components: 'custom/kit', lib: 'src/lib', hooks: 'src/hooks' },
    });
  });

  test('uses nearest ancestor lockfile and respects the workspace boundary', async () => {
    await put(root, 'bun.lock', '');
    await put(root, 'workspace/pnpm-workspace.yaml', 'packages: [apps/*]');
    const app = join(root, 'workspace/apps/site');
    await project(app, 'next-tailwind');
    await expect(detectManager(app, reactPackage, 'npm/11.1.0')).resolves.toBe(
      'npm',
    );
    await put(root, 'workspace/pnpm-lock.yaml', '');
    await expect(detectManager(app, reactPackage, 'npm/11.1.0')).resolves.toBe(
      'pnpm',
    );
    await put(app, 'yarn.lock', '');
    await expect(detectManager(app, reactPackage)).resolves.toBe('yarn');
    await expect(
      detectManager(app, { packageManager: 'bun@1.2.0' }),
    ).resolves.toBe('bun');
    await expect(
      detectFramework(context(join(root, 'workspace')), {}),
    ).rejects.toThrow('--cwd');
  });

  test('uses lockfile priority, then user agent, then npm', async () => {
    await expect(detectManager(root, {}, '')).resolves.toBe('npm');
    await expect(detectManager(root, {}, 'yarn/4.0.0 npm/?')).resolves.toBe(
      'yarn',
    );
    await put(root, 'package-lock.json', '{}');
    await put(root, 'yarn.lock', '');
    await put(root, 'bun.lockb', '');
    await expect(detectManager(root, {})).resolves.toBe('bun');
    await put(root, 'pnpm-lock.yaml', '');
    await expect(detectManager(root, {})).resolves.toBe('pnpm');
  });

  test('flags resolve ambiguity and prompts can select a framework', async () => {
    const pkg = {
      dependencies: {
        ...reactPackage.dependencies,
        ...angularPackage.dependencies,
      },
    };
    await expect(detectFramework(context(root), pkg)).rejects.toMatchObject({
      code: 2,
    });
    await expect(detectFramework(context(root), pkg, 'angular')).resolves.toBe(
      'angular',
    );
    const ask = vi
      .fn()
      .mockResolvedValueOnce('oops')
      .mockResolvedValueOnce('react');
    await expect(
      detectFramework(context(root, { yes: false, ask }), pkg),
    ).resolves.toBe('react');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  test('checks installed versions first, then the declared minimum', async () => {
    const pkg = { dependencies: { react: '^18.2.0 || ^19.0.0' } };
    await expect(
      requireSupportedFramework(root, pkg, 'react'),
    ).rejects.toMatchObject({ code: 7 });
    await put(root, 'node_modules/react/package.json', { version: '19.1.0' });
    await expect(
      requireSupportedFramework(root, pkg, 'react'),
    ).resolves.toBeUndefined();
    await expect(
      requireSupportedFramework(
        root,
        { dependencies: { '@angular/core': '>=19.0.0 <21' } },
        'angular',
      ),
    ).rejects.toMatchObject({ code: 7 });
  });

  test('requires both Tailwind v4 and its CSS import and warns about v3', async () => {
    const css = await project(root, 'next-tailwind');
    const warn = vi.fn();
    await expect(
      detectConfig(
        context(root, { warn }),
        { ...reactPackage, devDependencies: { tailwindcss: '3.4.0' } },
        'react',
      ),
    ).resolves.toMatchObject({ style: { tailwind: false } });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('v3'));
    await put(root, css, '@import "something-else";');
    await expect(
      detectConfig(context(root), await readPackage(root), 'react'),
    ).resolves.toMatchObject({ style: { tailwind: false } });
  });

  test('warns about unknown config fields and rejects invalid types or paths', async () => {
    const warn = vi.fn();
    await put(root, 'noir-chart.json', {
      ...reactConfig,
      extra: true,
      style: { ...reactConfig.style, other: false },
    });
    await expect(
      readConfig(context(root, { warn }), true),
    ).resolves.toMatchObject(reactConfig);
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining('extra')],
      [expect.stringContaining('style.other')],
    ]);
    await put(root, 'noir-chart.json', {
      ...reactConfig,
      paths: { components: '../escape' },
    });
    await expect(readConfig(context(root), true)).rejects.toMatchObject({
      code: 3,
    });
    await put(root, 'noir-chart.json', '{oops');
    await expect(readConfig(context(root), true)).rejects.toThrow(
      'noir-chart init',
    );
  });
});
