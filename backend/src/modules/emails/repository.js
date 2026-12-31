import { inCompany } from '#src/db/tenant.js';
import { decrypt, encrypt } from '#src/lib/crypto.js';

const COLUMNS = ['recipient', 'subject', 'body'];

export const insert = (trx, { id, companyId, recipient, recipientHash, subject, body, templateKey, sentBy, applicationId, status }) =>
  trx('email_logs').insert({
    id,
    company_id: companyId,
    recipient: encrypt(recipient, 'email_logs.recipient'),
    recipient_hash: recipientHash,
    subject: encrypt(subject, 'email_logs.subject'),
    body: encrypt(body, 'email_logs.body'),
    template_key: templateKey,
    sent_by: sentBy,
    application_id: applicationId,
    status,
  });

export async function findQueued(trx, id) {
  const row = await trx('email_logs').where({ id, status: 'queued' }).first('id', 'application_id', 'template_key', ...COLUMNS);
  if (!row) return null;
  for (const column of COLUMNS) row[column] = decrypt(row[column], `email_logs.${column}`);
  return row;
}

export const listOfApplication = (trx, applicationId) =>
  trx('email_logs').where({ application_id: applicationId }).orderBy('created_at', 'desc').select('id', 'template_key', 'status', 'created_at', 'sent_at');
/** Someone who withdrew, took back their consent or deleted their account gets no more emails. */
const HAS_LEFT = `(a.stage = 'withdrawn' or cc.status = 'deleted' or exists (select 1 from consents k where k.application_id = a.id and k.withdrawn_at is not null))`;
export const find = (trx, ctx, id) =>
  inCompany(trx('email_logs as e').leftJoin('applications as a', 'a.id', 'e.application_id').leftJoin('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 'e.company_id')
    .where('e.id', id).first('e.id', trx.raw(`coalesce(${HAS_LEFT}, false) as has_left`));

export const markSent = (trx, id) =>
  trx('email_logs').where({ id }).update({
    status: 'sent', sent_at: trx.fn.now(), attempts: trx.raw('attempts + 1'), error: null, subject: null, body: null,
  });

export const markAttemptFailed = (trx, id, { error, final }) =>
  trx('email_logs').where({ id }).update({
    status: final ? 'failed' : 'queued', attempts: trx.raw('attempts + 1'), error,
  });
/** @returns how many changed: 0 when someone else was first */
export const queueAgain = (trx, ctx, id, sentBy) => inCompany(trx('email_logs'), ctx).where({ id, status: 'failed' }).update({ status: 'queued', error: null, sent_by: sentBy });

/** The colleague who sent it. An email a candidate caused, like "we received your application", has none. */
export const staffSender = (trx, ctx, id) =>
  inCompany(trx('email_logs as e').join('company_members as m', function on() { this.on('m.user_id', 'e.sent_by').andOn('m.company_id', 'e.company_id'); }), ctx, 'e.company_id').where('e.id', id).first('e.sent_by').then((r) => r?.sent_by);

const SKIPPED_NOTICE = { 'e.status': 'skipped', 'e.template_key': 'privacy_notice_bulk' };
/** Notices that could not go out before the company set up email. People who left or applied themselves no longer need one. */
export const waitingNotices = (trx, ctx) =>
  inCompany(trx('email_logs as e').join('applications as a', 'a.id', 'e.application_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id').join('campaigns as c', 'c.id', 'a.campaign_id').join('companies as co', 'co.id', 'e.company_id'), ctx, 'e.company_id')
    .where({ ...SKIPPED_NOTICE, 'a.source': 'bulk' }).whereRaw(`not ${HAS_LEFT}`).select('e.id', 'cc.full_name', 'c.title', 'co.name');
export const fillSkipped = (trx, id, { subject, body, sentBy }) =>
  trx('email_logs').where({ id, status: 'skipped' }).update({ status: 'queued', sent_by: sentBy, subject: encrypt(subject, 'email_logs.subject'), body: encrypt(body, 'email_logs.body') });
export const countFailed = (trx, ctx, days) =>
  inCompany(trx('email_logs'), ctx).where({ status: 'failed' }).whereRaw('created_at > now() - make_interval(days => ?)', [days]).count({ n: '*' }).first().then((r) => Number(r.n));
