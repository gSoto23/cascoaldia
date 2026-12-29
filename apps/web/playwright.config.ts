import { defineConfig, devices } from '@playwright/test';
import { loadEnvFile } from 'node:process';

loadEnvFile('.env');

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../../test-results',
  forbidOnly: Boolean(process.env.CI),
  // The full browser in headless mode, so CI and this computer install only one.
  use: {
    channel: 'chromium',
    baseURL: `http://localhost:${process.env.WEB_PORT ?? ''}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'celular', use: devices['Pixel 7'] },
    { name: 'computadora', use: devices['Desktop Chrome'] },
  ],
});
