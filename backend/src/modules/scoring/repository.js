import { inCompany } from '#src/db/tenant.js';

/** Locked, so two scoring jobs for one application cannot both save a current score. */
export const lockApplication = (trx, ctx, id) =>
  inCompany(trx('applications'), ctx).where({ id }).forUpdate().first('id', 'campaign_id', 'resume_id', 'stage', trx.raw('as_of_date::text as as_of_date'),
    trx.raw('(select cc.user_id from company_candidates cc where cc.id = applications.company_candidate_id) as user_id'));
export const listToScore = (trx, ctx, campaignId) => inCompany(trx('applications'), ctx).where({ campaign_id: campaignId }).whereNot({ stage: 'withdrawn' }).orderBy('id').pluck('id');
