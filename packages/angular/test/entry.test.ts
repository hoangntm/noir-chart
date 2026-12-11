import { NOIR_CHART } from '../dist/fesm2022/noir-ui-chart-angular.mjs';
import { expect, test } from 'vitest';

test('loads the Angular Package Format entry point', () => {
  expect(Array.isArray(NOIR_CHART)).toBe(true);
});
