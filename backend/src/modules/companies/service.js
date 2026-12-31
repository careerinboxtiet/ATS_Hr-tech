import { randomUUID } from 'node:crypto';
import { ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { invalidFields, isUniqueViolation, notFound } from '#src/lib/app-error.js';
import * as audit from '#src/modules/audit/service.js';
import * as auth from '#src/modules/auth/service.js';
import * as users from '#src/modules/users/service.js';
import * as repository from './repository.js';

const toCompany = (row) => ({
  id: row.id, name: row.name, slug: row.slug, status: row.status, timezone: row.timezone,
  users: row.users, campaigns: row.campaigns, applicants: row.applicants, createdAt: row.created_at,
});

export const list = (ctx, filters) =>
  withTenant(ctx, async (trx) => (await repository.list(trx, filters)).map(toCompany));

/** Creates the company and invites its first SuperAdmin together: neither exists without the other. */
export const create = (ctx, { superAdmin, ...input }) =>
  withTenant(ctx, async (trx) => {
    const id = randomUUID();
    await repository.insert(trx, { id, ...input });
    await audit.record(trx, ctx, {
      action: 'company.created', entityType: 'company', entityId: id, companyId: id, after: { slug: input.slug },
    });
    await users.addInvited(trx, ctx, { ...superAdmin, companyId: id, companyName: input.name, role: ROLES.SUPERADMIN });
    return toCompany(await repository.find(trx, id));
  }).catch((err) => {
    if (isUniqueViolation(err, 'companies_slug_key')) throw invalidFields({ slug: 'Another company uses this short name.' });
    return users.rethrowEmailTaken(err, 'superAdmin.email');
  });

/** Suspending logs the staff out and closes the company's jobs. Nothing is deleted, so it can be undone (PO-01.2). */
export const update = (ctx, id, { status, ...input }) =>
  withTenant(ctx, async (trx) => {
    const before = await repository.lock(trx, id);
    if (!before) throw notFound();
    const record = (entry) => audit.record(trx, ctx, { entityType: 'company', entityId: id, companyId: id, ...entry });
    if (Object.keys(input).length) {
      await repository.update(trx, id, input);
      await record({ action: 'company.updated', before: Object.fromEntries(Object.keys(input).map((k) => [k, before[k]])), after: input });
    }
    if (status && status !== before.status) {
      await repository.update(trx, id, { status });
      if (status === 'suspended') for (const userId of await repository.staffOf(trx, id)) await auth.revokeAllSessions(trx, userId);
      await record({ action: status === 'suspended' ? 'company.suspended' : 'company.reactivated', before: { status: before.status }, after: { status } });
    }
    return toCompany(await repository.find(trx, id));
  });
