// Encrypts everything again with the first key in FIELD_ENCRYPTION_KEYS. Put the new key first, keep the old one behind it,
// restart, run this, and take the old key out when it reports nothing left (11 §7). It can be stopped and run again at any time.
import { pathToFileURL } from 'node:url';
import knexFactory from 'knex';
import { config } from '#src/config/index.js';
import { decrypt, encrypt } from '#src/lib/crypto.js';

export const ENCRYPTED = {
  company_candidates: ['email', 'phone'], applications: ['current_ctc', 'expected_ctc'], candidate_checks: ['jd_text'], email_logs: ['recipient', 'subject', 'body'],
  candidate_profiles: ['phone'], resume_parses: ['clean_text', 'position_map'], parsed_fields: ['value', 'original_value'], settings: ['secret_value'],
};
const BATCH = 200;

/** @param knex connected as ats_owner @returns how many rows were written, by table */
export async function rotate(knex, currentKey = config.FIELD_ENCRYPTION_KEYS[0].id) {
  const done = {};
  for (const [table, columns] of Object.entries(ENCRYPTED)) {
    const old = (q) => columns.forEach((c) => q.orWhereRaw(`split_part(??, '.', 2) not in ('', ?)`, [c, currentKey]));
    for (let n = -1; n !== 0;) {
      n = await knex.transaction(async (trx) => {
        // Two columns are frozen by a trigger. The text stays the same here, only its encryption changes.
        await trx.raw('alter table ?? disable trigger user', [table]);
        const rows = await trx(table).where(old).limit(BATCH).forUpdate().select('id', ...columns);
        for (const { id, ...values } of rows) {
          await trx(table).where({ id }).update(Object.fromEntries(Object.entries(values).map(([c, v]) => [c, encrypt(decrypt(v, `${table}.${c}`), `${table}.${c}`)])));
        }
        await trx.raw('alter table ?? enable trigger user', [table]);
        return rows.length;
      });
      done[table] = (done[table] ?? 0) + n;
    }
  }
  return done;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const knex = knexFactory({ client: 'pg', connection: process.env.DATABASE_MIGRATION_URL });
  try { console.table(await rotate(knex)); } finally { await knex.destroy(); }
}
