import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('preserves the client directive in the published entry point', () => {
  const entry = readFileSync(
    new URL('../dist/index.js', import.meta.url),
    'utf8',
  );

  expect(entry).toMatch(/^['"]use client['"];/);
});
