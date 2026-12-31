/** What the Platform Owner may see (05 §11.3), closing an account (CA-07.3) and what the nightly purge needs (05 §15). */
const HIDE_FILES = `(company_id is not null and deleted_at is null and (company_id = app.cid() or app.cid() is null) and app.can_see_resume(id))`;
const SHOW_FILES = `(company_id is not null and (company_id = app.cid() or app.cid() is null) and app.can_see_resume(id))`;
const readFiles = (using) => `drop policy company_read on resumes; create policy company_read on resumes for select to ats_app using ${using};`;

const MINE = `select a.id, a.company_id, a.campaign_id, c.title as job_title, co.name as company_name, c.apply_slug, a.submitted_at, a.stage, a.resume_id from applications a
      join company_candidates cc on cc.id = a.company_candidate_id
      join campaigns c on c.id = a.campaign_id
      join companies co on co.id = a.company_id
      where app.role() = 'candidate' and cc.user_id = app.uid()`;

export async function up(knex) {
  await knex.raw(`
    -- Campaigns hold no personal data. People only through the one application that was opened with a reason (D-06).
    create policy po_read on campaigns for select to ats_app using (app.role() = 'platform_owner');
    create policy po_read on applications for select to ats_app using (app.role() = 'platform_owner' and id = app.po_app());
    -- The inner query is limited by the policy on applications.
    create policy po_read on company_candidates for select to ats_app
      using (app.role() = 'platform_owner' and exists (select 1 from applications a where a.company_candidate_id = company_candidates.id));
    create policy po_read on consents for select to ats_app using (app.role() = 'platform_owner' and application_id = app.po_app());

    -- The files of someone who deleted their account wait for the purge where nobody can open them.
    ${readFiles(HIDE_FILES)}

    -- Excel files and data copies are made while the person waits and go straight to them. Nothing is stored, so there is nothing to keep track of.
    drop table file_exports;

    -- Only how long the company keeps data, and only a SuperAdmin of it. Everything else about a company belongs to the Platform Owner.
    create function app.set_retention(p_months int) returns void
    language sql security definer set search_path = public, app, pg_temp as $$
      update companies set retention_months = p_months where id = app.cid() and app.role() = 'superadmin'
    $$;

    -- Skills of companies that point at a shared one follow it when it is merged. Only the Platform Owner merges shared skills.
    create function app.follow_merge(p_from uuid, p_into uuid) returns void
    language plpgsql security definer set search_path = public, app, pg_temp as $$
    begin
      if app.role() is distinct from 'platform_owner' then raise exception 'only for the Platform Owner' using errcode = '42501'; end if;
      update skill_aliases set skill_id = p_into where skill_id = p_from and company_id is not null;
      update skills set merged_into_id = p_into where merged_into_id = p_from and company_id is not null;
    end $$;

    -- Closes the caller's own account in every company at once. Files, scores and history stay out of sight until purge_after.
    create function app.close_my_account() returns table (hidden_at timestamptz, purge_after timestamptz)
    language plpgsql security definer set search_path = public, app, pg_temp as $$
    declare
      v_user uuid := app.uid();
      v_people uuid[];
      v_apps uuid[];
      v_until timestamptz;
    begin
      update users set status = 'deactivated' where id = v_user and status = 'active' and app.role() = 'candidate';
      if not found then raise exception 'only for a candidate with an open account' using errcode = '42501'; end if;

      select coalesce(array_agg(cc.id), '{}') into v_people from company_candidates cc where cc.user_id = v_user;
      select coalesce(array_agg(a.id), '{}') into v_apps from applications a where a.company_candidate_id = any(v_people);

      insert into deletion_requests (user_id, company_candidate_id, company_id, hidden_at, purge_after, status)
      select v_user, cc.id, cc.company_id, now(), now() + make_interval(months => co.retention_months), 'hidden'
      from company_candidates cc join companies co on co.id = cc.company_id where cc.id = any(v_people);
      -- The account goes with the last company that still keeps something. With none, after a month.
      select coalesce(max(d.purge_after), now() + interval '1 month') into v_until from deletion_requests d where d.user_id = v_user;
      insert into deletion_requests (user_id, hidden_at, purge_after, status) values (v_user, now(), v_until, 'hidden');

      with left_now as (
        update applications a set stage = 'withdrawn', stage_changed_at = now() from applications was
        where was.id = a.id and a.id = any(v_apps) and a.stage not in ('selected', 'rejected', 'withdrawn') returning a.id, a.company_id, was.stage)
      insert into stage_history (company_id, application_id, from_stage, to_stage, moved_by, reason)
      select company_id, id, stage, 'withdrawn', v_user, 'Account deleted' from left_now;

      update consents set withdrawn_at = now() where user_id = v_user and withdrawn_at is null;
      update company_candidates set full_name = 'Deleted candidate', email = null, email_hash = null, phone = null, status = 'deleted' where id = any(v_people);
      update resumes set deleted_at = now() where owner_user_id = v_user or id in (
        select a.resume_id from applications a where a.id = any(v_apps)
        union select i.resume_id from bulk_upload_items i where i.application_id = any(v_apps) or i.duplicate_of_application_id = any(v_apps));
      -- File names and notifications often hold the person's name.
      update bulk_upload_items set file_name = 'Deleted candidate' where application_id = any(v_apps) or duplicate_of_application_id = any(v_apps);
      delete from notifications n using unnest(v_apps) as a(id) where n.link like '/app/applications/' || a.id || '%';

      insert into audit_logs (company_id, actor_id, actor_role, action, entity_type, entity_id)
      select cc.company_id, v_user, 'candidate', 'account.deleted', 'company_candidate', cc.id from company_candidates cc where cc.id = any(v_people)
      union all select null, v_user, 'candidate', 'account.deleted', 'user', v_user;
      return query select now(), v_until;
    end $$;

    grant update (status) on users to ats_definer;
    grant select, insert on deletion_requests to ats_definer;
    grant update (stage, stage_changed_at, updated_at) on applications to ats_definer;
    grant insert on stage_history to ats_definer;
    grant select, update on consents to ats_definer;
    grant update on company_candidates to ats_definer;
    grant update (deleted_at) on resumes to ats_definer;
    grant update (file_name, updated_at) on bulk_upload_items to ats_definer;
    grant delete on notifications to ats_definer;
    grant update (skill_id) on skill_aliases to ats_definer;
    grant select on skill_aliases to ats_definer;
    grant select (company_id, status, sent_at) on email_logs to ats_definer;
    grant update (merged_into_id, updated_at) on skills to ats_definer;

    grant create on schema app, public_api to ats_definer;
    alter function app.set_retention(int) owner to ats_definer;
    alter function app.follow_merge(uuid, uuid) owner to ats_definer;
    alter function app.close_my_account() owner to ats_definer;

    -- The purge leaves one line per company in its audit log.
    grant insert on audit_logs to ats_purge;

    -- Read as ats_definer, so each says itself that only the Platform Owner gets rows. No names or contact details of candidates.
    set local role ats_definer;
    create view public_api.po_campaigns with (security_barrier) as
      select c.id, c.company_id, co.name as company_name, c.title, c.status, c.location, c.start_date::text as starts, c.end_date::text as ends, c.created_at, u.full_name as owner_name,
             n.applicants, n.shortlisted, n.selected
      from campaigns c
      join companies co on co.id = c.company_id
      join users u on u.id = c.owner_id
      cross join lateral (select count(*) filter (where a.stage <> 'withdrawn')::int as applicants, count(*) filter (where a.stage = 'shortlisted')::int as shortlisted,
                                 count(*) filter (where a.stage = 'selected')::int as selected from applications a where a.campaign_id = c.id) n
      where app.role() = 'platform_owner';

    create view public_api.po_applications with (security_barrier) as
      select a.id, a.campaign_id, a.submitted_at, a.stage, a.source, s.total as jd_match
      from applications a left join scores s on s.application_id = a.id and s.type = 'jd_match' and s.is_current
      where app.role() = 'platform_owner';

    create view public_api.po_skill_usage with (security_barrier) as
      select coalesce(s.merged_into_id, s.id) as skill_id, count(distinct c.company_id)::int as companies, count(distinct c.id)::int as campaigns
      from campaigns c join campaign_skills cs on cs.version_id = c.current_version_id join skills s on s.id = cs.skill_id
      where app.role() = 'platform_owner' group by 1;

    -- The same view with the candidate's own answers, for the copy of their data.
    create or replace view public_api.my_applications with (security_barrier) as
      ${MINE.replace(' from', ', a.notice_period_days, a.current_ctc, a.expected_ctc from')};

    -- What happened in each company between two days, both optional and counted where the company is (G-16).
    create function public_api.po_activity(p_from date, p_to date)
    returns table (id uuid, name text, status text, campaigns_created int, applicants int, stage_moves int, emails_sent int)
    language sql stable security definer set search_path = public, app, pg_temp as $$
      select co.id, co.name, co.status,
        (select count(*)::int from campaigns x where x.company_id = co.id and x.created_at >= r.starts and x.created_at < r.ends),
        (select count(*)::int from applications x where x.company_id = co.id and x.submitted_at >= r.starts and x.submitted_at < r.ends),
        (select count(*)::int from stage_history x where x.company_id = co.id and x.from_stage is not null and x.to_stage <> 'withdrawn' and x.moved_at >= r.starts and x.moved_at < r.ends),
        (select count(*)::int from email_logs x where x.company_id = co.id and x.status = 'sent' and x.sent_at >= r.starts and x.sent_at < r.ends)
      from companies co
      cross join lateral (select coalesce(app.closes_at(p_from - 1, co.timezone), '-infinity') as starts, coalesce(app.closes_at(p_to, co.timezone), 'infinity') as ends) r
      where app.role() = 'platform_owner'
      order by lower(co.name)
    $$;
    revoke execute on function public_api.po_activity(date, date) from public;
    grant execute on function public_api.po_activity(date, date) to ats_app;
    grant select on public_api.po_campaigns, public_api.po_applications, public_api.po_skill_usage to ats_app;
    reset role;
    revoke create on schema app, public_api from ats_definer;
  `);
}

