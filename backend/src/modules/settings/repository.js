import { decrypt, encrypt } from '#src/lib/crypto.js';

const SECRET = 'settings.secret_value';

/** The company's own value if it has one, otherwise the platform's. */
const row = (trx, key) => trx('settings').where({ setting_key: key }).orderByRaw('company_id is null').first('value', 'secret_value');
export const find = (trx, key) => row(trx, key).then((r) => r?.value);
export const findWithSecret = async (trx, key) => { const r = await row(trx, key); return r && { ...r.value, password: decrypt(r.secret_value, SECRET) }; };

/** Whether the company that is asking has this short name. */
export const isCompany = async (trx, slug) => Boolean(await trx('companies').whereRaw('id = app.cid()').where({ slug }).first('id'));

export const save = (trx, ctx, key, value, secret = null) =>
  trx.raw(`insert into settings (company_id, setting_key, value, secret_value) values (?, ?, ?, ?)
           on conflict (coalesce(company_id, '00000000-0000-0000-0000-000000000000'), setting_key) do update set value = excluded.value, secret_value = excluded.secret_value`,
  [ctx.companyId, key, JSON.stringify(value), encrypt(secret, SECRET)]);
export const remove = (trx, ctx, key) => trx('settings').where({ company_id: ctx.companyId, setting_key: key }).del();
export const company = (trx, ctx) => trx('companies').where({ id: ctx.companyId }).first('name', 'timezone', 'retention_months');
/** A SuperAdmin may change this one column of their company, through the function only. */
export const setRetention = (trx, months) => trx.raw('select app.set_retention(?)', [months]);
