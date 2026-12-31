import { ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { invalidFields } from '#src/lib/app-error.js';
import * as repository from './repository.js';

const toMe = (row, ctx) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  role: ctx.role,
  company: row.company_id && { id: row.company_id, name: row.company_name, timezone: row.timezone },
  emailVerified: row.verified,
  theme: row.theme,
  unreadNotifications: row.unread,
  ...(ctx.role === ROLES.CANDIDATE && { phone: row.phone }),
});

export const getMe = (ctx) => withTenant(ctx, async (trx) => toMe(await repository.findMe(trx, ctx), ctx));

export function updateMe(ctx, { fullName, theme, phone }) {
  const isCandidate = ctx.role === ROLES.CANDIDATE;
  if (phone !== undefined && !isCandidate) throw invalidFields({ phone: 'Only candidates have a phone number here.' });

  return withTenant(ctx, async (trx) => {
    const user = { ...(theme && { theme }), ...(fullName && !isCandidate && { full_name: fullName }) };
    if (Object.keys(user).length) await repository.updateUser(trx, ctx.userId, user);
    if (isCandidate && (fullName !== undefined || phone !== undefined)) {
      await repository.updateProfile(trx, ctx.userId, { full_name: fullName, phone });
    }
    return toMe(await repository.findMe(trx, ctx), ctx);
  });
}
