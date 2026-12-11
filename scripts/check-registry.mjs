import { execFileSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRegistry } from './build-registry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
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

async function typecheck(framework, output, temp) {
  const manifest = await readJson(join(output, 'registry.json'));
  const files = [];
  const staged = await mkdtemp(join(temp, `${framework}-`));
  for (const item of manifest.items) {
    const built = await readJson(join(output, `${item.name}.json`));
    for (const file of built.files ?? []) {
      // Compile the user's installed layout so relative imports resolve across items.
      const path = join(
        staged,
        file.target.replace('@components/', 'components/'),
      );
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, file.content);
      files.push(path);
    }
  }
  if (!files.length) return;
  const adapter = `packages/${framework}`;
  const paths = {
    '@noir-ui/chart-core': ['packages/core/dist/index.d.ts'],
    '@noir-ui/chart-react': ['packages/react/dist/index.d.ts'],
    '@noir-ui/chart-angular': [
      'packages/angular/dist/types/noir-ui-chart-angular.d.ts',
      'packages/angular/dist/index.d.ts',
    ],
    react: ['packages/react/node_modules/@types/react'],
    'react/*': ['packages/react/node_modules/@types/react/*.d.ts'],
    '@angular/*': ['packages/angular/node_modules/@angular/*'],
    rxjs: ['packages/angular/node_modules/rxjs'],
    'rxjs/*': ['packages/angular/node_modules/rxjs/*'],
  };
  const config = join(temp, `${framework}.tsconfig.json`);
  await writeFile(
    config,
    JSON.stringify({
      extends: join(root, 'tsconfig.base.json'),
      compilerOptions: {
        baseUrl: root,
        paths,
        moduleResolution: 'Bundler',
        module: 'ESNext',
        noEmit: true,
        jsx: 'react-jsx',
        experimentalDecorators: true,
        types: [],
      },
      angularCompilerOptions: {
        strictTemplates: true,
        strictInjectionParameters: true,
      },
      files,
    }),
  );
  exec(pnpm, [
    '--dir',
    adapter,
    'exec',
    framework === 'angular' ? 'ngc' : 'tsc',
    '-p',
    config,
  ]);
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
    for (const framework of ['react', 'angular']) {
      await typecheck(framework, join(output, 'r', framework), temp);
    }
  }
} finally {
  await rm(temp, { force: true, recursive: true });
}
