import { expect, test } from '@playwright/test';

test('serves the Coming soon page', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole('heading', { name: 'Coming soon' }),
  ).toBeVisible();
});
