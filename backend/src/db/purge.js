import knexFactory from 'knex';
import { config } from '#src/config/index.js';

/**
 * The one connection that may erase things in every company, as `ats_purge` (05 §2). It exists only while the nightly purge runs.
 * @param {(db: import('knex').Knex) => Promise<any>} fn
 */
export async function asPurge(fn) {
  if (!config.DATABASE_PURGE_URL) throw new Error('DATABASE_PURGE_URL is not set, so nothing can be purged');
  const db = knexFactory({ client: 'pg', connection: config.DATABASE_PURGE_URL, pool: { min: 0, max: 1 }, compileSqlOnError: false });
  try { return await fn(db); } finally { await db.destroy(); }
}
