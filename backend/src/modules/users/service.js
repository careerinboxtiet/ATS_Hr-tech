import { randomUUID } from 'node:crypto';
import { ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError, invalidFields, isUniqueViolation, notFound } from '#src/lib/app-error.js';
import * as audit from '#src/modules/audit/service.js';
import * as auth from '#src/modules/auth/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as repository from './repository.js';

const toUser = (row) => ({
  id: row.id, name: row.full_name, email: row.email, role: row.role, status: row.status,
  lastLoginAt: row.last_login_at, activeCampaigns: row.active_campaigns,
});

export const list = (ctx, filters) =>
  withTenant(ctx, async (trx) => (await repository.list(trx, ctx, filters)).map(toUser));

/** Adds an invited member and emails the link. Also used when a new company gets its first SuperAdmin. */
export async function addInvited(trx, ctx, { companyId, companyName, email, fullName, role }) {
  const id = randomUUID();
  await repository.insertInvited(trx, { id, companyId, email, fullName, role, invitedBy: ctx.userId });
  await auth.sendInvite(trx, ctx, { userId: id, email, companyName, role });
  await audit.record(trx, ctx, { action: 'user.invited', entityType: 'user', entityId: id, companyId, after: { role } });
  return id;
}

/** One email is one account (ACC-1). `field` is where the form shows the problem. */
export function rethrowEmailTaken(err, field) {
  if (isUniqueViolation(err, 'users_email_uq')) throw invalidFields({ [field]: 'This email already has an account.' });
  throw err;
}

export const invite = (ctx, input) =>
  withTenant(ctx, async (trx) => {
    const companyName = await repository.companyName(trx, ctx);
    const id = await addInvited(trx, ctx, { ...input, companyId: ctx.companyId, companyName });
    return toUser(await repository.find(trx, ctx, id));
  }).catch((err) => rethrowEmailTaken(err, 'email'));

/** A new link for someone who has not joined yet. The one they had stops working (AC-ALL-01-5). */
export const inviteAgain = (ctx, userId) =>
  withTenant(ctx, async (trx) => {
    const user = await repository.find(trx, ctx, userId);
    if (!user) throw notFound();
    if (user.status !== 'invited') throw new AppError('NOT_ALLOWED', 'This person has already joined.');
    await auth.sendInvite(trx, ctx, { userId, email: user.email, companyName: await repository.companyName(trx, ctx), role: user.role });
    await audit.record(trx, ctx, { action: 'user.invited', entityType: 'user', entityId: userId, after: { role: user.role, again: true } });
  });

/** Their role if they work here now. */
export const activeRole = (trx, ctx, userId) => repository.activeRole(trx, ctx, userId);
/** Active HR and Head HR, all of them or only these. */
export const hrPeople = (trx, ctx, userIds) => repository.hrPeople(trx, ctx, userIds);

export const update = (ctx, userId, { role, status }) =>
  withTenant(ctx, async (trx) => {
    const activeSuperadmins = await repository.lockActiveSuperadmins(trx, ctx);
    const before = await repository.find(trx, ctx, userId);
    if (!before) throw notFound();

    // Someone who never accepted their invite goes back to `invited`, not straight to `active`.
    const nextStatus = status === 'active' && !before.accepted ? 'invited' : (status ?? before.status);
    const nextRole = role ?? before.role;

    const staysActiveSuperadmin = nextRole === ROLES.SUPERADMIN && nextStatus === 'active';
    if (activeSuperadmins.length === 1 && activeSuperadmins[0] === userId && !staysActiveSuperadmin) {
      throw new AppError('LAST_SUPERADMIN', 'A company needs at least one active admin.');
    }

    if (nextRole !== before.role) {
      await audit.record(trx, ctx, {
        action: 'user.role_changed', entityType: 'user', entityId: userId, before: { role: before.role }, after: { role: nextRole },
      });
    }
    if (nextStatus !== before.status) {
      const deactivating = nextStatus === 'deactivated';
      if (deactivating) await auth.revokeAllSessions(trx, userId);
      await audit.record(trx, ctx, {
        action: deactivating ? 'user.deactivated' : 'user.reactivated', entityType: 'user', entityId: userId,
        before: { status: before.status }, after: { status: nextStatus },
      });
    }
    await repository.updateMember(trx, ctx, userId, { role: nextRole, status: nextStatus });

    // Nobody would look after these any more, so the screen offers to hand them to someone else (SA-02).
    const campaignsToReassign = nextStatus === 'deactivated' ? await campaigns.unfinishedOf(trx, ctx, userId) : [];
    return { ...toUser(await repository.find(trx, ctx, userId)), campaignsToReassign };
  });
