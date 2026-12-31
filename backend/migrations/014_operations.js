/** Tasks and their reminders (05 §7). Everything else phase 5 needs was already there. */
export async function up(knex) {
  await knex.raw(`
    create table tasks (
      id uuid primary key default gen_random_uuid(),
      company_id uuid not null references companies(id),
      campaign_id uuid,
      application_id uuid,
      title text not null check (length(title) between 1 and 200),
      assigned_to uuid not null references users(id),
      created_by uuid not null references users(id),
      due_at timestamptz not null,
      status text not null default 'pending' check (status in ('pending','done')),
      completed_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      check ((status = 'done') = (completed_at is not null)),
      foreign key (company_id, campaign_id) references campaigns(company_id, id),
      foreign key (company_id, application_id) references applications(company_id, id)
    );
    create index tasks_assignee_idx on tasks (company_id, assigned_to, status, due_at);
    create index tasks_due_idx on tasks (due_at) where status = 'pending';
    create trigger set_updated_at before update on tasks for each row execute function app.set_updated_at();

    alter table tasks enable row level security;
    alter table tasks force row level security;
    create policy owner_login on tasks to ats_owner using (session_user = 'ats_owner') with check (session_user = 'ats_owner');
    create policy tasks_read on tasks for select to ats_app
      using (company_id = app.cid() and app.is_staff() and (app.is_admin() or app.uid() in (assigned_to, created_by)));
    create policy tasks_insert on tasks for insert to ats_app
      with check (company_id = app.cid() and app.is_staff() and created_by = app.uid() and (app.is_admin() or assigned_to = app.uid()));
    create policy tasks_update on tasks for update to ats_app
      using (company_id = app.cid() and app.is_staff() and (app.is_admin() or app.uid() in (assigned_to, created_by)))
      with check (company_id = app.cid() and app.is_staff() and (app.is_admin() or app.uid() in (assigned_to, created_by)));
    revoke delete on tasks from ats_app;

    -- Every morning, for all companies. The dedupe key holds each task to one reminder of a kind a day, however often this runs (HR-09.4).
    create function app.remind_tasks() returns int
    language plpgsql security definer set search_path = public, app, pg_temp as $$
    declare v_count int;
    begin
      with due as (
        select t.id, t.company_id, t.assigned_to, t.title, case when t.due_at < now() then 'overdue' else 'due_soon' end as kind, (now() at time zone co.timezone)::date as day
        from tasks t
        join companies co on co.id = t.company_id and co.status = 'active'
        join company_members m on m.company_id = t.company_id and m.user_id = t.assigned_to and m.status = 'active'
        where t.status = 'pending' and t.due_at < now() + interval '24 hours'),
      added as (
        insert into notifications (company_id, user_id, type, title, link, dedupe_key)
        select company_id, assigned_to, 'task.' || kind, (case kind when 'overdue' then 'Overdue: ' else 'Due soon: ' end) || title,
               '/app/tasks?tab=' || (case kind when 'overdue' then 'overdue' else 'pending' end), 'task:' || id || ':' || kind || ':' || day
        from due on conflict (dedupe_key) do nothing returning id, user_id),
      told as (
        select pg_notify('app_events', json_build_object('type', 'notification.new', 'id', id, 'userIds', json_build_array(user_id))::text) from added)
      select count(*) into v_count from told;
      return v_count;
    end $$;
    grant select on tasks to ats_definer;
    grant select, insert on notifications to ats_definer;
    grant create on schema app to ats_definer;
    alter function app.remind_tasks() owner to ats_definer;
    revoke create on schema app from ats_definer;
  `);
}

export async function down(knex) {
  await knex.raw(`
    drop function app.remind_tasks();
    revoke all on notifications from ats_definer;
    drop table tasks;
  `);
}
