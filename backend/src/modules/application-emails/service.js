import { STAGE_LABELS } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { fillTemplate } from '#src/email/templates.js';
import { AppError, notFound } from '#src/lib/app-error.js';
import * as audit from '#src/modules/audit/service.js';
import * as templates from '#src/modules/email-templates/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as repository from './repository.js';

/** "2027-01-15T10:30" as people write it: "15 Jan 2027, 10:30 am". It is a wall-clock time, so no time zone is involved. */
const readable = (local) => local && new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(`${local}Z`));

async function prepare(trx, ctx, application, templateKey, { subject, body, interviewDate, interviewPlace } = {}, stage = application.stage) {
  templates.checkFields({ subject, body });
  const own = await templates.textOf(trx, ctx, templateKey);
  const values = {
    candidate_name: application.candidateName, job_title: application.jobTitle, company_name: application.companyName, stage: STAGE_LABELS[stage],
    hr_name: await repository.nameOf(trx, ctx.userId), interview_date: readable(interviewDate), interview_place: interviewPlace,
  };
  return { template: { subject: subject ?? own.subject, body: body ?? own.body }, values };
}

/** The same rendering as the real email, so what HR reads is what is sent (HR-10.2). */
export const preview = (ctx, id, { templateKey, ...message }) =>
  withTenant(ctx, async (trx) => {
    const application = await repository.find(trx, ctx, id);
    if (!application) throw notFound();
    const { template, values } = await prepare(trx, ctx, application, templateKey, message);
    return { ...fillTemplate(template, values), template, willSend: Boolean(application.email) && await emails.canSend(trx) };
  });

/** An email HR writes from the candidate's page (HR-10). Unlike a stage email it does nothing else, so it is refused when it cannot go out. */
export const compose = (ctx, id, { templateKey, ...message }) =>
  withTenant(ctx, async (trx) => {
    const application = await repository.find(trx, ctx, id);
    if (!application) throw notFound();
    if (!application.email) throw new AppError('NOT_ALLOWED', 'We have no email address for this candidate.');
    if (application.consentWithdrawn || application.stage === 'withdrawn') throw new AppError('NOT_ALLOWED', 'This candidate has withdrawn, so you can no longer email them from here.');
    await emails.requireSmtp(trx);
    const { template, values } = await prepare(trx, ctx, application, templateKey, message);
    const emailLogId = await emails.queueCompanyEmail(trx, ctx, { to: application.email, templateKey, template, values, applicationId: id });
    await audit.record(trx, ctx, { action: 'email.sent', entityType: 'application', entityId: id, after: { templateKey, emailLogId } });
    return { emailLogId };
  });

/** Queues a stage email in the caller's transaction. */
export async function send(trx, ctx, id, templateKey, message, stage) {
  const application = await repository.find(trx, ctx, id);
  const { template, values } = await prepare(trx, ctx, application, templateKey, message, stage);
  return emails.queueCompanyEmail(trx, ctx, { to: application.email, templateKey, template, values, applicationId: id });
}
