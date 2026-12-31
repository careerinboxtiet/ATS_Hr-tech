import { inCompany } from '#src/db/tenant.js';

export const list = (trx, ctx) => inCompany(trx('email_templates'), ctx).select('template_key', 'subject', 'body');
export const find = (trx, ctx, key) => inCompany(trx('email_templates'), ctx).where({ template_key: key }).first('subject', 'body');
export const save = (trx, ctx, key, { subject, body }) =>
  trx.raw(`insert into email_templates (company_id, template_key, subject, body) values (?, ?, ?, ?)
           on conflict (coalesce(company_id, '00000000-0000-0000-0000-000000000000'), template_key) do update set subject = excluded.subject, body = excluded.body`, [ctx.companyId, key, subject, body]);
export const remove = (trx, ctx, key) => inCompany(trx('email_templates'), ctx).where({ template_key: key }).del();
