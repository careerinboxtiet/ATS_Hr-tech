import { inCompany } from '#src/db/tenant.js';

/** A campaign the reader cannot open leaves its columns empty: the join only finds what row-level security lets through. */
const tasks = (trx, ctx) =>
  inCompany(trx('tasks as t').join('users as p', 'p.id', 't.assigned_to').join('users as b', 'b.id', 't.created_by').leftJoin('campaigns as c', 'c.id', 't.campaign_id')
    .leftJoin('applications as a', 'a.id', 't.application_id').leftJoin('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 't.company_id')
    .select('t.*', 'p.full_name as assignee_name', 'b.full_name as creator_name', 'c.id as visible_campaign_id', 'c.title as campaign_title', 'a.id as visible_application_id', 'cc.full_name as candidate_name', trx.raw(`(t.status = 'pending' and t.due_at < now()) as is_overdue`));

export const list = (trx, ctx, { tab, assignee, due }) =>
  tasks(trx, ctx).modify((q) => {
    q.where('t.status', tab === 'done' ? 'done' : 'pending');
    if (tab === 'pending') q.whereRaw('t.due_at >= now()');
    if (tab === 'overdue') q.whereRaw('t.due_at < now()');
    if (assignee) q.where('t.assigned_to', assignee);
    if (due) q.whereRaw(`t.due_at < now() + interval '7 days'`);
  }).orderBy(tab === 'done' ? [{ column: 't.completed_at', order: 'desc' }, 't.id'] : ['t.due_at', 't.id']);
export const find = (trx, ctx, id) => tasks(trx, ctx).where('t.id', id).first();
export const insert = (trx, ctx, row) => trx('tasks').insert({ ...row, company_id: ctx.companyId, created_by: ctx.userId });
export const update = (trx, ctx, id, changes) => inCompany(trx('tasks'), ctx).where({ id }).update(changes);
export const remind = (trx) => trx.raw('select app.remind_tasks() as n').then((r) => r.rows[0].n);
