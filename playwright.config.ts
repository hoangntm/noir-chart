import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4321';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: url },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: {
    command:
      'pnpm --filter @noir-chart/web preview --host 127.0.0.1 --port 4321',
    url,
  },
});
