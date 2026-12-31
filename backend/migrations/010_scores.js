/**
 * Scores with their parts and evidence (05 §9). Rows are never changed, only marked as no longer current.
 * `candidate_checks` is not in 05: a check needs a status before it has scores. It replaces scores.adhoc_jd.
 */
const TABLES = ['candidate_checks', 'scores', 'score_parts', 'score_evidence'];

export async function up(knex) {
  await knex.raw(`
    create table candidate_checks (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id),
      parse_id uuid not null references resume_parses(id) on delete cascade,
      jd_text text,
      status text not null default 'pending' check (status in ('pending','ready','failed')),
      jd_problem text check (jd_problem in ('NO_SKILLS_IN_JD')),
      created_at timestamptz not null default now()
    );
    comment on column candidate_checks.jd_text is 'encrypted by the app';
    create index candidate_checks_day_idx on candidate_checks (user_id, created_at desc);

    create table scores (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      application_id uuid,
      owner_user_id uuid references users(id),
      check_id uuid references candidate_checks(id) on delete cascade,
      parse_id uuid not null references resume_parses(id) on delete cascade,
      campaign_version_id uuid,
      type text not null check (type in ('jd_match','quality')),
      total int not null check (total between 0 and 100),
      parser_version text not null,
      engine_version text not null,
      skill_db_version text not null,
      as_of_date date not null,
      input_hash text not null,
      is_current boolean not null default true,
      missing_required jsonb not null default '[]',
      tips jsonb not null default '[]',
      hard_skill_points numeric(6,2),
      created_at timestamptz not null default now(),
      check ((application_id is not null and company_id is not null and owner_user_id is null and check_id is null)
          or (application_id is null and company_id is null and owner_user_id is not null and check_id is not null))
    );
    create unique index scores_current_uq on scores (application_id, type) where is_current and application_id is not null;
    create unique index scores_check_uq on scores (check_id, type) where check_id is not null;

    create table score_parts (
      id uuid primary key default gen_random_uuid(),
      score_id uuid not null references scores(id) on delete cascade,
      company_id uuid references companies(id),
      owner_user_id uuid references users(id),
      part_key text not null,
      weight numeric(6,2) not null,
      was_used boolean not null,
      not_used_reason text,
      raw_points numeric(10,4) not null,
      raw_max numeric(10,4) not null,
      points numeric(6,2) not null,
      max_points numeric(6,2) not null,
      ordinal int not null,
      created_at timestamptz not null default now(),
      unique (score_id, part_key),
      check ((company_id is null) <> (owner_user_id is null))
    );

    create table score_evidence (
      id uuid primary key default gen_random_uuid(),
      score_part_id uuid not null references score_parts(id) on delete cascade,
      company_id uuid references companies(id),
      owner_user_id uuid references users(id),
      skill_id uuid references skills(id),
      reason_key text not null,
      credit numeric(5,4),
      points numeric(8,4),
      start_offset int, end_offset int,
      detail jsonb not null default '{}',
      ordinal int not null,
      created_at timestamptz not null default now(),
      check ((company_id is null) <> (owner_user_id is null))
    );
    create index score_evidence_part_idx on score_evidence (score_part_id);

    -- Append-only for the app. Old scores are kept as they were.
    revoke update, delete on scores, score_parts, score_evidence from ats_app;
    grant update (is_current) on scores to ats_app;
    revoke delete on candidate_checks from ats_app;
    revoke update on candidate_checks from ats_app;
    grant update (status, jd_problem) on candidate_checks to ats_app;
  `);
  for (const table of TABLES) {
    const owner = table === 'candidate_checks' ? 'user_id' : 'owner_user_id';
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
      create policy candidate_own on ${table} to ats_app using (${owner} = app.uid()) with check (${owner} = app.uid());
    `);
  }
}

export async function down(knex) {
  await knex.raw('drop table score_evidence, score_parts, scores, candidate_checks;');
}
