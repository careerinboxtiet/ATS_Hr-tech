// Saves today's parser and score results as the expected ones: npm run golden:update -- --confirm
import { spawnSync } from 'node:child_process';

if (!process.argv.includes('--confirm')) {
  console.error('This overwrites tests/golden/expected. Add --confirm, and explain each changed file in the pull request.');
  process.exit(1);
}
process.exit(spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/golden'], { stdio: 'inherit', env: { ...process.env, GOLDEN_UPDATE: 'yes' } }).status);
