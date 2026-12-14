import { defineConfig } from '@playwright/test';

const preview = '/GuessFiesta/previews/pr-1/';

export default defineConfig({
  testDir: './test',
  testMatch: '**/*.e2e.js',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://127.0.0.1:4173' + preview,
    launchOptions: { executablePath: process.env.CHROME_BIN || undefined },
  },
  webServer: {
    command: 'npm start',
    env: { BASE_PATH: preview },
    url: 'http://127.0.0.1:4173' + preview,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
