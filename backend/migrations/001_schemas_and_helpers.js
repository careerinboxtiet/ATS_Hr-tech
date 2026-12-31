/** Schemas, session-variable readers and default grants (05 §2, §3). Roles come from deploy/db-roles.sql. */
export async function up(knex) {
  await knex.raw(`
    create schema app;
    create schema auth;
    grant usage on schema app, auth to ats_app;
    grant usage on schema app to ats_purge;
    -- Needed to own functions here. ats_definer cannot log in, so nobody can use it directly.
    grant create, usage on schema auth to ats_definer;

    -- Every table a later migration adds is reachable by the app, and RLS decides which rows.
    alter default privileges in schema public grant select, insert, update, delete on tables to ats_app;
    alter default privileges in schema public grant select, update, delete on tables to ats_purge;
    alter default privileges in schema auth revoke execute on functions from public;

    create function app.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
    create function app.cid() returns uuid language sql stable as
      $$ select nullif(current_setting('app.company_id', true), '')::uuid $$;
    create function app.role() returns text language sql stable as
      $$ select nullif(current_setting('app.role', true), '') $$;
    create function app.is_staff() returns boolean language sql stable as
      $$ select app.role() in ('superadmin', 'head_hr', 'hr', 'system') $$;

    create function app.set_updated_at() returns trigger language plpgsql as
      $$ begin new.updated_at = now(); return new; end $$;
  `);
}

export async function down(knex) {
  await knex.raw(`
    alter default privileges in schema public revoke select, insert, update, delete on tables from ats_app;
    alter default privileges in schema public revoke select, update, delete on tables from ats_purge;
    drop schema auth cascade;
    drop schema app cascade;
  `);
}
