import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRegistry } from './build-registry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const exec = (command, args) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit' });

async function checkShadcn(manifest, ours, output) {
  exec(npx, ['--yes', 'shadcn@4.24.1', 'build', manifest, '--output', output]);
  const names = async (directory) =>
    (await readdir(directory))
      .filter((file) => file.endsWith('.json') && file !== 'registry.json')
      .sort();
  const items = await names(ours);
  if (!same(items, await names(output)))
    throw new Error(`shadcn item names differ for ${manifest}.`);
  for (const name of items) {
    const targets = async (directory) =>
      (await readJson(join(directory, name))).files?.map(
        (file) => file.target,
      ) ?? [];
    if (!same(await targets(ours), await targets(output)))
      throw new Error(`shadcn file targets differ for ${name}.`);
  }
}

const temp = await mkdtemp(join(tmpdir(), 'noir-registry-check-'));
try {
  for (const fixtures of [false, true]) {
    const source = fixtures ? 'registry/examples' : 'registry';
    const output = join(temp, source);
    await buildRegistry({ fixtures, output });
    await checkShadcn(
      `${source}/react/registry.json`,
      join(output, 'r/react'),
      join(output, 'shadcn'),
    );
  }
} finally {
  await rm(temp, { force: true, recursive: true });
}
