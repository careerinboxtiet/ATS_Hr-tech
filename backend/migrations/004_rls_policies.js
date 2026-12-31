/**
 * Row-level security: the second lock on company data (05 §11).
 * A missing app.* variable reads as NULL, so the default answer is always "no rows".
 */
const TABLES = [
  'companies', 'users', 'company_members', 'candidate_profiles', 'consents', 'sessions', 'user_tokens',
  'deletion_requests', 'email_templates', 'email_logs', 'notifications', 'settings', 'audit_logs', 'file_exports',
];

export async function up(knex) {
  for (const table of TABLES) {
    // FORCE applies RLS to the table owner too. The owner policy checks session_user (the role that
    // logged in), so migrations and seeds work, but a function wrongly owned by ats_owner still sees nothing.
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner
        using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    `);
  }

  // sessions and user_tokens have no ats_app policy on purpose: only the auth.* functions reach them.
  await knex.raw(`
    create policy companies_read on companies for select to ats_app
      using (id = app.cid() or app.role() = 'platform_owner');
    create policy companies_insert on companies for insert to ats_app
      with check (app.role() = 'platform_owner');
    create policy companies_update on companies for update to ats_app
      using (app.role() = 'platform_owner') with check (app.role() = 'platform_owner');

    create policy members_read on company_members for select to ats_app
      using ((app.is_staff() and company_id = app.cid()) or app.role() = 'platform_owner');
    create policy members_insert on company_members for insert to ats_app
      with check ((app.role() = 'superadmin' and company_id = app.cid()) or app.role() = 'platform_owner');
    create policy members_update on company_members for update to ats_app
      using (app.role() = 'superadmin' and company_id = app.cid())
      with check (app.role() = 'superadmin' and company_id = app.cid());

    create policy users_read on users for select to ats_app
      using (id = app.uid()
             or app.role() = 'platform_owner'
             or (app.is_staff() and exists (select 1 from company_members m
                                            where m.user_id = users.id and m.company_id = app.cid())));
    create policy users_insert on users for insert to ats_app
      with check (app.role() in ('superadmin', 'platform_owner'));
    create policy users_update on users for update to ats_app
      using (id = app.uid()) with check (id = app.uid());

    create policy profiles_own on candidate_profiles to ats_app
      using (user_id = app.uid()) with check (user_id = app.uid());

    create policy consents_own on consents to ats_app
      using (user_id = app.uid() or (app.is_staff() and company_id = app.cid()))
      with check (user_id = app.uid() or (app.is_staff() and company_id = app.cid()));

    create policy deletions_own on deletion_requests to ats_app
      using (user_id = app.uid()) with check (user_id = app.uid());

    create policy templates_read on email_templates for select to ats_app
      using (company_id is null or company_id = app.cid());
    create policy templates_write on email_templates to ats_app
      using (app.role() = 'superadmin' and company_id = app.cid())
      with check (app.role() = 'superadmin' and company_id = app.cid());

    create policy settings_read on settings for select to ats_app
      using (company_id is null or company_id = app.cid());
    create policy settings_write on settings to ats_app
      using (app.role() = 'superadmin' and company_id = app.cid())
      with check (app.role() = 'superadmin' and company_id = app.cid());
    create policy settings_heartbeat on settings to ats_app
      using (app.role() = 'system' and company_id is null and setting_key = 'worker_heartbeat')
      with check (app.role() = 'system' and company_id is null and setting_key = 'worker_heartbeat');

    -- Platform emails (company_id null) are queued before anyone is logged in, so insert is open;
    -- only the worker can read them back.
    create policy email_logs_insert on email_logs for insert to ats_app
      with check (company_id is null or company_id = app.cid());
    create policy email_logs_worker on email_logs to ats_app
      using (app.role() = 'system' and company_id is not distinct from app.cid())
      with check (app.role() = 'system' and company_id is not distinct from app.cid());

    create policy notifications_own on notifications for select to ats_app using (user_id = app.uid());
    create policy notifications_mark on notifications for update to ats_app
      using (user_id = app.uid()) with check (user_id = app.uid());
    create policy notifications_insert on notifications for insert to ats_app with check (true);

    create policy audit_insert on audit_logs for insert to ats_app
      with check (company_id is null or company_id = app.cid() or app.role() = 'platform_owner');
    create policy audit_read on audit_logs for select to ats_app
      using ((app.role() = 'superadmin' and company_id = app.cid()) or app.role() = 'platform_owner');

    create policy exports_own on file_exports to ats_app
      using (user_id = app.uid() or (app.role() = 'system' and company_id is not distinct from app.cid()))
      with check (user_id = app.uid() or (app.role() = 'system' and company_id is not distinct from app.cid()));
  `);
}

export async function down(knex) {
  const { rows } = await knex.raw(
    `select policyname, tablename from pg_policies where schemaname = 'public' and tablename = any(?)`, [TABLES]);
  for (const { policyname, tablename } of rows) await knex.raw('drop policy ?? on ??', [policyname, tablename]);
  for (const table of TABLES) {
    await knex.raw(`alter table ${table} no force row level security; alter table ${table} disable row level security;`);
  }
}
