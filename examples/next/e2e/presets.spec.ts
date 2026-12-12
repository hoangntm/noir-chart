import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { presets } from '../../../e2e/fixtures/charts';

for (const theme of ['light', 'dark']) {
  for (const [id, title] of Object.entries(presets)) {
    test(`${title} renders in ${theme} without serious or critical axe violations`, async ({ page }) => {
      await page.goto(`/${theme}/${id}`);
      const plot = page.locator('.demo-plot');
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
      if (id !== 'chart-theme') {
        await expect(plot.locator('[data-slot="chart-svg"]')).toHaveAttribute('viewBox', /^0 0 640 /);
      }
      if (id === 'chart-tooltip') {
        await plot.getByRole('img').press('ArrowRight');
        await expect(plot.locator('[data-slot="chart-tooltip"]')).toHaveAttribute('data-visible', '');
      }
      await expect(plot).toHaveScreenshot(`${id}-${theme}.png`, { animations: 'disabled' });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
    });
  }
}

test('server renders the full SVG and hydration enables keyboard interaction without warnings', async ({ page, request }) => {
  const response = await request.get('/light/line-chart');
  expect(response.ok()).toBe(true);
  const html = await response.text();
  expect(html).toMatch(/<svg[^>]+data-slot="chart-svg"[^>]+viewBox="0 0 640 300"/);
  expect(html).toMatch(/<path[^>]+data-slot="chart-line"/);
  expect(html).toContain('<caption>Visitors by device</caption>');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  await page.setViewportSize({ width: 460, height: 640 });
  await page.goto('/light/line-chart');
  const svg = page.getByRole('img', { name: /^Visitors by device/ });
  await expect(svg).not.toHaveAttribute('viewBox', '0 0 640 300');
  await svg.press('ArrowRight');
  await expect(page.locator('[data-slot="chart-live"]')).toContainText('Desktop, Jan');
  await expect(page.locator('[data-slot="chart-tooltip"]')).toHaveAttribute('data-visible', '');
  expect(errors).toEqual([]);
});
