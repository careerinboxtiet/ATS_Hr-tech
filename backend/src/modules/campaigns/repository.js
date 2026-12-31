import { randomUUID } from 'node:crypto';
import { inCompany } from '#src/db/tenant.js';
import { contains, within } from '#src/lib/paged.js';

const today = '(now() at time zone co.timezone)::date';
const COUNTS = `
  select count(*) filter (where a.stage <> 'withdrawn')::int as applicants,
         count(*) filter (where a.stage <> 'withdrawn' and (a.submitted_at at time zone co.timezone)::date = ${today})::int as new_today,
         count(*) filter (where a.stage = 'shortlisted')::int as shortlisted,
         count(*) filter (where a.stage = 'selected')::int as selected,
         count(*) filter (where app.waits_too_long(a.id, a.stage, a.submitted_at))::int
           + (select count(*)::int from bulk_uploads b join bulk_upload_items i on i.bulk_upload_id = b.id where b.campaign_id = c.id and i.status in ('needs_attention', 'duplicate', 'failed')) as needs_attention,
         count(*) filter (where a.stage <> 'withdrawn' and s.id is not null and (s.campaign_version_id <> c.current_version_id or s.skill_db_version <> ?))::int as older_scores
  from applications a left join scores s on s.application_id = a.id and s.type = 'jd_match' and s.is_current
  where a.campaign_id = c.id`;

/** Campaigns this person may see, with their counts. Row-level security limits HR to own and shared ones. */
const summaries = (trx, ctx, skillDbVersion) =>
  inCompany(trx('campaigns as c').join('companies as co', 'co.id', 'c.company_id').join('users as o', 'o.id', 'c.owner_id')
    .joinRaw(`cross join lateral (${COUNTS}) n`, [skillDbVersion]), ctx, 'c.company_id')
    .select('c.*', 'co.timezone', 'o.full_name as owner_name', 'n.*', trx.raw('c.start_date::text as starts, c.end_date::text as ends'), trx.raw(`c.end_date - ${today} as days_left`),
      trx.raw('exists (select 1 from campaign_pins p where p.campaign_id = c.id and p.user_id = ?) as pinned', [ctx.userId]));

export const list = (trx, ctx, { status, q, pinned, owner, from, to, skillDbVersion }) =>
  summaries(trx, ctx, skillDbVersion).modify((query) => {
    if (status) query.where('c.status', status);
    if (q) contains(query, 'c.title', q);
    if (owner) query.where('c.owner_id', owner);
    if (pinned) query.whereExists(trx('campaign_pins as mine').whereRaw('mine.campaign_id = c.id').where('mine.user_id', ctx.userId));
    within(query, 'c.created_at', { from, to }, ctx.companyId);
  })
    .orderByRaw(`pinned desc, array_position(array['active','draft','closed'], c.status), c.created_at desc, c.id`);
export const find = (trx, ctx, id, skillDbVersion) => summaries(trx, ctx, skillDbVersion).where('c.id', id).first();

export const lock = (trx, ctx, id, mode = 'forUpdate') => inCompany(trx('campaigns'), ctx).where({ id })[mode]().first('*', trx.raw('start_date::text as starts, end_date::text as ends'));
export const insert = (trx, ctx, row) => trx('campaigns').insert({ ...row, company_id: ctx.companyId, created_by: ctx.userId, owner_id: ctx.userId });
export const update = (trx, ctx, id, changes) => inCompany(trx('campaigns'), ctx).where({ id }).update(changes);
/** Is this the company's today or later? A missing date never ends. */
export const isOver = (trx, ctx, endDate) =>
  trx.raw('select now() >= app.closes_at(?::date, timezone) as over from companies where id = ?', [endDate, ctx.companyId]).then((r) => Boolean(r.rows[0].over));

