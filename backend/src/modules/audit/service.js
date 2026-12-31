import { withTenant } from '#src/db/tenant.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as repository from './repository.js';

/**
 * Writes one audit row in the caller's transaction, so the action and its record succeed or fail together.
 * `before` and `after` hold ids, keys and short values only: never names, contact details or resume text.
 */
export const record = (trx, ctx, { action, entityType, entityId, companyId = ctx.companyId, before, after, reason }) =>
  repository.insert(trx, {
    company_id: companyId,
    actor_id: ctx.userId,
    actor_role: ctx.role,
    action,
    entity_type: entityType,
    entity_id: entityId,
    before,
    after,
    reason,
    ip: ctx.ip,
    request_id: ctx.requestId,
  });

const toEntry = (l) => ({
  id: l.id, at: l.created_at, actor: { id: l.actor_id, name: l.full_name, role: l.actor_role }, action: l.action, entityType: l.entity_type, entityId: l.entity_id, entityName: l.entity_name, before: l.before, after: l.after, reason: l.reason,
});
export const list = (ctx, filters) => withTenant(ctx, async (trx) => toPage(await paged(repository.list(trx, ctx, filters), filters), toEntry));
export const listAll = (ctx, filters) =>
  withTenant(ctx, async (trx) => toPage(await paged(repository.listAll(trx, ctx, filters), filters), (l) => ({ ...toEntry(l), company: l.company_id && { id: l.company_id, name: l.company_name } })));
