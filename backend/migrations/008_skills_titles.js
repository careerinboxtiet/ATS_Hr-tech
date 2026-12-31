/** Skills, titles and unknown terms (05 §5). company_id null means shared by every company. */
const NONE = `'00000000-0000-0000-0000-000000000000'`;
const TABLES = ['skills', 'skill_aliases', 'skill_relations', 'job_titles', 'unknown_terms'];

export async function up(knex) {
  await knex.raw(`
    create table skills (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      name text not null,
      normalized_name text not null,
      type text not null check (type in ('hard','soft','tool','certificate')),
      source text not null check (source in ('own','onet','esco','company','unknown_term')),
      status text not null default 'active' check (status in ('active','merged','retired')),
      merged_into_id uuid references skills(id),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      check (status <> 'merged' or merged_into_id is not null)
    );
    create unique index skills_shared_name_uq on skills (normalized_name) where company_id is null and status = 'active';
    create unique index skills_company_name_uq on skills (company_id, normalized_name) where company_id is not null and status = 'active';

    create table skill_aliases (
      id uuid primary key default gen_random_uuid(),
      skill_id uuid not null references skills(id),
      company_id uuid references companies(id),
      alias text not null,
      normalized_alias text not null,
      allow_fuzzy boolean not null default false,
      needs_context boolean not null default false,
      created_at timestamptz not null default now()
    );
    create unique index skill_aliases_scope_uq on skill_aliases (coalesce(company_id, ${NONE}), normalized_alias);
    create index skill_aliases_norm_idx on skill_aliases (normalized_alias);
    create index skill_aliases_skill_idx on skill_aliases (skill_id);

    create table skill_relations (
      id uuid primary key default gen_random_uuid(),
      skill_id uuid not null references skills(id),
      related_skill_id uuid not null references skills(id),
      relation text not null check (relation in ('implies')),
      created_at timestamptz not null default now(),
      unique (skill_id, related_skill_id, relation),
      check (skill_id <> related_skill_id)
    );

    create table job_titles (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      name text not null,
      normalized_name text not null,
      aliases jsonb not null default '[]',
      family text not null,
      level text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create unique index job_titles_uq on job_titles (coalesce(company_id, ${NONE}), normalized_name);

    create table unknown_terms (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      term text not null,
      times_seen int not null default 1,
      last_seen_at timestamptz not null default now(),
      status text not null default 'new' check (status in ('new','added','ignored')),
      resolved_skill_id uuid references skills(id),
      created_at timestamptz not null default now()
    );
    create unique index unknown_terms_uq on unknown_terms (coalesce(company_id, ${NONE}), term);

    create trigger set_updated_at before update on skills for each row execute function app.set_updated_at();
    create trigger set_updated_at before update on job_titles for each row execute function app.set_updated_at();
  `);

  // Any change to the skill list raises its version, once per transaction, so old scores can say which list they used.
  // SECURITY DEFINER: people who may add a skill may not edit settings or companies.
  await knex.raw(`
    create function app.bump_skill_version() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
    declare
      v_company uuid;
      v_mark text;
    begin
      if tg_table_name <> 'skill_relations' then
        v_company := (case when tg_op = 'DELETE' then old.company_id else new.company_id end);
      end if;
      v_mark := txid_current() || '/' || coalesce(v_company::text, 'shared');
      if position(v_mark in coalesce(current_setting('app.skill_bumps', true), '')) = 0 then
        perform set_config('app.skill_bumps', coalesce(current_setting('app.skill_bumps', true), '') || ' ' || v_mark, true);
        if v_company is null then
          update settings set value = jsonb_set(value, '{value}', to_jsonb((value->>'value')::int + 1))
          where company_id is null and setting_key = 'skill_db_version';
        else
          update companies set skill_version = skill_version + 1 where id = v_company;
        end if;
      end if;
      return null;
    end $$;
    grant create on schema app to ats_definer;
    alter function app.bump_skill_version() owner to ats_definer;
    revoke create on schema app from ats_definer;
    grant usage on schema app to ats_definer;
    grant select, update on settings, companies to ats_definer;

    create trigger bump_skill_version after insert or update or delete on skills for each row execute function app.bump_skill_version();
    create trigger bump_skill_version after insert or update or delete on skill_aliases for each row execute function app.bump_skill_version();
    create trigger bump_skill_version after insert or update or delete on skill_relations for each row execute function app.bump_skill_version();
  `);

  for (const table of TABLES) {
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    `);
  }
  for (const table of ['skills', 'skill_aliases', 'job_titles']) {
    await knex.raw(`
      create policy scope_read on ${table} for select to ats_app using (company_id is null or company_id = app.cid() or app.role() = 'platform_owner');
      create policy company_write on ${table} to ats_app
        using (company_id = app.cid() and app.role() = 'superadmin') with check (company_id = app.cid() and app.role() = 'superadmin');
      create policy shared_write on ${table} to ats_app
        using (company_id is null and app.role() = 'platform_owner') with check (company_id is null and app.role() = 'platform_owner');
    `);
  }
  await knex.raw(`
    -- HR may add a missing skill while writing a campaign, but not change existing ones.
    create policy inline_add on skills for insert to ats_app with check (company_id = app.cid() and app.is_staff());
    create policy inline_add on skill_aliases for insert to ats_app with check (company_id = app.cid() and app.is_staff());
    create policy relations_read on skill_relations for select to ats_app using (true);
    create policy relations_write on skill_relations to ats_app using (app.role() = 'platform_owner') with check (app.role() = 'platform_owner');
    create policy terms_system on unknown_terms to ats_app
      using (app.role() = 'system' and company_id is not distinct from app.cid()) with check (app.role() = 'system' and company_id is not distinct from app.cid());
    create policy terms_platform on unknown_terms to ats_app using (app.role() = 'platform_owner') with check (app.role() = 'platform_owner');
  `);
}

export async function down(knex) {
  await knex.raw(`
    drop table unknown_terms, job_titles, skill_relations, skill_aliases, skills;
    drop function app.bump_skill_version();
  `);
}
