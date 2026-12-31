import { randomUUID } from 'node:crypto';
import { withTenant } from '#src/db/tenant.js';
import { fillTemplate, renderTemplate } from '#src/email/templates.js';
import { companyTransport, platformTransport } from '#src/email/transport.js';
import { enqueue } from '#src/jobs/queue.js';
import { AppError, notFound } from '#src/lib/app-error.js';
import { emailHash } from '#src/lib/crypto.js';
import * as audit from '#src/modules/audit/service.js';
import * as templates from '#src/modules/email-templates/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as settings from '#src/modules/settings/service.js';
import * as repository from './repository.js';

/** Saves the email and its job in the caller's transaction: a rollback sends nothing, a commit always sends. */
export async function queuePlatformEmail(trx, ctx, { to, templateKey, values }) {
  const { subject, text, html } = renderTemplate(templateKey, values);
  const id = randomUUID();
  await repository.insert(trx, {
    id,
    companyId: null,
    recipient: to,
    recipientHash: emailHash(to),
    subject,
    body: JSON.stringify({ text, html }),
    templateKey,
    sentBy: ctx.userId ?? null,
  });
  await enqueue(trx, 'email.send', { emailLogId: id });
}

/** Without its own email settings a company sends nothing. The candidate still sees everything in the app (HR-10.5). */
export const canSend = (trx) => settings.hasSmtp(trx);
/** For emails a person asks for. The ones that follow a stage change are skipped quietly instead. */
export async function requireSmtp(trx) {
  if (!await canSend(trx)) throw new AppError('EMAIL_NOT_SET_UP', 'Email is not set up for your company yet. Your SuperAdmin can do this in Settings.');
}

/** An email from the company to a candidate or a colleague, saved with the caller's transaction. @returns the log id, or null without an address */
export async function queueCompanyEmail(trx, ctx, { to, templateKey, template, values, applicationId }) {
  if (!to) return null;
  const { subject, text, html } = fillTemplate(template ?? await templates.textOf(trx, ctx, templateKey), values);
  const id = randomUUID();
  const sends = await canSend(trx);
  await repository.insert(trx, {
    id, companyId: ctx.companyId, recipient: to, recipientHash: emailHash(to), templateKey, sentBy: ctx.userId ?? null, applicationId, status: sends ? 'queued' : 'skipped',
    subject: sends ? subject : null, body: sends ? JSON.stringify({ text, html }) : null,
  });
  if (sends) await enqueue(trx, 'email.send', { emailLogId: id, companyId: ctx.companyId });
  return id;
}
export const listOfApplication = async (trx, applicationId) =>
  (await repository.listOfApplication(trx, applicationId)).map((e) => ({ id: e.id, templateKey: e.template_key, status: e.status, at: e.sent_at ?? e.created_at, canResend: e.status === 'failed' }));

/** Runs in the worker. Safe to repeat: anything not `queued` is skipped. */
export async function deliver({ emailLogId, companyId, isLastTry }, { platform = platformTransport, company = companyTransport } = {}) {
  const ctx = { role: 'system', companyId };
  const { email, smtp } = await withTenant(ctx, async (trx) => ({ email: await repository.findQueued(trx, emailLogId), smtp: companyId && await settings.sender(trx, ctx) }));
  if (!email) return;
  try {
    // The settings were removed after this was queued.
    if (companyId && !smtp) throw Object.assign(new Error('no settings'), { code: 'NOT_SET_UP' });
    const transport = companyId ? await company(smtp) : platform;
    await transport.sendMail({ to: email.recipient, subject: email.subject, ...JSON.parse(email.body) });
  } catch (err) {
    // The SMTP reply can quote the address, so only its code is kept.
    const error = String(err.responseCode ?? err.code ?? 'SEND_FAILED');
    await withTenant(ctx, async (trx) => {
      await repository.markAttemptFailed(trx, emailLogId, { error, final: isLastTry });
      if (isLastTry && companyId) {
        await notifications.notify(trx, ctx, [await repository.staffSender(trx, ctx, emailLogId)], {
          type: 'email.failed', title: email.application_id ? 'An email to a candidate could not be sent' : 'Your message could not be sent by email', link: email.application_id && `/app/applications/${email.application_id}?tab=history` });
      }
    });
    throw new Error(`email not sent: ${error}`);
  }
  await withTenant(ctx, (trx) => repository.markSent(trx, emailLogId));
}

/** The worker owns the email log, so once the person's own access is checked the change is made as the app (HR-10.4). */
const asSystem = (ctx) => ({ ...ctx, role: 'system' });

export async function resend(ctx, id) {
  await withTenant(ctx, async (trx) => {
    const email = await repository.find(trx, ctx, id);
    if (!email) throw notFound();
    if (email.has_left) throw new AppError('NOT_ALLOWED', 'This candidate has withdrawn, so you can no longer email them from here.');
    await requireSmtp(trx);
  });
  await withTenant(asSystem(ctx), async (trx) => {
    if (!await repository.queueAgain(trx, ctx, id, ctx.userId)) throw new AppError('ALREADY_HANDLED', 'This email has already been sent again.');
    await enqueue(trx, 'email.send', { emailLogId: id, companyId: ctx.companyId });
    await audit.record(trx, ctx, { action: 'email.resent', entityType: 'email', entityId: id });
  });
}

export const waitingNotices = async (trx, ctx) => (await repository.waitingNotices(trx, ctx)).length;
export const recentlyFailed = (trx, ctx) => repository.countFailed(trx, ctx, 7);
/** Sends the notices that were skipped while the company had no email settings (HR-08.9). */
export async function sendNotices(ctx) {
  await withTenant(ctx, requireSmtp);
  return withTenant(asSystem(ctx), async (trx) => {
    const template = await templates.textOf(trx, ctx, 'privacy_notice_bulk');
    let queued = 0;
    for (const n of await repository.waitingNotices(trx, ctx)) {
      const { subject, text, html } = fillTemplate(template, { candidate_name: n.full_name, job_title: n.title, company_name: n.name });
      if (!await repository.fillSkipped(trx, n.id, { subject, body: JSON.stringify({ text, html }), sentBy: ctx.userId })) continue;
      await enqueue(trx, 'email.send', { emailLogId: n.id, companyId: ctx.companyId });
      queued += 1;
    }
    await audit.record(trx, ctx, { action: 'notices.sent', entityType: 'company', entityId: ctx.companyId, after: { queued } });
    return { queued };
  });
}
