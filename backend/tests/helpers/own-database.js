import { DB_WORKERS } from './global-setup.js';

// Runs before a test file loads anything, so the app connects to this process's own database.
const n = ((Number(process.env.VITEST_POOL_ID) - 1) % DB_WORKERS) + 1;
for (const key of ['DATABASE_URL', 'DATABASE_MIGRATION_URL', 'DATABASE_PURGE_URL']) process.env[key] = process.env[key].replace(/\/ats_test(_\d)?$/, `/ats_test_${n}`);
process.env.STORAGE_PATH = process.env.STORAGE_PATH.replace(/(-\d)?$/, `-${n}`);
