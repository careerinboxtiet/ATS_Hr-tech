/**
 * Campaigns (05 §6) and who may see them (05 §3).
 * The description lives on the campaign, not on the version: rewording it changes no score (HR-03.1).
 * The version keeps the title it was made with, because the title is scored and must not change under old scores (INV-02).
 */
const TABLES = ['campaigns', 'campaign_versions', 'campaign_skills', 'campaign_members', 'campaign_pins'];

export async function up(knex) {
  await knex.raw(`
    create table campaigns (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null references companies(id),
      created_by uuid not null references users(id),
      owner_id uuid not null references users(id),
      title text not null,
      department text,
      location text,
      openings int not null default 1 check (openings > 0),
      jd_text text not null default '',
      start_date date,
      end_date date,
      apply_slug text unique,
      status text not null default 'draft' check (status in ('draft','active','closed')),
      visibility text not null default 'public' check (visibility in ('public','link_only')),
      current_version_id uuid,
      ctc_mode text not null default 'optional' check (ctc_mode in ('required','optional','hidden')),
      notice_period_mode text not null default 'required' check (notice_period_mode in ('required','optional','hidden')),
      published_at timestamptz,
      closed_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (company_id, id),
      check (end_date is null or start_date is null or end_date >= start_date),
      check (status <> 'active' or apply_slug is not null)
    );
    create index campaigns_status_idx on campaigns (company_id, status, end_date);

    create table campaign_versions (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      campaign_id uuid not null,
      version_no int not null,
      title text not null,
      min_months int not null default 0 check (min_months >= 0),
      max_months int check (max_months is null or max_months >= min_months),
      is_fresher_job boolean not null default false,
      degree_required boolean not null default false,
      degree_rule jsonb not null default '{}',
      keywords jsonb not null default '[]',
      weights jsonb not null,
      first_used_at timestamptz,
      created_by uuid not null references users(id),
      created_at timestamptz not null default now(),
      unique (company_id, id),
      unique (campaign_id, version_no),
      foreign key (company_id, campaign_id) references campaigns(company_id, id)
    );
    alter table campaigns add constraint campaigns_version_fk foreign key (company_id, current_version_id)
      references campaign_versions(company_id, id) deferrable initially deferred;

    create table campaign_skills (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      version_id uuid not null,
      skill_id uuid not null references skills(id),
      importance text not null check (importance in ('required','preferred')),
      needs_review boolean not null default false,
      created_at timestamptz not null default now(),
      unique (version_id, skill_id),
      foreign key (company_id, version_id) references campaign_versions(company_id, id) on delete cascade
    );
    create index campaign_skills_skill_idx on campaign_skills (skill_id);

    create table campaign_members (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      campaign_id uuid not null,
      user_id uuid not null references users(id),
      added_by uuid not null references users(id),
      created_at timestamptz not null default now(),
      unique (campaign_id, user_id),
      foreign key (company_id, campaign_id) references campaigns(company_id, id)
    );
    create index campaign_members_user_idx on campaign_members (user_id, campaign_id);

    create table campaign_pins (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      campaign_id uuid not null,
      user_id uuid not null references users(id),
      created_at timestamptz not null default now(),
      unique (campaign_id, user_id),
      foreign key (company_id, campaign_id) references campaigns(company_id, id)
    );

    create trigger set_updated_at before update on campaigns for each row execute function app.set_updated_at();

    -- The form checks this too. Here it holds for every path that could store a version.
    create function app.check_weights() returns trigger language plpgsql as $$
    declare
      v_keys text[];
      v_total numeric;
    begin
      select array_agg(key order by key), sum((value #>> '{}')::numeric) into v_keys, v_total from jsonb_each(new.weights);
      if v_keys is distinct from array['education','experience','hard_skills','job_title','keywords','soft_skills']
         or v_total <> 100 or (new.weights->>'hard_skills')::numeric <= 0
         or exists (select 1 from jsonb_each_text(new.weights) where value !~ '^[0-9]{1,3}$') then
        raise exception 'weights must be six whole numbers that total 100, with hard skills above 0' using errcode = '23514';
      end if;
      return new;
    end $$;
    create trigger check_weights before insert or update of weights on campaign_versions for each row execute function app.check_weights();

    -- A version that produced a score never changes and never goes away.
    create function app.lock_used_version() returns trigger language plpgsql as $$
    begin
      if old.first_used_at is not null and (tg_op = 'DELETE' or to_jsonb(new) - 'first_used_at' <> to_jsonb(old) - 'first_used_at') then
        raise exception 'a used campaign version never changes' using errcode = '42501';
      end if;
      return case when tg_op = 'DELETE' then old else new end;
    end $$;
    create trigger lock_used_version before update or delete on campaign_versions for each row execute function app.lock_used_version();

    create function app.is_admin() returns boolean language sql stable as $$ select app.role() in ('superadmin', 'head_hr', 'system') $$;
    create function app.po_app() returns uuid language sql stable as $$ select nullif(current_setting('app.po_application_id', true), '')::uuid $$;
    -- Applications close when end_date is over in the company's time zone.
    create function app.closes_at(d date, tz text) returns timestamptz language sql stable as $$ select ((d + 1)::timestamp at time zone tz) $$;

    create function app.can_see_campaign(p_campaign uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from campaigns c where c.id = p_campaign and c.company_id = app.cid()
        and (app.is_admin() or (app.is_staff() and (c.owner_id = app.uid()
             or exists (select 1 from campaign_members m where m.campaign_id = c.id and m.user_id = app.uid())))))
    $$;

    -- The same rule as a list, so a query over many rows works it out once instead of once per row.
    create function app.visible_campaigns() returns setof uuid
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select c.id from campaigns c where c.company_id = app.cid()
        and (app.is_admin() or (app.is_staff() and (c.owner_id = app.uid()
             or exists (select 1 from campaign_members m where m.campaign_id = c.id and m.user_id = app.uid()))))
    $$;

    grant select on campaigns, campaign_versions, campaign_skills, campaign_members, skills to ats_definer;
    grant create on schema app to ats_definer;
    alter function app.can_see_campaign(uuid) owner to ats_definer;
    alter function app.visible_campaigns() owner to ats_definer;
    revoke create on schema app from ats_definer;

    revoke update on campaign_versions, campaign_skills from ats_app;
    revoke delete on campaign_skills, campaigns from ats_app;
    grant update (first_used_at) on campaign_versions to ats_app;
  `);
  for (const table of TABLES) {
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    `);
  }
  await knex.raw(`
    create policy staff_read on campaigns for select to ats_app using (company_id = app.cid() and app.can_see_campaign(id));
    create policy staff_insert on campaigns for insert to ats_app with check (company_id = app.cid() and app.is_staff() and created_by = app.uid());
    create policy staff_update on campaigns for update to ats_app using (company_id = app.cid() and app.can_see_campaign(id)) with check (company_id = app.cid());

    create policy staff_all on campaign_versions to ats_app
      using (company_id = app.cid() and app.can_see_campaign(campaign_id)) with check (company_id = app.cid() and app.can_see_campaign(campaign_id));
    create policy staff_all on campaign_skills to ats_app
      using (company_id = app.cid() and exists (select 1 from campaign_versions v where v.id = version_id))
      with check (company_id = app.cid() and exists (select 1 from campaign_versions v where v.id = version_id));

    create policy staff_read on campaign_members for select to ats_app using (company_id = app.cid() and app.can_see_campaign(campaign_id));
    create policy admin_write on campaign_members to ats_app
      using (company_id = app.cid() and app.is_admin()) with check (company_id = app.cid() and app.is_admin());
    create policy own_pins on campaign_pins to ats_app
      using (company_id = app.cid() and user_id = app.uid())
      with check (company_id = app.cid() and user_id = app.uid() and app.can_see_campaign(campaign_id));
  `);
}

export async function down(knex) {
  await knex.raw(`
    alter table campaigns drop constraint campaigns_version_fk;
    drop table campaign_pins, campaign_members, campaign_skills, campaign_versions, campaigns;
    drop function app.can_see_campaign(uuid), app.visible_campaigns(), app.closes_at(date, text), app.po_app(), app.is_admin(), app.lock_used_version(), app.check_weights();
  `);
}
