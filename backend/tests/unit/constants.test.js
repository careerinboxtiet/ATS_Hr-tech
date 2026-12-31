import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as backend from '#src/constants/index.js';
import { ACTION_LABELS } from '../../../frontend/src/lib/audit.js';
import * as frontend from '../../../frontend/src/lib/constants.js';

it('the frontend copies of shared constants match the backend', () => {
  const shared = Object.keys(frontend).filter((name) => name in backend);
  expect(shared).toEqual(expect.arrayContaining(['THEMES', 'DEFAULT_THEME', 'ROLE_LABELS', 'ROLE_HOME', 'STAFF_ROLES', 'PASSWORD_MIN']));
  for (const name of shared) expect(frontend[name], name).toEqual(backend[name]);
});

it('every action in the audit log has words on the audit screen', () => {
  const code = globSync('src/modules/**/*.js').map((file) => readFileSync(file, 'utf8')).join('\n');
  const written = [...code.matchAll(/action: ([^\n]*)/g)].flatMap(([, rest]) => [...rest.matchAll(/^'([a-z]+\.[a-z_]+)'|[?:] '([a-z]+\.[a-z_]+)'/g)].map((m) => m[1] ?? m[2]));
  expect(written.length).toBeGreaterThan(20);
  expect(written.filter((action) => !(action in ACTION_LABELS))).toEqual([]);
});
