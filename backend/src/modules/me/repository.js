import { decrypt, encrypt } from '#src/lib/crypto.js';

export async function findMe(trx, ctx) {
  const row = await trx('users as u')
    .leftJoin('candidate_profiles as p', 'p.user_id', 'u.id')
    .leftJoin('companies as c', 'c.id', trx.raw('?::uuid', [ctx.companyId]))
    .where('u.id', ctx.userId)
    .first(
      'u.id', 'u.email', 'u.theme',
      trx.raw('coalesce(p.full_name, u.full_name) as full_name'),
      trx.raw('u.email_verified_at is not null as verified'),
      'p.phone', 'c.id as company_id', 'c.name as company_name', 'c.timezone',
      trx.raw('(select count(*)::int from notifications n where n.user_id = u.id and n.read_at is null) as unread'),
    );
  return { ...row, phone: decrypt(row.phone, 'candidate_profiles.phone') };
}

export const updateUser = (trx, userId, changes) => trx('users').where({ id: userId }).update(changes);

export const updateProfile = (trx, userId, { full_name, phone }) =>
  trx('candidate_profiles').where({ user_id: userId }).update({
    ...(full_name !== undefined && { full_name }),
    ...(phone !== undefined && { phone: encrypt(phone, 'candidate_profiles.phone') }),
  });
