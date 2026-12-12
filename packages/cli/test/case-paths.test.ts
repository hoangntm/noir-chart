import { rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { WritePlan } from '../src/files.js';
import { validateItem } from '../src/registry.js';
import { context, put, reactConfig, temp } from './fixtures.js';

// Emulate case-insensitive lookup of the existing probe entry on case-sensitive CI.
vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...fs,
    lstat: (path: string) =>
      fs.lstat(
        basename(path) === 'Package.json'
          ? path.replace(/Package\.json$/, 'package.json')
          : path,
      ),
  };
});

let root: string;
beforeEach(async () => {
  root = await temp('noir-case-plan-');
  await put(root, 'package.json', {});
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function item(names: string[]) {
  const value = validateItem(
    {
      name: 'fixture',
      type: 'registry:component',
      meta: { framework: 'react' },
      files: names.map((name) => ({
        path: name,
        target: `@components/charts/${name}`,
        content: name,
        type: 'registry:component',
      })),
    },
    'fixture',
  );
  return [{ item: value, dependency: false }];
}

test('rejects case-aliased duplicates and ancestors before dry-run or writing', async () => {
  const duplicate = new WritePlan(context(root, { dryRun: true }));
  await expect(
    duplicate.items(reactConfig, item(['Group', 'group'])),
  ).rejects.toThrow('Multiple registry files target');
  const ancestor = new WritePlan(context(root, { dryRun: true }));
  await ancestor.items(reactConfig, item(['Group', 'group/child.tsx']));
  expect(() => ancestor.validate()).toThrow('Conflicting file targets');
  await expect(ancestor.write()).rejects.toThrow('Conflicting file targets');
  await expect(stat(join(root, 'src'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});
