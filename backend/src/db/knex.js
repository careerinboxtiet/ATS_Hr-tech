import knexFactory from 'knex';
import { config } from '#src/config/index.js';

/** Connects as ats_app, so row-level security always applies. */
// Without this, a database error would carry the values of the query, such as names and emails, into the log.
export const knex = knexFactory({ client: 'pg', connection: config.DATABASE_URL, pool: { min: 0, max: 10 }, compileSqlOnError: false });
