import { REASON_MIN } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError, notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as applicationsOf from '#src/modules/applications/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as repository from './repository.js';

const FIGURES = { campaignsCreated: 'campaigns_created', applicants: 'applicants', stageMoves: 'stage_moves', emailsSent: 'emails_sent' };
const figures = (read) => Object.fromEntries(Object.entries(FIGURES).map(([key, column]) => [key, read(column)]));

export const activity = (ctx, range) =>
  withTenant(ctx, async (trx) => {
    const rows = await repository.activity(trx, range);
    return { totals: figures((column) => rows.reduce((sum, r) => sum + r[column], 0)), byCompany: rows.map((r) => ({ id: r.id, name: r.name, status: r.status, ...figures((column) => r[column]) })) };
  });

const toCampaign = (c) => ({
  id: c.id, title: c.title, company: { id: c.company_id, name: c.company_name }, owner: c.owner_name, status: c.status, location: c.location, startDate: c.starts, endDate: c.ends, createdAt: c.created_at,
  counts: { applicants: c.applicants, shortlisted: c.shortlisted, selected: c.selected } });
export const campaigns = (ctx, filters) => withTenant(ctx, async (trx) => toPage(await paged(repository.campaigns(trx, filters), filters), toCampaign));

/** Who applied, without saying who: names are only on the candidate page, behind a reason (PO-02.2). */
export const applications = (ctx, campaignId, page) =>
  withTenant(ctx, async (trx) => {
    const campaign = await repository.findCampaign(trx, campaignId);
    if (!campaign) throw notFound();
    const list = toPage(await paged(repository.applications(trx, campaignId), page), (a) => ({ id: a.id, submittedAt: a.submitted_at, stage: a.stage, source: a.source, jdMatch: a.jd_match }));
    return { campaign: toCampaign(campaign), ...list };
  });

/** The log entry is committed before anything is read, so there is no look without one. */
export async function view(ctx, id, { reason }) {
  if (reason.length < REASON_MIN) throw new AppError('REASON_REQUIRED', `Write why you need to see this candidate, in at least ${REASON_MIN} characters.`);
  const companyId = await withTenant(ctx, async (trx) => {
    const found = await repository.openApplication(trx, id);
    if (!found) throw notFound();
    await audit.record(trx, ctx, { action: 'po.application_viewed', entityType: 'application', entityId: id, companyId: found.company_id, reason });
    return found.company_id;
  });
  return withTenant(ctx, async (trx) => {
    await repository.openApplication(trx, id);
    return applicationsOf.read(trx, { ...ctx, companyId }, id);
  });
}
