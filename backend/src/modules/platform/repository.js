import { contains } from '#src/lib/paged.js';

// Views and functions made for the Platform Owner (05 §11.3). None of them has a candidate's name or contact details.
export const activity = (trx, { from = null, to = null }) => trx.raw('select * from public_api.po_activity(?, ?)', [from, to]).then((r) => r.rows);
export const campaigns = (trx, { companyId, status, q }) =>
  trx('public_api.po_campaigns').modify((query) => {
    if (companyId) query.where({ company_id: companyId });
    if (status) query.where({ status });
    if (q) contains(query, 'title', q);
  }).orderBy([{ column: 'created_at', order: 'desc' }, 'id']).select('*');
export const findCampaign = (trx, id) => trx('public_api.po_campaigns').where({ id }).first();
export const applications = (trx, campaignId) => trx('public_api.po_applications').where({ campaign_id: campaignId }).orderByRaw('jd_match desc nulls last, submitted_at, id').select('*');

/** Opens one application to the Platform Owner, until this transaction ends. */
export const openApplication = async (trx, id) => {
  await trx.raw(`select set_config('app.po_application_id', ?, true)`, [id]);
  return trx('applications').where({ id }).first('company_id');
};
