/** System tables (05 §10). */
const NO_COMPANY = `'00000000-0000-0000-0000-000000000000'`;

export async function up(knex) {
  await knex.raw(`
    create table email_templates (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      template_key text not null,
      subject text not null,
      body text not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create unique index email_templates_uq on email_templates (coalesce(company_id, ${NO_COMPANY}), template_key);

    create table email_logs (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      recipient text,
      recipient_hash text not null,
      subject text,
      body text,
      template_key text not null,
      application_id uuid,
      sent_by uuid references users(id),
      status text not null default 'queued' check (status in ('queued','sent','failed','skipped')),
      attempts int not null default 0,
      error text,
      sent_at timestamptz,
      created_at timestamptz not null default now()
    );
    comment on column email_logs.recipient is 'encrypted by the app';
    comment on column email_logs.subject is 'encrypted by the app, cleared once sent';
    comment on column email_logs.body is 'encrypted by the app, cleared once sent';

    create table notifications (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      user_id uuid not null references users(id),
      type text not null,
      title text not null,
      body text,
      link text,
      sent_by uuid references users(id),
      read_at timestamptz,
      dedupe_key text unique,
      created_at timestamptz not null default now()
    );
    create index notifications_user_idx on notifications (user_id, read_at, created_at desc);

    create table settings (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      setting_key text not null,
      value jsonb not null default '{}',
      secret_value text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create unique index settings_uq on settings (coalesce(company_id, ${NO_COMPANY}), setting_key);

    create table audit_logs (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      actor_id uuid references users(id),
      actor_role text not null,
      action text not null,
      entity_type text not null,
      entity_id uuid,
      before jsonb,
      after jsonb,
      reason text,
      ip inet,
      request_id text,
      created_at timestamptz not null default now()
    );
    create index audit_logs_company_idx on audit_logs (company_id, created_at desc);
    create index audit_logs_actor_idx on audit_logs (actor_id, created_at desc);

    create table file_exports (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      user_id uuid not null references users(id),
      kind text not null check (kind in ('campaign_xlsx','candidate_data')),
      campaign_id uuid,
      storage_key text,
      status text not null default 'queued' check (status in ('queued','ready','failed','expired')),
      expires_at timestamptz,
      created_at timestamptz not null default now()
    );
    create index file_exports_expiry_idx on file_exports (expires_at) where status = 'ready';
  `);
}

export async function down(knex) {
  await knex.raw(`drop table file_exports, audit_logs, settings, notifications, email_logs, email_templates;`);
}
