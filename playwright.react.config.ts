import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4322';

export default defineConfig({
  testDir: './examples/next/e2e',
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: 2,
  snapshotPathTemplate: '{testDir}/screenshots/{platform}/{arg}{ext}',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 920, height: 700 },
    reducedMotion: 'reduce',
    baseURL,
  },
  webServer: {
    command: 'pnpm --filter @noir-chart/example-next start --hostname 127.0.0.1 --port 4322',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
