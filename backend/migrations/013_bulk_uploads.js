/** Resumes uploaded by staff (05 §8). A file that has not become an application yet is still visible to the people of its campaign. */
const TABLES = ['bulk_uploads', 'bulk_upload_items'];

const canSeeResume = (bulk) => `
  create or replace function app.can_see_resume(p_resume uuid) returns boolean
  language sql stable security definer set search_path = public, app, pg_temp as $$
    select exists (select 1 from applications a where a.resume_id = p_resume and (app.can_see_application(a.id) or app.is_my_application(a.id)))${bulk}
  $$;`;

export async function up(knex) {
  await knex.raw(`
    create table bulk_uploads (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      campaign_id uuid not null,
      uploaded_by uuid not null references users(id),
      source_note text not null check (length(source_note) between 2 and 300),
      kind text not null check (kind in ('files','zip')),
      total int not null check (total between 1 and 500),
      status text not null check (status in ('expanding','processing','finished','failed')),
      failure_reason text,
      finished_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (company_id, id),
      foreign key (company_id, campaign_id) references campaigns(company_id, id)
    );
    create index bulk_uploads_campaign_idx on bulk_uploads (campaign_id, created_at desc);

    create table bulk_upload_items (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null,
      bulk_upload_id uuid not null,
      file_name text not null,
      resume_id uuid references resumes(id) on delete set null,
      application_id uuid,
      duplicate_of_application_id uuid,
      status text not null default 'queued' check (status in ('queued','done','duplicate','needs_attention','failed','discarded')),
      reason text check (reason in ('not_pdf_docx','too_large','locked','damaged','too_many_pages','old_doc','unreadable_scan','unreadable_garbled',
                                    'no_email','duplicate_email','duplicate_file','timeout','error')),
      resolved_by uuid references users(id),
      resolved_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      foreign key (company_id, bulk_upload_id) references bulk_uploads(company_id, id),
      foreign key (company_id, application_id) references applications(company_id, id),
      foreign key (company_id, duplicate_of_application_id) references applications(company_id, id),
      check (status <> 'done' or application_id is not null)
    );
    -- A new application is scored within seconds. One that still has no score after two minutes needs a person.
    create function app.waits_too_long(p_app uuid, p_stage text, p_submitted timestamptz) returns boolean language sql stable as $$
      select p_stage <> 'withdrawn' and p_submitted < now() - interval '2 minutes'
         and not exists (select 1 from scores s where s.application_id = p_app and s.type = 'jd_match' and s.is_current)
    $$;

    create index bulk_items_upload_idx on bulk_upload_items (bulk_upload_id, status);
    create index bulk_items_resume_idx on bulk_upload_items (resume_id) where resume_id is not null;

    create trigger set_updated_at before update on bulk_uploads for each row execute function app.set_updated_at();
    create trigger set_updated_at before update on bulk_upload_items for each row execute function app.set_updated_at();
    revoke delete on bulk_uploads, bulk_upload_items from ats_app;

    grant select on bulk_uploads, bulk_upload_items to ats_definer;
    grant create on schema app to ats_definer;
    set local role ats_definer;
    ${canSeeResume(`
        or exists (select 1 from bulk_upload_items i join bulk_uploads b on b.id = i.bulk_upload_id where i.resume_id = p_resume and app.can_see_campaign(b.campaign_id))`)}
    reset role;
    revoke create on schema app from ats_definer;
  `);
  for (const table of TABLES) {
    await knex.raw(`
      alter table ${table} enable row level security;
      alter table ${table} force row level security;
      create policy owner_login on ${table} to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    `);
  }
  await knex.raw(`
    create policy staff_all on bulk_uploads to ats_app
      using (company_id = app.cid() and campaign_id in (select app.visible_campaigns())) with check (company_id = app.cid() and campaign_id in (select app.visible_campaigns()));
    -- The inner query is limited by the policy on bulk_uploads.
    create policy staff_all on bulk_upload_items to ats_app
      using (company_id = app.cid() and exists (select 1 from bulk_uploads b where b.id = bulk_upload_id))
      with check (company_id = app.cid() and exists (select 1 from bulk_uploads b where b.id = bulk_upload_id));
    create policy staff_read_bulk on resume_parses for select to ats_app
      using (company_id = app.cid() and exists (select 1 from bulk_upload_items i where i.resume_id = resume_parses.resume_id));
  `);
}

export async function down(knex) {
  await knex.raw(`
    drop policy staff_read_bulk on resume_parses;
    grant create on schema app to ats_definer;
    set local role ats_definer;
    ${canSeeResume('')}
    reset role;
    revoke create on schema app from ats_definer;
    drop function app.waits_too_long(uuid, text, timestamptz);
    drop table bulk_upload_items, bulk_uploads;
  `);
}
