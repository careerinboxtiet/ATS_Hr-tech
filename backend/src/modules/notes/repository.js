import { inCompany } from '#src/db/tenant.js';

/** Own notes, shared ones, and all of them for admins: row-level security decides (HR-07). */
const notes = (trx, ctx) => inCompany(trx('notes as n').join('users as u', 'u.id', 'n.author_id'), ctx, 'n.company_id').select('n.*', 'u.full_name');
export const list = (trx, ctx, applicationId) => notes(trx, ctx).where('n.application_id', applicationId).orderBy('n.created_at', 'desc');
export const find = (trx, ctx, id) => notes(trx, ctx).where('n.id', id).first();
export const insert = (trx, ctx, { id, applicationId, body, visibility }) =>
  trx('notes').insert({ id, company_id: ctx.companyId, application_id: applicationId, author_id: ctx.userId, body, visibility });
export const update = (trx, ctx, id, changes) => inCompany(trx('notes'), ctx).where({ id, author_id: ctx.userId }).update(changes);
