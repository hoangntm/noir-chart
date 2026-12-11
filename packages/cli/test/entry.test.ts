import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('runs the CLI entry point', () => {
  const bin = fileURLToPath(new URL('../dist/index.js', import.meta.url));

  expect(
    execFileSync(process.execPath, [bin], { encoding: 'utf8' }).trim(),
  ).toBe('noir-chart is in pre-release.');
});
