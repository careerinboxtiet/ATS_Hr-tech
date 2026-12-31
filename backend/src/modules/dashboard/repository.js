import { inCompany } from '#src/db/tenant.js';
import { contains, rangeSql } from '#src/lib/paged.js';

const STAGE_COUNTS = `count(a.id) filter (where a.stage <> 'withdrawn')::int as applicants, count(a.id) filter (where a.stage = 'applied')::int as unreviewed,
  count(a.id) filter (where a.stage = 'shortlisted')::int as shortlisted, count(a.id) filter (where a.stage = 'selected')::int as selected, count(a.id) filter (where a.stage = 'rejected')::int as rejected`;

/** Row-level security limits both to the campaigns this person may see (HR-13.1). */
export async function tiles(trx, ctx) {
  const { active } = await inCompany(trx('campaigns'), ctx).where({ status: 'active' }).first(trx.raw('count(*)::int as active'));
  return { active, ...(await inCompany(trx('applications as a'), ctx, 'a.company_id').first(trx.raw(STAGE_COUNTS))) };
}

/** What happened last: the newest move of each candidate, new applicants, and uploads as one line each. */
export async function activity(trx, ctx, limit) {
  const people = () => inCompany(trx('applications as a').join('campaigns as c', 'c.id', 'a.campaign_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 'a.company_id').limit(limit);
  const moves = await people().whereNot('a.stage', 'applied').orderBy('a.stage_changed_at', 'desc').select('a.id', 'a.stage', 'a.stage_changed_at as at', 'cc.full_name as person', 'c.title',
    trx.raw('(select u.full_name from stage_history h join users u on u.id = h.moved_by where h.application_id = a.id order by h.moved_at desc limit 1) as who'));
  const applied = await people().where('a.source', 'link').orderBy('a.submitted_at', 'desc').select('a.id', 'a.submitted_at as at', 'cc.full_name as person', 'c.title');
  const uploads = await inCompany(trx('bulk_uploads as b').join('campaigns as c', 'c.id', 'b.campaign_id').join('users as u', 'u.id', 'b.uploaded_by'), ctx, 'b.company_id').limit(limit).orderBy('b.created_at', 'desc').select('b.id', 'b.created_at as at', 'b.total', 'u.full_name as who', 'c.title');
  return { moves, applied, uploads };
}

/** Every campaign with its applicants from the range, and whether it was created in it. The totals are added up from these, so they cannot disagree (SA-01.3). */
export const campaigns = (trx, ctx, range) => {
  const [applied, appliedValues] = rangeSql('a.submitted_at', range, ctx.companyId);
  const [created, createdValues] = rangeSql('c.created_at', range, ctx.companyId);
  return inCompany(trx('campaigns as c').join('users as o', 'o.id', 'c.owner_id').joinRaw(`left join applications a on a.campaign_id = c.id and ${applied}`, appliedValues), ctx, 'c.company_id')
    .groupBy('c.id', 'o.id').orderByRaw('applicants desc, c.title').select('c.id', 'c.title', 'c.status', 'o.id as owner_id', 'o.full_name as owner_name', trx.raw(STAGE_COUNTS), trx.raw(`(${created}) as is_new`, createdValues));
};

/** One row for each HR and Head HR, by name. Workload only: nothing here says how well anyone does (HH-01.2). */
export const team = (trx, ctx) =>
  inCompany(trx('company_members as m').join('users as u', 'u.id', 'm.user_id'), ctx, 'm.company_id').where('m.status', 'active').whereIn('m.role', ['hr', 'head_hr']).orderBy('u.full_name')
    .select('u.id', 'u.full_name', 'm.role', trx.raw(`
      (select count(*)::int from campaigns c where c.owner_id = u.id and c.status = 'active') as active_campaigns,
      (select count(*)::int from applications a join campaigns c on c.id = a.campaign_id where c.owner_id = u.id and a.stage = 'applied') as unreviewed,
      (select count(*)::int from tasks t where t.assigned_to = u.id and t.status = 'pending' and t.due_at >= now()) as pending_tasks,
      (select count(*)::int from tasks t where t.assigned_to = u.id and t.status = 'pending' and t.due_at < now()) as overdue_tasks`));

export const findCampaigns = (trx, ctx, q, limit) => contains(inCompany(trx('campaigns'), ctx), 'title', q).orderByRaw(`status <> 'active', title`).limit(limit).select('id', 'title');
export const findCandidates = (trx, ctx, q, limit) =>
  contains(inCompany(trx('applications as a').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id').join('campaigns as c', 'c.id', 'a.campaign_id'), ctx, 'a.company_id'), 'cc.full_name', q)
    .whereNot('a.stage', 'withdrawn').orderBy([{ column: 'a.submitted_at', order: 'desc' }, 'a.id']).limit(limit).select('a.id', 'cc.full_name', 'c.title');
