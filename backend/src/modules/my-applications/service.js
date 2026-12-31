import { randomUUID } from 'node:crypto';
import { FINAL_STAGES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { enqueueScoring } from '#src/jobs/queue.js';
import { AppError, invalidFields, isUniqueViolation, notFound } from '#src/lib/app-error.js';
import { emailHash } from '#src/lib/crypto.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as events from '#src/modules/events/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as publicJobs from '#src/modules/public-jobs/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as scores from '#src/modules/scores/service.js';
import * as settings from '#src/modules/settings/service.js';
import * as repository from './repository.js';

const toItem = (row) => ({ id: row.id, slug: row.apply_slug, jobTitle: row.job_title, companyName: row.company_name, submittedAt: row.submitted_at, stage: row.stage, withdrawable: !FINAL_STAGES.includes(row.stage) });

export const list = (ctx, { slug, ...page }) => withTenant(ctx, async (trx) => toPage(await paged(repository.listMine(trx, slug), page), toItem));

export const get = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const row = await repository.findMine(trx, id);
    if (!row) throw notFound();
    const sent = await resumes.companyParse(trx, { companyId: row.company_id }, row.resume_id);
    return { ...toItem(row), timeline: await repository.stagesOf(trx, id), scores: await scores.readCurrent(trx, id), resumeText: sent.cleanText, tipsLocked: true };
  });

/**
 * Candidates cannot write company data. Applying and withdrawing do it for them, as `system` inside the one company the
 * apply link belongs to. The candidate stays the user, so their own resume is readable and they are the audit actor.
 */
const inCompanyOf = (ctx, companyId) => ({ ...ctx, companyId, role: 'system' });
const record = (trx, ctx, companyId, entry) => audit.record(trx, { ...ctx, companyId }, { entityType: 'application', ...entry });

/** A question is asked, optional or hidden, as the campaign says. Hidden answers are never stored (CA-05.2). */
function readAnswers(campaign, input) {
  const fields = {};
  const pick = (mode, key, message) => { if (mode === 'required' && input[key] === undefined) fields[key] = message; return mode === 'hidden' ? undefined : input[key]; };
  const answers = {
    noticePeriodDays: pick(campaign.notice_period_mode, 'noticePeriodDays', 'Choose your notice period.'),
    currentCtc: pick(campaign.ctc_mode, 'currentCtc', 'Enter your current CTC.'), expectedCtc: pick(campaign.ctc_mode, 'expectedCtc', 'Enter the CTC you expect.'),
  };
  if (Object.keys(fields).length) throw invalidFields(fields);
  return answers;
}

const alreadyApplied = (application) => new AppError('ALREADY_APPLIED', 'You already applied for this job.', { details: { applicationId: application.id, submittedAt: application.submitted_at } });

