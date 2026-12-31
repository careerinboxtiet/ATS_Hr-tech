import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');
const testDb = (url) => url?.replace(/\/ats$/, '/ats_test');

const shared = {
  // Argon2 and a busy machine can make a passing test take seconds.
  testTimeout: 20_000,
  hookTimeout: 60_000,
  env: { NODE_ENV: 'test', STORAGE_PATH: join(tmpdir(), 'ats-test-storage'), LOG_LEVEL: 'silent', SMTP_ALLOW_PRIVATE_HOSTS: 'false',
    // Never the real ones from .env.
    SEED_COMPANY_NAME: 'Env Mail', SMTP_HOST: '93.184.215.14', SMTP_PORT: '587', SMTP_USER: 'env@mail.example', SMTP_PASS: 'env-secret', SMTP_FROM: 'Env Jobs <env@mail.example>',
    DATABASE_URL: testDb(process.env.DATABASE_URL), DATABASE_MIGRATION_URL: testDb(process.env.DATABASE_MIGRATION_URL), DATABASE_PURGE_URL: testDb(process.env.DATABASE_PURGE_URL) },
};

export default defineConfig({
  test: {
    projects: [
      // Pure code and files. No database. These run first, then the others.
      { test: { ...shared, name: 'unit', include: ['tests/{unit,golden,security}/**/*.test.js'] } },
      // Loading the app can take seconds (antivirus scans every file), so a few processes each run many files.
      // Files in one process share a database and stay independent because each creates its own companies and users.
      { test: { ...shared, name: 'db', include: ['tests/{integration,isolation}/**/*.test.js'], globalSetup: './tests/helpers/global-setup.js', setupFiles: './tests/helpers/own-database.js', maxWorkers: 3, isolate: false, sequence: { groupOrder: 1 } } },
      { test: { ...shared, name: 'slow', include: ['tests/slow/**/*.test.js'], globalSetup: './tests/helpers/global-setup.js', setupFiles: './tests/helpers/own-database.js', sequence: { groupOrder: 2 } } },
    ],
  },
});
