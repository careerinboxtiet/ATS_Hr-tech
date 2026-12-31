/** Column-level and append-only grants (05 §12), updated_at triggers (05 §13). */
const WITH_UPDATED_AT = ['companies', 'users', 'company_members', 'candidate_profiles', 'email_templates', 'settings'];

export async function up(knex) {
  await knex.raw(`
    -- No policy lets the app near these; removing the grant makes a mistake loud instead of silent.
    revoke all on sessions, user_tokens from ats_app;

    -- The app can never read a password hash or make someone a Platform Owner.
    revoke all on users from ats_app;
    grant select (id, email, full_name, email_verified_at, is_platform_owner, status, theme, last_login_at, created_at)
      on users to ats_app;
    grant insert (id, email, full_name) on users to ats_app;
    grant update (full_name, theme) on users to ats_app;

    revoke update, delete on audit_logs from ats_app;

    grant select on companies, users, company_members, sessions, user_tokens, settings to ats_definer;
    grant insert on users, candidate_profiles, consents, sessions, user_tokens to ats_definer;
    grant update (password_hash, email_verified_at, full_name, last_login_at) on users to ats_definer;
    grant update (status) on company_members to ats_definer;
    grant update on sessions, user_tokens to ats_definer;
  `);
  for (const table of WITH_UPDATED_AT) {
    await knex.raw(`create trigger set_updated_at before update on ${table}
                    for each row execute function app.set_updated_at()`);
  }
}

export async function down(knex) {
  for (const table of WITH_UPDATED_AT) await knex.raw(`drop trigger set_updated_at on ${table}`);
  await knex.raw(`
    revoke all on all tables in schema public from ats_definer;
    revoke all on users from ats_app;
    grant select, insert, update, delete on sessions, user_tokens, users, audit_logs to ats_app;
  `);
}