export async function apply(ctx, input) {
  if (!ctx.emailVerified) throw new AppError('EMAIL_NOT_VERIFIED', 'Confirm your email address first. We sent you a link.');
  const { campaignId, companyId } = await publicJobs.target(input.campaignSlug);
  const asCompany = inCompanyOf(ctx, companyId);
  let file;
  try {
    return await withTenant(asCompany, async (trx) => {
      const campaign = await repository.campaignForApply(trx, asCompany, campaignId);
      const account = await repository.account(trx, ctx.userId);
      if (!account) throw new AppError('NOT_LOGGED_IN', 'Please log in to continue.');
      const hash = emailHash(account.email);
      const known = await repository.findPerson(trx, asCompany, { userId: ctx.userId, emailHash: hash });
      const earlier = known && await repository.findApplication(trx, campaignId, known.id);
      // HR had added them from a file. Now they apply themselves: the same record gets their own resume and answers (CA-05.4).
      const takesOver = earlier?.source === 'bulk' && earlier.stage !== 'withdrawn';
      if (earlier && !takesOver) throw alreadyApplied(earlier);
      if (!campaign.is_active) throw new AppError('CAMPAIGN_CLOSED', 'Applications for this job are closed.');
      if (campaign.starts > campaign.today) throw new AppError('CAMPAIGN_CLOSED', 'Applications for this job are not open yet.', { details: { opensOn: campaign.starts } });
      if (input.noticeVersion !== await settings.noticeVersion(trx)) throw invalidFields({ consent: 'The privacy notice has changed. Reload the page and read it again.' });
      const answers = readAnswers(campaign, input);
      const parse = await resumes.currentParse(trx, ctx.userId);
      if (!parse?.confirmedAt) throw new AppError('RESUME_NOT_CONFIRMED', 'Check the details we read from your resume first.');

      const fieldOf = (key) => parse.fields.find((f) => f.key === key)?.value;
      const person = { userId: ctx.userId, fullName: fieldOf('name') ?? account.fullName, email: account.email, emailHash: hash, phone: fieldOf('phone') ?? account.phone };
      const personId = known?.id ?? randomUUID();
      if (known) await repository.linkPerson(trx, personId, person);
      else await repository.insertPerson(trx, asCompany, { id: personId, ...person });

      const copy = await resumes.copyToCompany(trx, companyId, parse);
      file = copy.storageKey;
      const id = earlier?.id ?? randomUUID();
      const application = { resumeId: copy.resumeId, asOfDate: campaign.today, ...answers };
      if (takesOver) await repository.takeOverApplication(trx, id, application);
      else {
        await repository.insertApplication(trx, asCompany, { id, campaignId, personId, ...application });
        await repository.insertStage(trx, asCompany, { applicationId: id, to: 'applied' });
      }
      await repository.insertConsent(trx, asCompany, { userId: ctx.userId, personId, applicationId: id, noticeVersion: input.noticeVersion });
      await record(trx, ctx, companyId, { action: 'application.created', entityId: id, after: { campaignId, source: 'link' } });

      await enqueueScoring(trx, companyId, [id]);
      await emails.queueCompanyEmail(trx, asCompany, { to: account.email, templateKey: 'application_received', applicationId: id, values: { candidate_name: person.fullName, job_title: campaign.title, company_name: campaign.company_name } });
      const team = await campaigns.team(trx, asCompany, campaignId);
      await events.publish(trx, [{ type: 'application.new', id, userIds: team }]);
      await notifications.notify(trx, asCompany, team, { type: 'application.new', title: `New applicant for ${campaign.title}`, link: `/app/applications/${id}` });
      return { applicationId: id };
    });
  } catch (err) {
    if (file) await resumes.removeFile(file);
    // Two clicks at once: the second one waits for the first and then finds its row.
    if (isUniqueViolation(err, 'applications_once_uq') || isUniqueViolation(err, 'company_candidates_user_uq') || isUniqueViolation(err, 'company_candidates_email_uq')) {
      const { items: [mine] } = await list(ctx, { slug: input.campaignSlug, page: 1, pageSize: 1 });
      if (mine) throw alreadyApplied({ id: mine.id, submitted_at: mine.submittedAt });
    }
    throw err;
  }
}

/**
 * Final: the same job cannot be applied for again (CA-08.2). Taking back the consent does the same at any stage, and
 * someone already turned down keeps that stage and its date, which the purge counts from (CA-07.2).
 */
export async function withdraw(ctx, id, { consent = false } = {}) {
  const mine = await withTenant(ctx, (trx) => repository.findMine(trx, id));
  if (!mine) throw notFound();
  const asCompany = inCompanyOf(ctx, mine.company_id);
  return withTenant(asCompany, async (trx) => {
    const application = await repository.lockForWithdraw(trx, asCompany, id);
    if (consent) {
      if (!await repository.withdrawConsent(trx, id)) return null;
      await record(trx, ctx, mine.company_id, { action: 'consent.withdrawn', entityId: id });
      if (['rejected', 'withdrawn'].includes(application.stage)) return { stage: application.stage };
    } else if (FINAL_STAGES.includes(application.stage)) throw new AppError('CANNOT_WITHDRAW', 'This application can no longer be withdrawn.', { details: { stage: application.stage } });
    await repository.setWithdrawn(trx, id);
    await repository.insertStage(trx, asCompany, { applicationId: id, from: application.stage, to: 'withdrawn', movedBy: ctx.userId, reason: consent ? 'Consent withdrawn' : null });
    await record(trx, ctx, mine.company_id, { action: 'application.withdrawn', entityId: id, before: { stage: application.stage }, after: { stage: 'withdrawn' } });
    const name = await repository.personName(trx, application.company_candidate_id);
    const team = await campaigns.team(trx, asCompany, application.campaign_id);
    await events.publish(trx, [{ type: 'application.stage', id, userIds: [ctx.userId, ...team] }]);
    await notifications.notify(trx, asCompany, team, { type: 'application.withdrawn', title: `${name} withdrew from ${mine.job_title}`, link: `/app/applications/${id}` });
    return { stage: 'withdrawn' };
  });
}

/** For the copy of someone's data (CA-07.1): what each company got from them, and what came of it. */
export async function exportMine(trx) {
  const items = [];
  for (const row of await repository.listMine(trx)) {
    const sent = await resumes.companyParse(trx, { companyId: row.company_id }, row.resume_id);
    items.push({
      jobTitle: row.job_title, companyName: row.company_name, submittedAt: row.submitted_at, stage: row.stage, timeline: await repository.stagesOf(trx, row.id),
      answers: repository.answersOf(row), scores: await scores.readCurrent(trx, row.id), resume: sent && resumes.toResumeView(sent), file: sent && { ...resumes.fileOf(sent), hash: sent.fileHash },
    });
  }
  return items;
}
