import { inCompany } from '#src/db/tenant.js';
import { decrypt } from '#src/lib/crypto.js';

export const find = async (trx, ctx, id) => {
  const row = await inCompany(trx('applications as a').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id').join('campaigns as c', 'c.id', 'a.campaign_id').join('companies as co', 'co.id', 'a.company_id'), ctx, 'a.company_id')
    .where('a.id', id).first('a.id', 'a.stage', 'cc.full_name', 'cc.email', 'c.title', 'co.name',
      trx.raw('exists (select 1 from consents k where k.application_id = a.id and k.withdrawn_at is not null) as consent_withdrawn'));
  return row && { id: row.id, stage: row.stage, email: decrypt(row.email, 'company_candidates.email'), candidateName: row.full_name, jobTitle: row.title, companyName: row.name, consentWithdrawn: row.consent_withdrawn };
};
export const nameOf = (trx, userId) => trx('users').where({ id: userId }).first('full_name').then((r) => r?.full_name);
