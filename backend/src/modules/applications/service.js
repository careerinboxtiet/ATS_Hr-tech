import { withTenant } from '#src/db/tenant.js';
import { findTitle, tokenize } from '#src/engine/index.js';
import { notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as scores from '#src/modules/scores/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as repository from './repository.js';

export const toRow = (r) => ({
  id: r.id, name: r.full_name, jdMatch: r.jd_match, quality: r.quality, parseRate: r.parse_rate === null ? null : Number(r.parse_rate), missingRequired: r.missing_required ?? [], experienceMonths: r.experience_months,
  noticePeriodDays: r.notice_period_days, stage: r.stage, consentWithdrawn: r.consent_withdrawn, stageChangedAt: r.stage_changed_at, source: r.source, submittedAt: r.submitted_at, olderRules: r.older_rules, scored: r.jd_match !== null,
});

/** What the list query needs besides the filters. A salary filter is answered here, because salaries are encrypted. */
async function listOptions(trx, ctx, campaignId, { ctc }) {
  const { min, max } = ctc ?? {};
  return {
    skillDbVersion: await skills.currentVersion(trx, ctx.companyId),
    onlyIds: ctc && (await repository.expectedCtcs(trx, ctx, campaignId)).filter((a) => a.ctc >= (min ?? 0) && a.ctc <= (max ?? Infinity)).map((a) => a.id),
  };
}

/** The ranked list (HR-04). */
export const list = (ctx, campaignId, filters) =>
  withTenant(ctx, async (trx) => {
    await campaigns.requireVisible(trx, ctx, campaignId);
    const options = await listOptions(trx, ctx, campaignId, filters);
    const page = await paged(repository.list(trx, ctx, campaignId, filters, options), filters);
    const { older, unscored } = await repository.counts(trx, ctx, campaignId, options.skillDbVersion);
    return { ...toPage(page, toRow), olderRulesCount: older, unscoredCount: unscored };
  });

/** The same list for the Excel file: the same filters and the same order, all of it. */
export const listForExport = async (trx, ctx, campaignId, filters, limit) =>
  repository.listForExport(trx, ctx, campaignId, filters, { ...await listOptions(trx, ctx, campaignId, filters), limit });

const withJob = (r) => ({ ...toRow(r), campaignId: r.campaign_id, jobTitle: r.job_title });
/** Everyone who applied to any job of the company (SA-02.1). */
export const listAll = (ctx, filters) =>
  withTenant(ctx, async (trx) =>
    toPage(await paged(repository.listAll(trx, ctx, filters, { skillDbVersion: await skills.currentVersion(trx, ctx.companyId) }), filters), (r) => ({ ...withJob(r), lastMovedBy: r.last_moved_by })));
/** A score belongs to one job, so there is no overall rank: each row names the job it was scored for (SA-02.2). */
export const listTop = (ctx, { limit }) =>
  withTenant(ctx, async (trx) => (await repository.listTop(trx, ctx, limit, await skills.currentVersion(trx, ctx.companyId))).map(withJob));

export async function requireApplication(trx, ctx, id) {
  const application = await repository.find(trx, ctx, id);
  if (!application) throw notFound();
  return application;
}

export const get = (ctx, id) => withTenant(ctx, (trx) => read(trx, ctx, id));

/** Everything on the candidate page. The Platform Owner's single look at someone comes through here too, with that company in `ctx`. */
export async function read(trx, ctx, id) {
  const a = await requireApplication(trx, ctx, id);
  const reference = await skills.getReference(trx, ctx);
  const parse = await resumes.companyParse(trx, ctx, a.resume_id);
  const { jdMatch, quality } = await scores.readCurrent(trx, id);
  const link = (key) => parse?.fields.find((f) => f.key === key)?.value ?? null;
  return {
    application: { id, stage: a.stage, stageChangedAt: a.stage_changed_at, source: a.source, sourceNote: a.resume_source_note, submittedAt: a.submitted_at, noticePeriodDays: a.notice_period_days, currentCtc: a.current_ctc, expectedCtc: a.expected_ctc,
      flags: parse?.flags ?? [], consentWithdrawn: a.consent_withdrawn },
    candidate: { id: a.company_candidate_id, name: a.full_name, deleted: a.deleted, email: a.email, phone: a.phone, links: ['linkedin', 'github', 'portfolio'].map(link).filter(Boolean) },
    campaign: { id: a.campaign_id, title: a.job_title, companyName: a.company_name },
    resume: parse && resumes.toResumeView(parse, { asOfDate: a.as_of, family: findTitle(reference, tokenize(a.job_title))?.title.family ?? null, candidateId: a.candidate_user_id }),
    scores: { jdMatch, quality }, fit: scores.skillsTable(jdMatch), olderRules: Boolean(jdMatch) && (a.older_version || jdMatch.versions.skillDb !== reference.skillDbVersion),
  };
}

/** How many people the next purge would take with this retention (SA-05.4). */
export const countDue = (trx, ctx, months) => repository.countDue(trx, ctx, months);

/** Null once the person deleted their account: the file waits for the purge and nobody may open it. */
async function requireParse(trx, ctx, resumeId) {
  const parse = await resumes.companyParse(trx, ctx, resumeId);
  if (!parse) throw notFound();
  return parse;
}

/** The original file. Reading it on the page and saving it are both recorded (HR-05.7). */
export const file = (ctx, id, { view }) =>
  withTenant(ctx, async (trx) => {
    const { resume_id: resumeId } = await requireApplication(trx, ctx, id);
    await audit.record(trx, ctx, { action: view ? 'resume.viewed' : 'resume.downloaded', entityType: 'application', entityId: id });
    return resumes.fileOf(await requireParse(trx, ctx, resumeId));
  });

export const positions = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const { resume_id: resumeId } = await requireApplication(trx, ctx, id);
    await requireParse(trx, ctx, resumeId);
    return { ranges: await resumes.positionsOf(trx, ctx, resumeId) };
  });

export const history = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const a = await requireApplication(trx, ctx, id);
    // The candidate is not a colleague, so their account is not readable here. Their name comes from the application.
    const nameOf = (h) => h.full_name ?? (h.moved_by && h.moved_by === a.candidate_user_id ? a.full_name : null);
    return {
      stages: (await repository.stagesOf(trx, id)).map((h) => ({ from: h.from_stage, to: h.to_stage, movedBy: h.moved_by && { id: h.moved_by, name: nameOf(h) }, at: h.moved_at, reason: h.reason })),
      emails: await emails.listOfApplication(trx, id),
      past: (await repository.pastOf(trx, id)).map((p) => ({ applicationId: p.application_id, jobTitle: p.job_title, submittedAt: p.submitted_at, jdMatch: p.jd_match, quality: p.quality, finalStage: p.stage, canOpen: p.can_open })),
    };
  });
