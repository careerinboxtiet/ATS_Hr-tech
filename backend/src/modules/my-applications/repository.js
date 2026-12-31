import { decrypt, encrypt } from '#src/lib/crypto.js';

// What a candidate reads comes only from views made for candidates (05 §11.3).
export const listMine = (trx, slug) => trx('public_api.my_applications').modify((q) => { if (slug) q.where({ apply_slug: slug }); }).orderBy([{ column: 'submitted_at', order: 'desc' }, 'id']).select('*');
export const findMine = (trx, id) => trx('public_api.my_applications').where({ id }).first();
export const stagesOf = (trx, id) => trx('public_api.my_application_stages').where({ application_id: id }).orderBy('at').select('stage', 'at');

/** The shared lock keeps the campaign from changing while someone applies. The clock is read now, not when the page was opened (HR-02.4). */
export const campaignForApply = (trx, ctx, id) =>
  trx('campaigns as c').join('companies as co', 'co.id', 'c.company_id').where({ 'c.id': id, 'c.company_id': ctx.companyId }).forShare('c')
    .first('c.id', 'c.title', 'c.ctc_mode', 'c.notice_period_mode', 'co.name as company_name', trx.raw('c.start_date::text as starts'), trx.raw('(clock_timestamp() at time zone co.timezone)::date::text as today'),
      trx.raw(`(c.status = 'active' and co.status = 'active' and coalesce(clock_timestamp() < app.closes_at(c.end_date, co.timezone), true)) as is_active`));

export const findPerson = (trx, ctx, { userId, emailHash }) =>
  trx('company_candidates').where({ company_id: ctx.companyId }).where((w) => w.where({ user_id: userId }).orWhere({ email_hash: emailHash })).orderByRaw('user_id is null').forUpdate().first();
export const insertPerson = (trx, ctx, { id, userId, fullName, email, emailHash, phone }) =>
  trx('company_candidates').insert({ id, company_id: ctx.companyId, user_id: userId, full_name: fullName, email: encrypt(email, 'company_candidates.email'), email_hash: emailHash, phone: encrypt(phone, 'company_candidates.phone') });
export const linkPerson = (trx, id, { userId, fullName, phone }) =>
  trx('company_candidates').where({ id }).update({ user_id: userId, full_name: fullName, ...(phone && { phone: encrypt(phone, 'company_candidates.phone') }) });

export const findApplication = (trx, campaignId, personId) => trx('applications').where({ campaign_id: campaignId, company_candidate_id: personId }).first('id', 'submitted_at', 'source', 'stage');
const money = (value, column) => encrypt(value === undefined ? null : value, `applications.${column}`);
const sent = ({ resumeId, noticePeriodDays, currentCtc, expectedCtc, asOfDate }) => ({
  resume_id: resumeId, source: 'link', notice_period_days: noticePeriodDays ?? null, current_ctc: money(currentCtc, 'current_ctc'), expected_ctc: money(expectedCtc, 'expected_ctc'), as_of_date: asOfDate });
export const insertApplication = (trx, ctx, { id, campaignId, personId, ...application }) =>
  trx('applications').insert({ id, company_id: ctx.companyId, campaign_id: campaignId, company_candidate_id: personId, ...sent(application) });
export const takeOverApplication = (trx, id, application) => trx('applications').where({ id }).update({ ...sent(application), submitted_at: trx.fn.now() });
export const insertStage = (trx, ctx, { applicationId, from = null, to, movedBy = null, reason = null }) =>
  trx('stage_history').insert({ company_id: ctx.companyId, application_id: applicationId, from_stage: from, to_stage: to, moved_by: movedBy, reason });
export const insertConsent = (trx, ctx, { userId, personId, applicationId, noticeVersion }) =>
  trx('consents').insert({ user_id: userId, company_candidate_id: personId, company_id: ctx.companyId, application_id: applicationId, purpose: 'application', notice_version: noticeVersion, given_at: trx.fn.now() });

/** @returns how many were given and not yet taken back */
export const withdrawConsent = (trx, applicationId) => trx('consents').where({ application_id: applicationId }).whereNull('withdrawn_at').update({ withdrawn_at: trx.fn.now() });

const rupees = (value, column) => (value === null ? null : Number(decrypt(value, `applications.${column}`)));
export const answersOf = (row) => ({ noticePeriodDays: row.notice_period_days, currentCtc: rupees(row.current_ctc, 'current_ctc'), expectedCtc: rupees(row.expected_ctc, 'expected_ctc') });

export const lockForWithdraw = (trx, ctx, id) => trx('applications').where({ id, company_id: ctx.companyId }).forUpdate().first('id', 'stage', 'campaign_id', 'company_candidate_id');
export const setWithdrawn = (trx, id) => trx('applications').where({ id }).update({ stage: 'withdrawn', stage_changed_at: trx.fn.now() });
export const personName = (trx, id) => trx('company_candidates').where({ id }).first('full_name').then((r) => r.full_name);
/** Locked, so an account cannot be deleted halfway through an application. Undefined when it already was. */
export const account = (trx, userId) => trx('users as u').join('candidate_profiles as p', 'p.user_id', 'u.id').where({ 'u.id': userId, 'u.status': 'active' }).forShare('u').first('u.email', 'p.full_name', 'p.phone')
  .then((r) => r && ({ email: r.email, fullName: r.full_name, phone: decrypt(r.phone, 'candidate_profiles.phone') }));
