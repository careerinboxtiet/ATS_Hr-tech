import { inCompany } from '#src/db/tenant.js';
import { decrypt } from '#src/lib/crypto.js';
import { contains, within } from '#src/lib/paged.js';

const OLDER = '(jd.campaign_version_id is distinct from c.current_version_id or jd.skill_db_version <> ?)';

/** Applications with their current scores, of one campaign or of the whole company. Unscored ones have no JD Match and are never ranked (HR-04.5). */
const rows = (trx, ctx, campaignId, skillDbVersion) =>
  inCompany(trx('applications as a').join('campaigns as c', 'c.id', 'a.campaign_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 'a.company_id')
    .joinRaw(`left join scores jd on jd.application_id = a.id and jd.is_current and jd.type = 'jd_match'`)
    .joinRaw(`left join scores q on q.application_id = a.id and q.is_current and q.type = 'quality'`)
    .joinRaw(`left join resume_parses p on p.resume_id = a.resume_id`)
    .modify((q) => { if (campaignId) q.where('a.campaign_id', campaignId); })
    .select('a.id', 'cc.full_name', 'jd.total as jd_match', 'q.total as quality', 'p.parse_rate', 'jd.missing_required', 'jd.experience_months', 'a.notice_period_days', 'a.stage', 'a.stage_changed_at',
      'a.source', 'a.submitted_at', trx.raw('exists (select 1 from consents k where k.application_id = a.id and k.withdrawn_at is not null) as consent_withdrawn'), trx.raw(`(jd.id is not null and ${OLDER}) as older_rules`, [skillDbVersion]));

const between = (query, column, range) => { if (!range) return; if (range.min !== null) query.where(column, '>=', range.min); if (range.max !== null) query.where(column, '<=', range.max); };
/** The first line is the ranking of HR-04.2. The last two make every order complete, so pages never overlap. */
const ORDER = {
  jd_desc: 'jd.total desc nulls last, jsonb_array_length(jd.missing_required), jd.hard_skill_points desc nulls last',
  jd_asc: 'jd.total asc nulls last', quality_desc: 'q.total desc nulls last', applied_desc: 'a.submitted_at desc', name_asc: 'lower(cc.full_name)',
};

const rupees = (value, column) => (value === null ? null : Number(decrypt(value, column)));

export const list = (trx, ctx, campaignId, f, { skillDbVersion, onlyIds }) => rows(trx, ctx, campaignId, skillDbVersion).modify((query) => {
  if (f.stage) query.whereIn('a.stage', f.stage);
  else query.whereNot('a.stage', 'withdrawn');
  if (campaignId && !f.stage) query.whereNotNull('jd.id');
  between(query, 'jd.total', f.jd); between(query, 'q.total', f.q_score); between(query, 'p.parse_rate', f.parse); between(query, 'jd.experience_months', f.exp); between(query, 'a.notice_period_days', f.notice);
  if (f.skill) query.whereExists(trx('resume_skills as rs').whereRaw('rs.parse_id = p.id').where({ 'rs.company_id': ctx.companyId, 'rs.skill_id': f.skill }));
  if (f.missing === 'none') query.whereRaw(`jd.missing_required = '[]'`);
  else if (f.missing) query.whereRaw('jd.missing_required @> ?::jsonb', [JSON.stringify([{ skillId: f.missing }])]);
  if (f.source) query.where('a.source', f.source);
  if (f.name) contains(query, 'cc.full_name', f.name);
  if (f.older) query.whereNotNull('jd.id').whereRaw(OLDER, [skillDbVersion]);
  if (f.owner) query.where('c.owner_id', f.owner);
  within(query, 'a.submitted_at', f, ctx.companyId);
  if (onlyIds) query.whereIn('a.id', onlyIds);
}).orderByRaw(`${ORDER[f.sort]}, a.submitted_at, a.id`);

/** Adds the job and who moved the person last, for lists that go across campaigns (SA-02). */
export const listAll = (trx, ctx, filters, options) =>
  list(trx, ctx, filters.campaign, filters, options).select('a.campaign_id', 'c.title as job_title', trx.raw('(select u.full_name from stage_history h join users u on u.id = h.moved_by where h.application_id = a.id order by h.moved_at desc limit 1) as last_moved_by'));
/** The best matches of the campaigns that are still open. Someone turned down or withdrawn is not a candidate any more. */
export const listTop = (trx, ctx, limit, skillDbVersion) =>
  rows(trx, ctx, null, skillDbVersion).whereNotNull('jd.id').where('c.status', 'active').whereNotIn('a.stage', ['rejected', 'withdrawn']).orderByRaw(`${ORDER.jd_desc}, a.submitted_at, a.id`).limit(limit).select('a.campaign_id', 'c.title as job_title');
/** A ranked list with everything the Excel file shows, contact details and salaries opened. */
export const listForExport = async (trx, ctx, campaignId, filters, options) =>
  (await list(trx, ctx, campaignId, filters, options).limit(options.limit).select('cc.email', 'cc.phone', 'a.current_ctc', 'a.expected_ctc', 'p.id as parse_id', trx.raw('a.as_of_date::text as as_of'))).map((r) => ({
    ...r, email: decrypt(r.email, 'company_candidates.email'), phone: decrypt(r.phone, 'company_candidates.phone'),
    current_ctc: rupees(r.current_ctc, 'applications.current_ctc'), expected_ctc: rupees(r.expected_ctc, 'applications.expected_ctc') }));

export const counts = (trx, ctx, campaignId, skillDbVersion) =>
  rows(trx, ctx, campaignId, skillDbVersion).clearSelect().whereNot('a.stage', 'withdrawn').first(
    trx.raw(`count(*) filter (where jd.id is not null and ${OLDER})::int as older`, [skillDbVersion]), trx.raw('count(*) filter (where jd.id is null)::int as unscored'));

/** Expected CTC is encrypted, so the filter reads every value of the campaign and compares here (04 §17). */
export const expectedCtcs = async (trx, ctx, campaignId) =>
  (await inCompany(trx('applications'), ctx).where({ campaign_id: campaignId }).whereNotNull('expected_ctc').select('id', 'expected_ctc'))
    .map((r) => ({ id: r.id, ctc: Number(decrypt(r.expected_ctc, 'applications.expected_ctc')) }));

export async function find(trx, ctx, id) {
  const row = await inCompany(trx('applications as a').join('campaigns as c', 'c.id', 'a.campaign_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id').join('companies as co', 'co.id', 'a.company_id'), ctx, 'a.company_id').where('a.id', id)
    .first('a.*', trx.raw('a.as_of_date::text as as_of'), 'c.title as job_title', 'co.name as company_name', 'c.current_version_id', 'cc.full_name', 'cc.email', 'cc.phone', 'cc.user_id as candidate_user_id', trx.raw(`cc.status = 'deleted' as deleted`),
      trx.raw('exists (select 1 from consents k where k.application_id = a.id and k.withdrawn_at is not null) as consent_withdrawn'),
      trx.raw(`(select s.campaign_version_id is distinct from c.current_version_id from scores s where s.application_id = a.id and s.is_current and s.type = 'jd_match') as older_version`));
  if (!row) return null;
  const open = (value, column) => decrypt(value, column);
  return { ...row, email: open(row.email, 'company_candidates.email'), phone: open(row.phone, 'company_candidates.phone'),
    current_ctc: rupees(row.current_ctc, 'applications.current_ctc'), expected_ctc: rupees(row.expected_ctc, 'applications.expected_ctc') };
}

export const stagesOf = (trx, id) =>
  trx('stage_history as h').leftJoin('users as u', 'u.id', 'h.moved_by').where('h.application_id', id).orderBy('h.moved_at').select('h.from_stage', 'h.to_stage', 'h.moved_by', 'u.full_name', 'h.moved_at', 'h.reason');
export const pastOf = (trx, id) => trx.raw('select * from app.past_applications(?)', [id]).then((r) => r.rows);
export const countDue = (trx, ctx, months) =>
  inCompany(trx('applications'), ctx).whereIn('stage', ['rejected', 'withdrawn']).whereRaw('stage_changed_at < now() - make_interval(months => ?)', [months]).count({ n: '*' }).first().then((r) => Number(r.n));
