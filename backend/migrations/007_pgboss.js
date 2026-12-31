/** Job queue schema. Raising the pg-boss version needs a new migration built with getMigrationPlans(). */
import { getConstructionPlans } from 'pg-boss';

// pg-boss's script has its own BEGIN and COMMIT.
export const config = { transaction: false };

export async function up(knex) {
  await knex.raw(getConstructionPlans('pgboss').replaceAll('?', '\\?'));
  await knex.raw(`
    grant usage on schema pgboss to ats_app;
    grant select, insert, update, delete on all tables in schema pgboss to ats_app;
    grant usage on all sequences in schema pgboss to ats_app;
    grant execute on all functions in schema pgboss to ats_app;
  `);
}

export async function down(knex) {
  await knex.raw('drop schema pgboss cascade');
}
