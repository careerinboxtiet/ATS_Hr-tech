import { randomUUID } from 'node:crypto';
import { withTenant } from '#src/db/tenant.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as events from '#src/modules/events/service.js';
import * as repository from './repository.js';

/** Tells people in the app, in the caller's transaction. The person who did it already knows. */
export async function notify(trx, ctx, userIds, { type, title, body = null, link = null }) {
  const rows = [...new Set(userIds)].filter((id) => id && id !== ctx.userId).map((userId) => ({ id: randomUUID(), company_id: ctx.companyId ?? null, user_id: userId, type, title, body, link, sent_by: ctx.userId ?? null }));
  if (!rows.length) return;
  await repository.insert(trx, rows);
  await events.publish(trx, rows.map((r) => ({ type: 'notification.new', id: r.id, userIds: [r.user_id] })));
}

const toNotification = (n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, createdAt: n.created_at, readAt: n.read_at });
export const list = (ctx, filters) => withTenant(ctx, async (trx) => toPage(await paged(repository.list(trx, ctx, filters), filters), toNotification));

/** The event tells this person's other tabs and devices, so the count is the same everywhere (ALL-03.5). */
export const markRead = (ctx, { ids }) =>
  withTenant(ctx, async (trx) => {
    if (await repository.markRead(trx, ctx, ids)) await events.publish(trx, [{ type: 'notification.read', id: ctx.userId, userIds: [ctx.userId] }]);
  });
