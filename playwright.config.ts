import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  retries: process.env.CI ? 2 : 0,
  testDir: './tests/e2e',
  use: {
    baseURL: 'http://localhost:3011',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run dev:e2e',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    url: 'http://localhost:3011/login',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
