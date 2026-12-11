import * as core from '@noir-ui/chart-core';
import { expect, test } from 'vitest';

test('loads the foundation ESM entry point', () => {
  expect(core).toBeDefined();
});
