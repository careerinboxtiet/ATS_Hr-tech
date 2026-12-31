import { withTenant } from '#src/db/tenant.js';
import { totalMonths } from '#src/engine/index.js';
import { enqueueScoring } from '#src/jobs/queue.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as events from '#src/modules/events/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as scores from '#src/modules/scores/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as repository from './repository.js';

/**
 * Scores one application with its campaign's current rules (04 §8.3). Runs in the worker and is safe to repeat:
 * nothing is saved when neither the input nor the rules changed. It cannot touch the stage (INV-05).
 */
export async function scoreApplication({ applicationId, companyId }) {
  const ctx = { role: 'system', companyId };
  await withTenant(ctx, async (trx) => {
    const application = await repository.lockApplication(trx, ctx, applicationId);
    if (!application || application.stage === 'withdrawn') return;
    const { versionId, job } = await campaigns.rulesForScoring(trx, ctx, application.campaign_id);
    const reference = await skills.getReference(trx, ctx);
    const parse = await resumes.companyParse(trx, ctx, application.resume_id, reference);
    if (!parse) return;

    const asOf = application.as_of_date;
    const saved = await scores.saveCurrent(trx, {
      owner: { company_id: companyId }, parseId: parse.id,
      link: { application_id: applicationId, campaign_version_id: versionId, experience_months: totalMonths(parse.experiences, asOf).fullTime },
    }, [scores.calculate(parse, job, reference, asOf), scores.calculate(parse, null, reference, asOf)]);
    if (!saved.length) return;
    await campaigns.markUsed(trx, ctx, versionId);
    await events.publish(trx, [{ type: 'score.ready', id: applicationId, userIds: [application.user_id, ...await campaigns.team(trx, ctx, application.campaign_id)] }]);
    await audit.record(trx, ctx, { action: 'application.scored', entityType: 'application', entityId: applicationId, after: { versionId, ...Object.fromEntries(saved.map((s) => [s.type, s.total])) } });
  });
}

/** Queues everyone in the campaign again (HR-03.4). Old scores stay, marked as not current. */
export const rescoreCampaign = (ctx, campaignId) =>
  withTenant(ctx, async (trx) => {
    await campaigns.requireVisible(trx, ctx, campaignId);
    const ids = await repository.listToScore(trx, ctx, campaignId);
    if (ids.length) await enqueueScoring(trx, ctx.companyId, ids);
    await audit.record(trx, ctx, { action: 'campaign.rescored', entityType: 'campaign', entityId: campaignId, after: { applications: ids.length } });
    return { queued: ids.length };
  });