export async function down(knex) {
  await knex.raw(`
    set local role ats_definer;
    drop function public_api.po_activity(date, date);
    drop view public_api.po_skill_usage, public_api.po_applications, public_api.po_campaigns;
    drop function app.close_my_account(), app.follow_merge(uuid, uuid), app.set_retention(int);
    drop view public_api.my_applications;
    reset role;
    grant create on schema public_api to ats_definer;
    set local role ats_definer;
    create view public_api.my_applications with (security_barrier) as ${MINE};
    grant select on public_api.my_applications to ats_app;
    reset role;
    revoke create on schema public_api from ats_definer;
    revoke insert on audit_logs from ats_purge;
    ${readFiles(SHOW_FILES)}
    drop policy po_read on consents;
    drop policy po_read on company_candidates;
    drop policy po_read on applications;
    drop policy po_read on campaigns;

    create table file_exports (
      id uuid primary key default gen_random_uuid(),
      company_id uuid references companies(id),
      user_id uuid not null references users(id),
      kind text not null check (kind in ('campaign_xlsx','candidate_data')),
      campaign_id uuid,
      storage_key text,
      status text not null default 'queued' check (status in ('queued','ready','failed','expired')),
      expires_at timestamptz,
      created_at timestamptz not null default now(),
      constraint file_exports_campaign_fk foreign key (company_id, campaign_id) references campaigns(company_id, id)
    );
    alter table file_exports enable row level security;
    alter table file_exports force row level security;
    create policy owner_login on file_exports to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
  `);
}
