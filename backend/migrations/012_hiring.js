/** People, applications, stages and notes (05 §7), what staff may read of resumes and scores (05 §11.2), and the public views (05 §11.3). */
const TABLES = ['company_candidates', 'applications', 'stage_history', 'notes'];
const PARSE_CHILDREN = ['parsed_fields', 'resume_experiences', 'resume_educations', 'resume_skills'];

export async function up(knex) {
  await knex.raw(`
    create table company_candidates (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null references companies(id),
      user_id uuid references users(id),
      full_name text not null,
      email text,
      email_hash text,
      phone text,
      status text not null default 'active' check (status in ('active','deleted')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (company_id, id)
    );
    comment on column company_candidates.email is 'encrypted by the app';
    comment on column company_candidates.phone is 'encrypted by the app';
    create unique index company_candidates_email_uq on company_candidates (company_id, email_hash) where email_hash is not null;
    create unique index company_candidates_user_uq on company_candidates (company_id, user_id) where user_id is not null;

    create table applications (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      campaign_id uuid not null,
      company_candidate_id uuid not null,
      resume_id uuid not null references resumes(id),
      source text not null check (source in ('link','bulk')),
      resume_source_note text,
      stage text not null default 'applied' check (stage in ('applied','screened','shortlisted','interview','selected','rejected','on_hold','withdrawn')),
      stage_changed_at timestamptz not null default now(),
      notice_period_days int check (notice_period_days >= 0),
      current_ctc text,
      expected_ctc text,
      submitted_at timestamptz not null default now(),
      as_of_date date not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (company_id, id),
      constraint applications_once_uq unique (campaign_id, company_candidate_id),
      foreign key (company_id, campaign_id) references campaigns(company_id, id),
      foreign key (company_id, company_candidate_id) references company_candidates(company_id, id)
    );
    comment on column applications.current_ctc is 'encrypted by the app';
    comment on column applications.expected_ctc is 'encrypted by the app';
    create index applications_stage_idx on applications (company_id, campaign_id, stage);
    create index applications_person_idx on applications (company_candidate_id);
    create index applications_resume_idx on applications (resume_id);

    create table stage_history (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      application_id uuid not null,
      from_stage text,
      to_stage text not null,
      moved_by uuid references users(id),
      reason text,
      moved_at timestamptz not null default clock_timestamp(),
      created_at timestamptz not null default now(),
      foreign key (company_id, application_id) references applications(company_id, id),
      -- Only the first row, written when the application arrives, may have no person behind it (INV-05).
      check (moved_by is not null or (from_stage is null and to_stage = 'applied'))
    );
    create index stage_history_idx on stage_history (application_id, moved_at);

    create table notes (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      application_id uuid not null,
      author_id uuid not null references users(id),
      body text not null check (length(body) between 1 and 5000),
      visibility text not null default 'private' check (visibility in ('private','shared')),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      foreign key (company_id, application_id) references applications(company_id, id)
    );
    create index notes_application_idx on notes (application_id);

    create trigger set_updated_at before update on company_candidates for each row execute function app.set_updated_at();
    create trigger set_updated_at before update on applications for each row execute function app.set_updated_at();
    create trigger set_updated_at before update on notes for each row execute function app.set_updated_at();

    alter table consents add constraint consents_person_fk foreign key (company_id, company_candidate_id) references company_candidates(company_id, id);
    alter table consents add constraint consents_application_fk foreign key (company_id, application_id) references applications(company_id, id);
    create index consents_application_idx on consents (application_id) where application_id is not null;
    alter table deletion_requests add constraint deletion_requests_person_fk foreign key (company_candidate_id) references company_candidates(id);
    alter table email_logs add constraint email_logs_application_fk foreign key (company_id, application_id) references applications(company_id, id);
    create index email_logs_application_idx on email_logs (application_id) where application_id is not null;
    alter table file_exports add constraint file_exports_campaign_fk foreign key (company_id, campaign_id) references campaigns(company_id, id);

    -- Full-time months on the application's own date. Kept with the score, so the list can filter and sort on it.
    alter table scores add column experience_months int;
    alter table scores add constraint scores_application_fk foreign key (company_id, application_id) references applications(company_id, id);
    alter table scores add constraint scores_version_fk foreign key (company_id, campaign_version_id) references campaign_versions(company_id, id);
    create index scores_rank_idx on scores (company_id, campaign_version_id, type, total desc) where is_current;

    create function app.can_see_application(p_app uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from applications a where a.id = p_app and app.can_see_campaign(a.campaign_id))
          or (app.role() = 'platform_owner' and p_app = app.po_app())
    $$;
    create function app.is_my_application(p_app uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select app.role() = 'candidate' and exists (
        select 1 from applications a join company_candidates cc on cc.id = a.company_candidate_id where a.id = p_app and cc.user_id = app.uid())
    $$;
    create function app.can_see_resume(p_resume uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from applications a where a.resume_id = p_resume and (app.can_see_application(a.id) or app.is_my_application(a.id)))
    $$;
    create function app.can_see_parse(p_parse uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from resume_parses p where p.id = p_parse and app.can_see_resume(p.resume_id))
    $$;
    create function app.can_see_score(p_score uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from scores s where s.id = p_score and (app.can_see_application(s.application_id) or app.is_my_application(s.application_id)))
    $$;
    create function app.can_see_part(p_part uuid) returns boolean
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select exists (select 1 from score_parts p where p.id = p_part and app.can_see_score(p.score_id))
    $$;

    -- The same person's other applications in this company, also in campaigns the reader cannot open (HR-12.1). Facts only, no notes.
    create function app.past_applications(p_app uuid)
    returns table (application_id uuid, job_title text, submitted_at timestamptz, stage text, jd_match int, quality int, can_open boolean)
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select o.id, c.title, o.submitted_at, o.stage,
             (select s.total from scores s where s.application_id = o.id and s.type = 'jd_match' and s.is_current),
             (select s.total from scores s where s.application_id = o.id and s.type = 'quality' and s.is_current),
             app.can_see_campaign(o.campaign_id)
      from applications a
      join applications o on o.company_candidate_id = a.company_candidate_id and o.id <> a.id
      join campaigns c on c.id = o.campaign_id
      where a.id = p_app and a.company_id = app.cid() and app.can_see_application(a.id)
      order by o.submitted_at desc
    $$;

    -- Runs every hour for all companies. Submissions are refused at the exact end time whether or not this has run (HR-02.4).
    create function app.close_ended_campaigns() returns int
    language plpgsql security definer set search_path = public, app, pg_temp as $$
    declare v_count int;
    begin
      with ended as (
        update campaigns c set status = 'closed', closed_at = now() from companies co
        where co.id = c.company_id and c.status = 'active' and now() >= app.closes_at(c.end_date, co.timezone)
        returning c.id, c.company_id)
      insert into audit_logs (company_id, actor_role, action, entity_type, entity_id, before, after)
      select company_id, 'system', 'campaign.closed', 'campaign', id, '{"status":"active"}', '{"status":"closed"}' from ended;
      get diagnostics v_count = row_count;
      return v_count;
    end $$;

    grant select on company_candidates, applications, stage_history, resumes, resume_parses, scores, score_parts to ats_definer;
    grant update (status, closed_at, updated_at) on campaigns to ats_definer;
    grant insert on audit_logs to ats_definer;
    grant create on schema app to ats_definer;
    alter function app.can_see_application(uuid) owner to ats_definer;
    alter function app.is_my_application(uuid) owner to ats_definer;
    alter function app.can_see_resume(uuid) owner to ats_definer;
    alter function app.can_see_parse(uuid) owner to ats_definer;
    alter function app.can_see_score(uuid) owner to ats_definer;
    alter function app.can_see_part(uuid) owner to ats_definer;
    alter function app.past_applications(uuid) owner to ats_definer;
    alter function app.close_ended_campaigns() owner to ats_definer;
    revoke create on schema app from ats_definer;

    revoke update, delete on stage_history from ats_app;
    revoke delete on applications, company_candidates from ats_app;
  `);
  for (const table of TABLES) {
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    `);
  }
  await knex.raw(`
    create policy staff_read on company_candidates for select to ats_app
      using (company_id = app.cid() and app.is_staff() and (app.is_admin() or exists (select 1 from applications a where a.company_candidate_id = company_candidates.id)));
    create policy system_write on company_candidates to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');

    create policy staff_read on applications for select to ats_app using (company_id = app.cid() and campaign_id in (select app.visible_campaigns()));
    create policy staff_update on applications for update to ats_app
      using (company_id = app.cid() and campaign_id in (select app.visible_campaigns())) with check (company_id = app.cid() and campaign_id in (select app.visible_campaigns()));
    create policy system_insert on applications for insert to ats_app with check (company_id = app.cid() and app.role() = 'system');

    create policy staff_all on stage_history to ats_app
      using (company_id = app.cid() and app.can_see_application(application_id))
      with check (company_id = app.cid() and app.can_see_application(application_id) and (moved_by = app.uid() or (moved_by is null and app.role() = 'system')));

    -- Nobody but staff ever reaches a note: a candidate and the Platform Owner have no company.
    create policy notes_read on notes for select to ats_app
      using (company_id = app.cid() and app.is_staff() and app.can_see_application(application_id)
             and (author_id = app.uid() or app.role() in ('superadmin', 'head_hr') or visibility = 'shared'));
    create policy notes_insert on notes for insert to ats_app
      with check (company_id = app.cid() and app.is_staff() and author_id = app.uid() and app.can_see_application(application_id));
    create policy notes_update on notes for update to ats_app
      using (company_id = app.cid() and author_id = app.uid() and app.can_see_application(application_id)) with check (company_id = app.cid() and author_id = app.uid());

    create policy email_logs_staff on email_logs for select to ats_app
      using (app.is_staff() and company_id = app.cid() and app.can_see_application(application_id));

    create policy company_read on resumes for select to ats_app
      using (company_id is not null and (company_id = app.cid() or app.cid() is null) and app.can_see_resume(id));
    create policy company_system on resumes to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
    -- Staff read parses by the hundred in a ranked list, so this one asks the table and not a function (AC-HR-04-9).
    create policy staff_read on resume_parses for select to ats_app
      using (company_id = app.cid() and exists (select 1 from applications a where a.resume_id = resume_parses.resume_id));
    create policy company_read on resume_parses for select to ats_app
      using (company_id is not null and app.cid() is null and app.can_see_resume(resume_id));
    create policy system_write on resume_parses to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
    create policy company_write on resume_parses for update to ats_app
      using (company_id = app.cid() and app.is_staff() and exists (select 1 from applications a where a.resume_id = resume_parses.resume_id))
      with check (company_id = app.cid() and app.is_staff());

    -- The inner query is limited by the policy on applications.
    create policy staff_read on scores for select to ats_app
      using (company_id = app.cid() and exists (select 1 from applications a where a.id = application_id));
    create policy application_read on scores for select to ats_app
      using (app.cid() is null and company_id is not null and (app.can_see_application(application_id) or app.is_my_application(application_id)));
    create policy company_system on scores to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
    create policy application_read on score_parts for select to ats_app using (company_id is not null and app.can_see_score(score_id));
    create policy company_system on score_parts to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
    create policy application_read on score_evidence for select to ats_app using (company_id is not null and app.can_see_part(score_part_id));
    create policy company_system on score_evidence to ats_app
      using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
  `);
  for (const table of PARSE_CHILDREN) {
    await knex.raw(`
      create policy company_read on ${table} for select to ats_app
        using (company_id is not null and app.cid() is null and app.can_see_parse(parse_id));
      create policy staff_read on ${table} for select to ats_app
        using (company_id = app.cid() and exists (select 1 from resume_parses p where p.id = parse_id));
      create policy system_write on ${table} to ats_app
        using (company_id = app.cid() and app.role() = 'system') with check (company_id = app.cid() and app.role() = 'system');
      create policy staff_insert on ${table} for insert to ats_app
        with check (company_id = app.cid() and app.is_staff() and exists (select 1 from resume_parses p where p.id = parse_id));
      create policy staff_update on ${table} for update to ats_app
        using (company_id = app.cid() and app.is_staff() and exists (select 1 from resume_parses p where p.id = parse_id)) with check (company_id = app.cid() and app.is_staff());
      create policy staff_delete on ${table} for delete to ats_app
        using (company_id = app.cid() and app.is_staff() and exists (select 1 from resume_parses p where p.id = parse_id));
    `);
  }

  // Read as ats_definer, so they skip row-level security and must say themselves what may be seen and by whom.
  await knex.raw(`
    create schema public_api;
    grant usage on schema public_api to ats_app;
    grant usage on schema public_api to ats_definer;

    create view public_api.public_jobs with (security_barrier) as
      select c.apply_slug, c.title, c.location, c.department, c.start_date, c.end_date, c.visibility, c.jd_text, c.notice_period_mode, c.ctc_mode, c.published_at,
             co.name as company_name, v.min_months, v.max_months, v.is_fresher_job,
             case when c.status <> 'active' or co.status <> 'active' or now() >= app.closes_at(c.end_date, co.timezone) then 'closed'
                  when c.start_date > (now() at time zone co.timezone)::date then 'not_started'
                  else 'open' end as apply_state
      from campaigns c
      join companies co on co.id = c.company_id
      join campaign_versions v on v.id = c.current_version_id
      where c.status <> 'draft';

    create view public_api.public_job_skills with (security_barrier) as
      select c.apply_slug, s.name, cs.importance
      from campaigns c
      join campaign_skills cs on cs.version_id = c.current_version_id
      join skills s on s.id = cs.skill_id
      where c.status <> 'draft';

    -- What a candidate may know about their own applications. No rank, count, reason or name of who moved them (INV-11).
    create view public_api.my_applications with (security_barrier) as
      select a.id, a.company_id, a.campaign_id, c.title as job_title, co.name as company_name, c.apply_slug, a.submitted_at, a.stage, a.resume_id
      from applications a
      join company_candidates cc on cc.id = a.company_candidate_id
      join campaigns c on c.id = a.campaign_id
      join companies co on co.id = a.company_id
      where app.role() = 'candidate' and cc.user_id = app.uid();
    create view public_api.my_application_stages with (security_barrier) as
      select h.application_id, h.to_stage as stage, h.moved_at as at
      from stage_history h
      join applications a on a.id = h.application_id
      join company_candidates cc on cc.id = a.company_candidate_id
      where app.role() = 'candidate' and cc.user_id = app.uid();

    create view public_api.po_company_counts with (security_barrier) as
      select co.id as company_id, (select count(*)::int from campaigns c where c.company_id = co.id) as campaigns,
             (select count(*)::int from applications a where a.company_id = co.id) as applicants
      from companies co where app.role() = 'platform_owner';

    grant create on schema public_api to ats_definer;
    alter view public_api.public_jobs owner to ats_definer;
    alter view public_api.public_job_skills owner to ats_definer;
    alter view public_api.my_applications owner to ats_definer;
    alter view public_api.my_application_stages owner to ats_definer;
    alter view public_api.po_company_counts owner to ats_definer;
    revoke create on schema public_api from ats_definer;
    set local role ats_definer;
    grant select on public_api.public_jobs, public_api.public_job_skills, public_api.my_applications, public_api.my_application_stages, public_api.po_company_counts to ats_app;
    reset role;

    -- The apply link is the secret. It tells the apply service which company to act in, and nothing else.
    create function public_api.apply_target(p_slug text) returns table (campaign_id uuid, company_id uuid)
    language sql stable security definer set search_path = public, pg_temp as $$ select id, company_id from campaigns where apply_slug = p_slug and status <> 'draft' $$;
    grant create on schema public_api to ats_definer;
    alter function public_api.apply_target(text) owner to ats_definer;
    revoke create on schema public_api from ats_definer;
  `);
}

export async function down(knex) {
  await knex.raw(`drop schema public_api cascade;`);
  for (const table of ['resumes', 'resume_parses', ...PARSE_CHILDREN, 'scores', 'score_parts', 'score_evidence']) {
    await knex.raw(`
      ${['company_read', 'company_write', 'company_system', 'system_write', 'staff_read', 'staff_insert', 'staff_update', 'staff_delete', 'application_read'].map((name) => `drop policy if exists ${name} on ${table};`).join(' ')}
    `);
  }
  await knex.raw(`
    -- What belongs to an application goes with it. Left behind, it would stop this migration from running again.
    delete from scores where application_id is not null;
    delete from email_logs where application_id is not null;
    delete from consents where company_candidate_id is not null or application_id is not null;
    delete from deletion_requests where company_candidate_id is not null;
    delete from file_exports where campaign_id is not null;
    drop policy email_logs_staff on email_logs;
    alter table scores drop constraint scores_application_fk, drop constraint scores_version_fk, drop column experience_months;
    drop index scores_rank_idx;
    alter table file_exports drop constraint file_exports_campaign_fk;
    alter table email_logs drop constraint email_logs_application_fk;
    drop index email_logs_application_idx;
    alter table deletion_requests drop constraint deletion_requests_person_fk;
    alter table consents drop constraint consents_person_fk, drop constraint consents_application_fk;
    drop index consents_application_idx;
    drop table notes, stage_history, applications, company_candidates cascade;
    drop function app.close_ended_campaigns(), app.past_applications(uuid), app.can_see_part(uuid), app.can_see_score(uuid), app.can_see_parse(uuid),
      app.can_see_resume(uuid), app.is_my_application(uuid), app.can_see_application(uuid);
  `);
}
