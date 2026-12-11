import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { version } = JSON.parse(
  await readFile(new URL('package.json', import.meta.url), 'utf8'),
);
const { outputFiles } = await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  packages: 'external',
  define: { CLI_VERSION: JSON.stringify(version) },
  write: false,
});

// Wrap the bundle in ESM so the version guard runs before importing anything.
const script = `#!/usr/bin/env node
if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error('noir-chart requires Node.js 20 or newer.');
  process.exitCode = 7;
} else {
  (async () => {
    const { createRequire } = await import('node:module');
    const require = createRequire(import.meta.url);
    const module = { exports: {} };
${outputFiles[0].text}
    await module.exports.run();
  })().catch((error) => {
    console.error(process.env.DEBUG === 'noir-chart' ? error : error.message);
    process.exitCode = 1;
  });
}
`;
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await writeFile('dist/index.js', script);
await chmod('dist/index.js', 0o755);
