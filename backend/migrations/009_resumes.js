/**
 * Resumes and what the parser read from them (05 §8). Exactly one owner: the candidate, or a company that holds a copy.
 * `structure` and `spans` are not in 05: they keep section, bullet and date positions, which scoring needs and which are offsets only.
 */
const OWNED = `company_id uuid references companies(id),
      owner_user_id uuid references users(id),
      check ((company_id is null) <> (owner_user_id is null))`;
const EDITABLE = 'original jsonb, edited_by uuid references users(id), edited_at timestamptz';
const TABLES = ['resumes', 'resume_parses', 'parsed_fields', 'resume_experiences', 'resume_educations', 'resume_skills'];

export async function up(knex) {
  await knex.raw(`
    create table resumes (
      id uuid primary key default gen_random_uuid(),
      copied_from_id uuid references resumes(id) on delete set null,
      storage_key text not null unique,
      original_name text not null,
      mime_type text not null check (mime_type in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
      size_bytes int not null check (size_bytes between 1 and 5242880),
      file_hash text not null,
      page_count int,
      deleted_at timestamptz,
      created_at timestamptz not null default now(),
      ${OWNED}
    );
    create index resumes_owner_idx on resumes (owner_user_id, created_at desc) where owner_user_id is not null;
    create index resumes_hash_idx on resumes (company_id, file_hash) where company_id is not null;
    alter table candidate_profiles add constraint candidate_profiles_resume_fk foreign key (current_resume_id) references resumes(id) on delete set null;

    create table resume_parses (
      id uuid primary key default gen_random_uuid(),
      resume_id uuid not null references resumes(id) on delete cascade,
      parser_version text not null,
      skill_db_version text not null,
      status text not null default 'queued' check (status in ('queued','parsed','unreadable','failed')),
      failure_reason text,
      clean_text text,
      position_map text,
      structure jsonb,
      parse_rate numeric(5,2),
      is_fresher boolean,
      flags jsonb not null default '[]',
      page_count int,
      word_count int,
      confirmed_at timestamptz,
      confirmed_by uuid references users(id),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      ${OWNED}
    );
    comment on column resume_parses.clean_text is 'encrypted by the app';
    comment on column resume_parses.position_map is 'encrypted by the app';
    create index resume_parses_resume_idx on resume_parses (resume_id);

    create table parsed_fields (
      id uuid primary key default gen_random_uuid(),
      parse_id uuid not null references resume_parses(id) on delete cascade,
      field_key text not null check (field_key in ('name','email','phone','linkedin','github','portfolio','headline')),
      value text,
      original_value text,
      start_offset int, end_offset int,
      confidence text not null check (confidence in ('high','medium','low')),
      edited_by uuid references users(id), edited_at timestamptz,
      created_at timestamptz not null default now(),
      unique (parse_id, field_key),
      ${OWNED}
    );
    comment on column parsed_fields.value is 'encrypted by the app';
    comment on column parsed_fields.original_value is 'encrypted by the app';

    create table resume_experiences (
      id uuid primary key default gen_random_uuid(),
      parse_id uuid not null references resume_parses(id) on delete cascade,
      ordinal int not null,
      title text,
      title_id uuid references job_titles(id),
      employer text,
      start_month int, end_month int,
      is_current boolean not null default false,
      date_precision text check (date_precision in ('month','year')),
      kind text not null check (kind in ('job','internship','project')),
      confidence text not null check (confidence in ('high','medium','low')),
      start_offset int, end_offset int,
      spans jsonb not null default '{}',
      ${EDITABLE},
      created_at timestamptz not null default now(),
      unique (parse_id, ordinal),
      ${OWNED}
    );

    create table resume_educations (
      id uuid primary key default gen_random_uuid(),
      parse_id uuid not null references resume_parses(id) on delete cascade,
      ordinal int not null,
      degree text,
      degree_level int check (degree_level between 1 and 6),
      field_of_study text,
      institute text,
      marks_value numeric(6,2),
      marks_type text check (marks_type in ('cgpa','percent')),
      end_year int,
      in_progress boolean not null default false,
      confidence text not null check (confidence in ('high','medium','low')),
      start_offset int, end_offset int,
      ${EDITABLE},
      created_at timestamptz not null default now(),
      unique (parse_id, ordinal),
      ${OWNED}
    );

    create table resume_skills (
      id uuid primary key default gen_random_uuid(),
      parse_id uuid not null references resume_parses(id) on delete cascade,
      skill_id uuid not null references skills(id),
      found_in text not null check (found_in in ('job','internship','project','certificate','list','summary')),
      match_type text not null check (match_type in ('exact','stem','fuzzy')),
      start_offset int not null, end_offset int not null,
      created_at timestamptz not null default now(),
      ${OWNED}
    );
    create index resume_skills_parse_idx on resume_skills (parse_id);
    create index resume_skills_company_idx on resume_skills (company_id, skill_id, parse_id);

    create trigger set_updated_at before update on resume_parses for each row execute function app.set_updated_at();

    -- Offsets in scores point into this text, so it may be set once and then only be deleted.
    create function app.freeze_clean_text() returns trigger language plpgsql as $$
    begin
      if old.clean_text is not null and new.clean_text is distinct from old.clean_text then raise exception 'clean_text never changes' using errcode = '42501'; end if;
      return new;
    end $$;
    create trigger freeze_clean_text before update on resume_parses for each row execute function app.freeze_clean_text();

    create function app.freeze_original() returns trigger language plpgsql as $$
    begin
      if old.original_value is not null and new.original_value is distinct from old.original_value then raise exception 'original_value never changes' using errcode = '42501'; end if;
      return new;
    end $$;
    create trigger freeze_original before update on parsed_fields for each row execute function app.freeze_original();
  `);
  for (const table of TABLES) {
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
      create policy candidate_own on ${table} to ats_app using (owner_user_id = app.uid()) with check (owner_user_id = app.uid());
    `);
  }
}

export async function down(knex) {
  await knex.raw(`
    alter table candidate_profiles drop constraint candidate_profiles_resume_fk;
    drop table resume_skills, resume_educations, resume_experiences, parsed_fields, resume_parses, resumes;
    drop function app.freeze_clean_text();
    drop function app.freeze_original();
  `);
}
