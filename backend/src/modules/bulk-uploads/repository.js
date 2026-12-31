import { inCompany } from '#src/db/tenant.js';
import { encrypt } from '#src/lib/crypto.js';

/** Held until the transaction ends, so two files of one campaign never both decide they are the first with an email address. */
export const lockIntake = (trx, campaignId) => trx.raw('select pg_advisory_xact_lock(hashtextextended(?, 0))', [campaignId]);

/** Everything that takes up a place. A file that failed or was left out gives its place back. */
export const countUsed = (trx, ctx, campaignId) =>
  inCompany(trx('bulk_uploads as b').where('b.campaign_id', campaignId), ctx, 'b.company_id').first(trx.raw(`coalesce(sum(case b.status when 'expanding' then b.total else
    (select count(*) from bulk_upload_items i where i.bulk_upload_id = b.id and i.status not in ('failed', 'discarded')) end), 0)::int as n`)).then((r) => r.n);

const uploads = (trx, ctx) =>
  inCompany(trx('bulk_uploads as b').join('campaigns as c', 'c.id', 'b.campaign_id'), ctx, 'b.company_id')
    .joinRaw(`cross join lateral (select count(*) filter (where status = 'queued')::int as queued, count(*) filter (where status = 'done')::int as done, count(*) filter (where status = 'duplicate')::int as duplicate,
      count(*) filter (where status = 'needs_attention')::int as needs_attention, count(*) filter (where status = 'failed')::int as failed, count(*) filter (where status = 'discarded')::int as discarded
      from bulk_upload_items i where i.bulk_upload_id = b.id) n`)
    .select('b.*', 'c.title', 'n.*');
export const findUpload = (trx, ctx, id) => uploads(trx, ctx).where('b.id', id).first();
export const listUploads = (trx, ctx, campaignId) => uploads(trx, ctx).where('b.campaign_id', campaignId).orderBy('b.created_at', 'desc').limit(20);
export const lockUpload = (trx, ctx, id) => inCompany(trx('bulk_uploads'), ctx).where({ id }).forUpdate().first();
export const insertUpload = (trx, ctx, { id, campaignId, sourceNote, kind, total, status }) =>
  trx('bulk_uploads').insert({ id, company_id: ctx.companyId, campaign_id: campaignId, uploaded_by: ctx.userId, source_note: sourceNote, kind, total, status });
export const setUpload = (trx, ctx, id, changes) => inCompany(trx('bulk_uploads'), ctx).where({ id }).update(changes);
/** Only the one that finishes it gets a row back. */
export const finishUpload = (trx, ctx, id) =>
  inCompany(trx('bulk_uploads'), ctx).where({ id, status: 'processing' }).whereNotExists(trx('bulk_upload_items').where({ bulk_upload_id: id, status: 'queued' })).update({ status: 'finished', finished_at: trx.fn.now() });

export const insertItems = (trx, ctx, uploadId, items) =>
  trx.batchInsert('bulk_upload_items', items.map(({ id, name, reason }) => ({ id, company_id: ctx.companyId, bulk_upload_id: uploadId, file_name: name, status: reason ? 'failed' : 'queued', reason: reason ?? null })), 200);
/** With what is needed to turn the file into an application. */
export const lockItem = (trx, ctx, id) =>
  inCompany(trx('bulk_upload_items as i').join('bulk_uploads as b', 'b.id', 'i.bulk_upload_id').join('campaigns as c', 'c.id', 'b.campaign_id').join('companies as co', 'co.id', 'b.company_id'), ctx, 'i.company_id')
    .where('i.id', id).forUpdate('i').first('i.*', 'b.campaign_id', 'b.uploaded_by', 'b.source_note', 'c.title', 'co.name as company_name', trx.raw('(now() at time zone co.timezone)::date::text as today'));
export const setItem = (trx, ctx, id, changes) => inCompany(trx('bulk_upload_items'), ctx).where({ id }).update(changes);

const items = (trx, ctx) =>
  inCompany(trx('bulk_upload_items as i').join('bulk_uploads as b', 'b.id', 'i.bulk_upload_id'), ctx, 'i.company_id')
    .leftJoin('applications as da', 'da.id', 'i.duplicate_of_application_id').leftJoin('company_candidates as dc', 'dc.id', 'da.company_candidate_id')
    .select('i.id', 'i.file_name', 'i.status', 'i.reason', 'i.application_id', 'i.resume_id', 'i.duplicate_of_application_id', 'dc.full_name as duplicate_name', 'b.campaign_id', 'b.source_note', 'i.created_at');