export async function insertVersion(trx, ctx, campaignId, { versionNo, title, minMonths, maxMonths, isFresherJob, degreeRequired, degreeRule, keywords, weights, skills }) {
  const id = randomUUID();
  await trx('campaign_versions').insert({
    id, company_id: ctx.companyId, campaign_id: campaignId, version_no: versionNo, title, min_months: minMonths, max_months: maxMonths, is_fresher_job: isFresherJob,
    degree_required: degreeRequired, degree_rule: JSON.stringify(degreeRule), keywords: JSON.stringify(keywords), weights: JSON.stringify(weights), created_by: ctx.userId });
  if (skills.length) await trx('campaign_skills').insert(skills.map((s) => ({ company_id: ctx.companyId, version_id: id, skill_id: s.skillId, importance: s.importance, needs_review: s.needsReview ?? false })));
  return id;
}
export const deleteVersion = (trx, ctx, id) => inCompany(trx('campaign_versions'), ctx).where({ id }).del();
export const markUsed = (trx, ctx, id) => inCompany(trx('campaign_versions'), ctx).where({ id }).whereNull('first_used_at').update({ first_used_at: trx.fn.now() });

export async function findVersion(trx, id) {
  const v = await trx('campaign_versions').where({ id }).first();
  const skills = await trx('campaign_skills as cs').join('skills as was', 'was.id', 'cs.skill_id').joinRaw('join skills s on s.id = coalesce(was.merged_into_id, was.id)').where('cs.version_id', id)
    .orderByRaw(`cs.importance = 'preferred', s.type = 'soft', s.name, s.id`).select('s.id', 's.name', 's.type', 'cs.importance', 'cs.needs_review');
  return {
    id: v.id, versionNo: v.version_no, title: v.title, isUsed: v.first_used_at !== null, minMonths: v.min_months, maxMonths: v.max_months, isFresherJob: v.is_fresher_job,
    degreeRequired: v.degree_required, degreeRule: v.degree_rule, keywords: v.keywords, weights: v.weights,
    // A version never changes, so a skill that was merged later is read as the one it became. A job that named both has it once, as required if either was.
    skills: skills.filter((s, i) => skills.findIndex((o) => o.id === s.id) === i).map((s) => ({ skillId: s.id, name: s.name, type: s.type, importance: s.importance, needsReview: s.needs_review })),
  };
}
export const listVersions = (trx, id) =>
  trx('campaign_versions as v').leftJoin('users as u', 'u.id', 'v.created_by').where('v.campaign_id', id).orderBy('v.version_no', 'desc').select('v.id', 'v.version_no', 'v.created_at', 'u.full_name');
export const listMembers = (trx, id) => trx('campaign_members as m').join('users as u', 'u.id', 'm.user_id').where('m.campaign_id', id).orderBy('u.full_name').select('u.id', 'u.full_name as name');

export const pin = (trx, ctx, id) => trx('campaign_pins').insert({ company_id: ctx.companyId, campaign_id: id, user_id: ctx.userId }).onConflict(['campaign_id', 'user_id']).ignore();
export const unpin = (trx, ctx, id) => inCompany(trx('campaign_pins'), ctx).where({ campaign_id: id, user_id: ctx.userId }).del();
export const addMembers = (trx, ctx, id, userIds) => trx('campaign_members').insert(userIds.map((userId) => ({ company_id: ctx.companyId, campaign_id: id, user_id: userId, added_by: ctx.userId })));
export const removeMembers = (trx, ctx, id, userIds) => inCompany(trx('campaign_members'), ctx).where({ campaign_id: id }).whereIn('user_id', userIds).del();
/** How many of these people work here now. */
export const countActiveStaff = (trx, ctx, userIds) => inCompany(trx('company_members'), ctx).where({ status: 'active' }).whereIn('user_id', userIds).count({ n: '*' }).first().then((r) => Number(r.n));

export const countScored = (trx, id) =>
  trx('applications as a').join('scores as s', 's.application_id', 'a.id').where({ 'a.campaign_id': id, 's.type': 'jd_match', 's.is_current': true }).whereNot('a.stage', 'withdrawn')
    .count({ n: '*' }).first().then((r) => Number(r.n));
export const closeEnded = (trx) => trx.raw('select app.close_ended_campaigns() as n').then((r) => r.rows[0].n);
export const unfinishedOf = (trx, ctx, ownerId) => inCompany(trx('campaigns'), ctx).where({ owner_id: ownerId }).whereNot({ status: 'closed' }).orderBy('title').select('id', 'title');
