// Fails when a PDF or Word file is anywhere but the made-up golden set, or is not labelled there as made up (07 §6).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SKIP = new Set(['node_modules', 'storage', '.git', 'graphify-out', 'dist', 'test-results', 'playwright-report']);
const walk = (dir) => readdirSync(root + dir, { withFileTypes: true }).flatMap((f) =>
  (SKIP.has(f.name) ? [] : f.isDirectory() ? walk(`${dir}${f.name}/`) : [dir + f.name]));

const golden = 'backend/tests/golden/resumes/';
const known = new Set(JSON.parse(readFileSync(`${root}backend/tests/golden/labels.json`, 'utf8')).filter((l) => l.origin === 'synthetic').map((l) => golden + l.file));
const found = walk('').filter((f) => /\.(pdf|docx?|odt)$/i.test(f) && !known.has(f));
if (found.length) {
  console.error(`These may be real resumes. Real ones stay outside the repository:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`Resume files: ${known.size}, all made up`);
