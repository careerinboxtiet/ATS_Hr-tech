import { inCompany } from '#src/db/tenant.js';
import { within } from '#src/lib/paged.js';

export const insert = (trx, row) => trx('audit_logs').insert(row);

/** With the names of what each entry is about, as far as the reader may see them. The log itself only holds ids. */
export const list = (trx, ctx, filters) => inCompany(entries(trx, ctx, filters), ctx, 'l.company_id');
/** Every company's entries, or one company's. Row-level security gives them to the Platform Owner only. */
export const listAll = (trx, ctx, { companyId, ...filters }) =>
  entries(trx, { companyId }, filters).leftJoin('companies as co', 'co.id', 'l.company_id').select('co.name as company_name').modify((q) => { if (companyId) q.where('l.company_id', companyId); });

const entries = (trx, ctx, { actor, action, campaign, ...range }) =>
  trx('audit_logs as l').leftJoin('users as u', 'u.id', 'l.actor_id').modify((q) => {
    if (actor) q.where('l.actor_id', actor);
    if (action) q.where('l.action', action);
    if (campaign) {
      q.where((w) => w.where('l.entity_id', campaign).orWhereRaw(`l.after->>'campaignId' = ?`, [campaign])
        .orWhereIn('l.entity_id', trx('applications').where({ campaign_id: campaign }).select('id')).orWhereIn('l.entity_id', trx('bulk_uploads').where({ campaign_id: campaign }).select('id')));
    }
    within(q, 'l.created_at', range, ctx.companyId);
  }).orderBy([{ column: 'l.created_at', order: 'desc' }, 'l.id']).select('l.*', 'u.full_name', trx.raw(`case l.entity_type
      when 'campaign' then (select c.title from campaigns c where c.id = l.entity_id)
      when 'application' then (select cc.full_name from applications a join company_candidates cc on cc.id = a.company_candidate_id where a.id = l.entity_id)
      when 'user' then (select p.full_name from users p where p.id = l.entity_id)
      when 'skill' then (select s.name from skills s where s.id = l.entity_id) end as entity_name`));
