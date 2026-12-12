import { readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { WritePlan } from '../src/files.js';
import { context, put, temp } from './fixtures.js';

const { link } = vi.hoisted(() => ({ link: vi.fn() }));
vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>()),
  link,
}));

let root: string;
beforeEach(async () => {
  root = await temp('noir-publish-');
  link.mockReset();
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test.each([false, true])(
  'publishes without hard links and preserves a racing creator (%s)',
  async (racingCreator) => {
    const path = join(root, 'component.tsx');
    const plan = new WritePlan(context(root));
    await plan.edit(path, 'registry content\n', undefined);
    link.mockImplementation(async () => {
      if (racingCreator) await put(root, 'component.tsx', 'new local file\n');
      throw Object.assign(new Error('Hard links are unsupported'), {
        code: 'ENOTSUP',
      });
    });
    if (racingCreator)
      await expect(plan.write()).rejects.toThrow(
        'A file appeared during install',
      );
    else await expect(plan.write()).resolves.toBeUndefined();
    expect(link).toHaveBeenCalledOnce();
    expect(await readFile(path, 'utf8')).toBe(
      racingCreator ? 'new local file\n' : 'registry content\n',
    );
    await expect(stat(`${path}.noir-tmp`)).rejects.toMatchObject({
      code: 'ENOENT',
    });
  },
);
