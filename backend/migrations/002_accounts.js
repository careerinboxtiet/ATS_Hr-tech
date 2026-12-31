/** Accounts (05 §4). Foreign keys to applications and resumes arrive with those tables. */
export async function up(knex) {
  await knex.raw(`
    create table companies (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      slug text not null unique,
      status text not null default 'active' check (status in ('active','suspended')),
      timezone text not null default 'Asia/Kolkata',
      retention_months int not null default 12 check (retention_months between 1 and 120),
      skill_version int not null default 0,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );

    create table users (
      id uuid primary key default gen_random_uuid(),
      email text not null,
      full_name text,
      password_hash text,
      email_verified_at timestamptz,
      is_platform_owner boolean not null default false,
      status text not null default 'active' check (status in ('active','deactivated','deleted')),
      theme text check (theme in ('glass-light','glass-dark')),
      last_login_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create unique index users_email_uq on users (lower(email));

    create table company_members (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null references companies(id),
      user_id uuid not null unique references users(id),
      role text not null check (role in ('superadmin','head_hr','hr')),
      status text not null default 'invited' check (status in ('invited','active','deactivated')),
      invited_by uuid references users(id),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (company_id, id),
      unique (company_id, user_id)
    );

    create table candidate_profiles (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null unique references users(id),
      full_name text not null,
      phone text,
      current_resume_id uuid,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    comment on column candidate_profiles.phone is 'encrypted by the app';

    create table consents (
      id uuid primary key default gen_random_uuid(),
      user_id uuid references users(id),
      company_candidate_id uuid,
      company_id uuid references companies(id),
      application_id uuid,
      purpose text not null check (purpose in ('platform_terms','application','bulk_notice')),
      notice_version text not null,
      given_at timestamptz,
      withdrawn_at timestamptz,
      created_at timestamptz not null default now(),
      check (user_id is not null or company_candidate_id is not null)
    );

    create table sessions (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id),
      token_hash text not null unique,
      expires_at timestamptz not null,
      idle_expires_at timestamptz not null,
      last_seen_at timestamptz not null default now(),
      revoked_at timestamptz,
      ip inet,
      user_agent text,
      created_at timestamptz not null default now()
    );
    create index sessions_live_idx on sessions (user_id) where revoked_at is null;

    create table user_tokens (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id),
      purpose text not null check (purpose in ('verify_email','reset_password','invite')),
      token_hash text not null unique,
      expires_at timestamptz not null,
      used_at timestamptz,
      created_at timestamptz not null default now()
    );
    create index user_tokens_user_idx on user_tokens (user_id, purpose);

    create table deletion_requests (
      id uuid primary key default gen_random_uuid(),
      user_id uuid references users(id),
      company_candidate_id uuid,
      company_id uuid references companies(id),
      requested_at timestamptz not null default now(),
      hidden_at timestamptz,
      purge_after timestamptz,
      completed_at timestamptz,
      status text not null default 'pending' check (status in ('pending','hidden','purged','cancelled')),
      created_at timestamptz not null default now(),
      check (user_id is not null or company_candidate_id is not null)
    );
    create index deletion_requests_due_idx on deletion_requests (purge_after) where status = 'hidden';
  `);
}

export async function down(knex) {
  await knex.raw(`
    drop table deletion_requests, user_tokens, sessions, consents, candidate_profiles,
               company_members, users, companies;
  `);
}
