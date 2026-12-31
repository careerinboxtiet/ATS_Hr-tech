import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('.env')) process.loadEnvFile('.env');
const web = `http://localhost:${process.env.WEB_PORT ?? 5173}`;

// Needs the backend's database and Mailpit (npm run db:up) and the test people (npm run seed).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  // A login takes about half a second by design (argon2), and longer on a busy computer.
  expect: { timeout: 10_000 },
  // Without this a missing button waits for the whole test.
  use: { actionTimeout: 15_000, ...devices['Desktop Chrome'], baseURL: web, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm run dev', cwd: '../backend', url: `${process.env.API_URL ?? 'http://localhost:3000'}/api/v1/health`, reuseExistingServer: true, timeout: 120_000 },
    { command: 'npm run dev', url: web, reuseExistingServer: true, timeout: 60_000 },
  ],
});
