import { inCompany } from '#src/db/tenant.js';

const members = (trx, ctx) =>
  inCompany(trx('company_members as m').join('users as u', 'u.id', 'm.user_id'), ctx, 'm.company_id')
    .select('u.id', 'u.full_name', 'u.email', 'u.last_login_at', 'm.role', 'm.status',
      trx.raw('u.email_verified_at is not null as accepted'),
      trx.raw(`(select count(*)::int from campaigns c where c.owner_id = u.id and c.status = 'active') as active_campaigns`));

export const list = (trx, ctx, { status, role }) =>
  members(trx, ctx)
    .modify((q) => { if (status) q.where('m.status', status); if (role) q.where('m.role', role); })
    .orderBy('u.full_name');

export const find = (trx, ctx, userId) => members(trx, ctx).where('u.id', userId).first();

/** Locks the company's active SuperAdmins, so two changes at once cannot remove the last one. */
export async function lockActiveSuperadmins(trx, ctx) {
  const rows = await inCompany(trx('company_members'), ctx)
    .where({ role: 'superadmin', status: 'active' }).orderBy('user_id').forUpdate().select('user_id');
  return rows.map((r) => r.user_id);
}

export const updateMember = (trx, ctx, userId, changes) =>
  inCompany(trx('company_members'), ctx).where({ user_id: userId }).update(changes);

export async function insertInvited(trx, { id, companyId, email, fullName, role, invitedBy }) {
  await trx('users').insert({ id, email, full_name: fullName });
  await trx('company_members').insert({ company_id: companyId, user_id: id, role, invited_by: invitedBy });
}

export const activeRole = (trx, ctx, userId) => inCompany(trx('company_members'), ctx).where({ user_id: userId, status: 'active' }).first('role').then((r) => r?.role);
export const hrPeople = (trx, ctx, userIds) =>
  inCompany(trx('company_members as m').join('users as u', 'u.id', 'm.user_id'), ctx, 'm.company_id').where('m.status', 'active').whereIn('m.role', ['hr', 'head_hr'])
    .modify((q) => { if (userIds) q.whereIn('u.id', userIds); }).orderBy('u.id').select('u.id', 'u.email');

export const companyName = async (trx, ctx) => (await trx('companies').where({ id: ctx.companyId }).first('name')).name;
