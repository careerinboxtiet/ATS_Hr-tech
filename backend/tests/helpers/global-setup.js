import { execFileSync } from 'node:child_process';
import knexFactory from 'knex';

/** Test files run in this many processes, each with its own database. */
export const DB_WORKERS = 3;
const connection = process.env.DATABASE_MIGRATION_URL?.replace(/\/ats$/, '/ats_test');

/** Rebuilds the test database from zero, which also proves every migration can be undone, then copies it for each process. */
export default async function setup() {
  const knex = knexFactory({ client: 'pg', connection, migrations: { directory: './migrations' } });
  try {
    await knex.migrate.latest();
    await knex.migrate.rollback(undefined, true);
    await knex.migrate.latest();
  } finally {
    await knex.destroy();
  }
  execFileSync(process.execPath, ['seeds/index.js'], { env: { ...process.env, NODE_ENV: 'test', DATABASE_MIGRATION_URL: connection } });

  const admin = knexFactory({ client: 'pg', connection: process.env.DATABASE_MIGRATION_URL, pool: { min: 0, max: 1 } });
  try {
    for (let i = 1; i <= DB_WORKERS; i++) {
      await admin.raw('drop database if exists ?? with (force)', [`ats_test_${i}`]);
      await admin.raw('create database ?? template ats_test', [`ats_test_${i}`]);
    }
  } finally {
    await admin.destroy();
  }
}
