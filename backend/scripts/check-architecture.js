// Fails when a layer imports something it must not know about. Dependencies point one way:
//   routes -> controller -> service -> repository -> db
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';

const module = '(?<module>[\\w-]+)';
const own = 'src/modules/<module>/';

/** First matching rule wins. `may` lists what a file can import from src/. */
const RULES = [
  { files: `^src/modules/${module}/routes\\.js$`, may: ['src/middleware/', 'src/constants/', `${own}controller.js`, `${own}schemas.js`] },
  { files: `^src/modules/${module}/controller\\.js$`, may: ['src/modules/[\\w-]+/service.js', 'src/lib/', 'src/constants/'] },
  // Scoring can never move anyone to another stage (INV-05).
  { files: '^src/modules/scoring/service\\.js$', may: ['src/modules/(scoring/repository|(audit|campaigns|events|resumes|scores|skills)/service)\\.js', 'src/db/tenant.js', 'src/jobs/queue.js', 'src/lib/', 'src/engine/index.js'] },
  // Nothing else may reach the connection that skips row-level security.
  { files: '^src/modules/purge/service\\.js$', may: ['src/modules/purge/repository.js', 'src/db/purge.js', 'src/lib/', 'src/storage/'] },
  { files: `^src/modules/${module}/service\\.js$`,
    may: [`${own}repository.js`, 'src/modules/[\\w-]+/service.js', 'src/db/tenant.js', 'src/jobs/queue.js', 'src/email/', 'src/lib/', 'src/constants/', 'src/config/', 'src/engine/index.js', 'src/storage/'] },
  { files: `^src/modules/${module}/repository\\.js$`, may: ['src/db/tenant.js', 'src/lib/'] },
  { files: `^src/modules/${module}/schemas\\.js$`, may: ['src/constants/', 'src/lib/schema.js', 'src/modules/[\\w-]+/schemas.js'] },
  { files: '^src/middleware/', may: ['src/lib/', 'src/config/', 'src/constants/', 'src/modules/auth/service.js'] },
  { files: '^src/jobs/', may: ['src/modules/[\\w-]+/service.js', 'src/lib/', 'src/config/'] },
  { files: '^src/email/', may: ['src/constants/', 'src/config/', 'src/lib/'] },
  // The engine is pure and knows nothing else. Only extract/ reads files, and it runs in its own process.
  { files: '^src/engine/extract/', may: ['src/engine/'], packages: ['pdfjs-dist', 'mammoth', 'yauzl', 'node:fs/promises', 'node:stream/consumers', 'node:util', 'node:module', 'node:path', 'node:url'] },
  { files: '^src/engine/', may: ['src/engine/(?!extract/)'], packages: ['libphonenumber-js', 'node:crypto'] },
  { files: '^src/storage/', may: ['src/config/'] },
  { files: '^src/lib/', may: ['src/lib/', 'src/config/', 'src/constants/'] },
  { files: '^src/db/', may: ['src/db/', 'src/config/'] },
  { files: '^src/config/', may: [] },
  { files: '^src/constants/', may: ['src/constants/'] },
  { files: '^src/(app|server|worker)\\.js$', may: ['src/'] },
];
/** The system role skips "who is asking", so only background work may use it. */
const SYSTEM_ROLE = /^src\/(jobs\/|modules\/(bulk-uploads|emails|health|my-applications|scoring|skills)\/service\.js$)/;

const problems = [];
const files = readdirSync('src', { recursive: true }).map((f) => `src/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js'));

for (const file of files) {
  const code = readFileSync(file, 'utf8');
  const rule = RULES.find((r) => new RegExp(r.files).test(file));
  if (!rule) { problems.push(`${file}: does not belong to any layer`); continue; }
  const name = file.match(new RegExp(rule.files)).groups?.module;
  const allowed = rule.may.map((m) => new RegExp(`^${m.replace('<module>', name)}`));

  for (const [, target] of code.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
    const path = target.startsWith('#src/') ? target.slice(1) : target.startsWith('.') ? posix.join(dirname(file), target) : null;
    if (path && !allowed.some((a) => a.test(path))) problems.push(`${file}: must not import ${path}`);
    if (!path && rule.packages && !rule.packages.some((p) => target === p || target.startsWith(`${p}/`))) problems.push(`${file}: must not import ${target}`);
    if (['knex', 'pg'].includes(target) && !file.startsWith('src/db/')) problems.push(`${file}: only src/db may import ${target}`);
  }
  if (/\brole: 'system'/.test(code) && !SYSTEM_ROLE.test(file)) problems.push(`${file}: must not use the system role`);
  if (/process\.env/.test(code) && !/^src\/(config|db)\//.test(file)) problems.push(`${file}: read settings from src/config`);
}

if (problems.length) {
  console.error(`Architecture check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Architecture check passed (${files.length} files)`);