export const findItem = (trx, ctx, id) => items(trx, ctx).where('i.id', id).first();
/** What needs a person comes first. */
export const listItems = (trx, ctx, uploadId) =>
  items(trx, ctx).where('i.bulk_upload_id', uploadId).orderByRaw(`array_position(array['needs_attention','duplicate','failed','queued','done','discarded'], i.status), lower(i.file_name), i.id`);

const GROUPS = { no_email: (q) => q.where('reason', 'no_email'), unreadable: (q) => q.whereIn('reason', ['unreadable_scan', 'unreadable_garbled']), duplicate: (q) => q.where('status', 'duplicate'), failed: (q) => q.where('status', 'failed') };
/** Files waiting for a person, and applications that still have no score. */
export const listAttention = (trx, ctx, campaignId, reason) => {
  const waiting = items(trx, ctx).where('b.campaign_id', campaignId).whereIn('i.status', ['needs_attention', 'duplicate', 'failed']);
  const unscored = inCompany(trx('applications as a').join('resumes as r', 'r.id', 'a.resume_id').join('campaigns as c', 'c.id', 'a.campaign_id'), ctx, 'a.company_id').where('a.campaign_id', campaignId)
    .whereRaw('app.waits_too_long(a.id, a.stage, a.submitted_at)')
    .select('a.id', 'r.original_name', trx.raw(`'failed', 'not_scored', a.id, a.resume_id, null::uuid, null, a.campaign_id, null, a.submitted_at`));
  return trx.from(waiting.unionAll(unscored).as('w')).modify((q) => reason && GROUPS[reason](q)).orderBy([{ column: 'created_at', order: 'desc' }, 'file_name', 'id']).select('*');
};

/** Someone in this campaign with the same file or the same email address. */
export const findSame = (trx, ctx, campaignId, { fileHash, emailHash }) =>
  inCompany(trx('applications as a').join('resumes as r', 'r.id', 'a.resume_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 'a.company_id').where('a.campaign_id', campaignId)
    .where((w) => { w.where('r.file_hash', fileHash); if (emailHash) w.orWhere('cc.email_hash', emailHash); })
    .orderByRaw('r.file_hash = ? desc', [fileHash]).first('a.id', trx.raw('r.file_hash = ? as same_file', [fileHash]));

export const findPerson = (trx, ctx, emailHash) => inCompany(trx('company_candidates'), ctx).where({ email_hash: emailHash }).forUpdate().first('id', 'full_name');
const contact = ({ email, emailHash, phone }) => ({
  ...(email !== undefined && { email: encrypt(email, 'company_candidates.email'), email_hash: emailHash }), ...(phone !== undefined && { phone: encrypt(phone, 'company_candidates.phone') }) });
export const insertPerson = (trx, ctx, { id, fullName, ...rest }) => trx('company_candidates').insert({ id, company_id: ctx.companyId, full_name: fullName, ...contact(rest) });
/** Someone with an account looks after their own details. */
export const updatePerson = (trx, ctx, id, { fullName, ...rest }) => {
  const changes = { ...(fullName && { full_name: fullName }), ...contact(rest) };
  return Object.keys(changes).length ? inCompany(trx('company_candidates'), ctx).where({ id }).whereNull('user_id').update(changes) : 0;
};

export const insertApplication = (trx, ctx, { id, campaignId, personId, resumeId, sourceNote, asOfDate }) =>
  trx('applications').insert({ id, company_id: ctx.companyId, campaign_id: campaignId, company_candidate_id: personId, resume_id: resumeId, source: 'bulk', resume_source_note: sourceNote, as_of_date: asOfDate });
export const insertFirstStage = (trx, ctx, applicationId) => trx('stage_history').insert({ company_id: ctx.companyId, application_id: applicationId, to_stage: 'applied' });
/** The notice that was due. Nobody has agreed to anything, so `given_at` stays empty. */
export const insertNotice = (trx, ctx, { personId, applicationId, noticeVersion }) =>
  trx('consents').insert({ company_candidate_id: personId, company_id: ctx.companyId, application_id: applicationId, purpose: 'bulk_notice', notice_version: noticeVersion });
export const lockApplication = (trx, ctx, id) => inCompany(trx('applications'), ctx).where({ id }).forUpdate().first('id', 'stage', 'source', 'resume_id', 'company_candidate_id');
export const setResume = (trx, ctx, id, resumeId) => inCompany(trx('applications'), ctx).where({ id }).update({ resume_id: resumeId });
