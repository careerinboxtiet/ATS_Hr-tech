import { randomUUID } from 'node:crypto';
import { withTenant } from '#src/db/tenant.js';
import { notFound } from '#src/lib/app-error.js';
import * as applications from '#src/modules/applications/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as repository from './repository.js';

const toNote = (ctx) => (n) => ({ id: n.id, author: { id: n.author_id, name: n.full_name }, body: n.body, visibility: n.visibility, createdAt: n.created_at, updatedAt: n.updated_at, canEdit: n.author_id === ctx.userId });

export const list = (ctx, applicationId) =>
  withTenant(ctx, async (trx) => {
    await applications.requireApplication(trx, ctx, applicationId);
    return (await repository.list(trx, ctx, applicationId)).map(toNote(ctx));
  });

export const add = (ctx, applicationId, input) =>
  withTenant(ctx, async (trx) => {
    await applications.requireApplication(trx, ctx, applicationId);
    const id = randomUUID();
    await repository.insert(trx, ctx, { id, applicationId, ...input });
    await audit.record(trx, ctx, { action: 'note.added', entityType: 'note', entityId: id, after: { applicationId, visibility: input.visibility } });
    return toNote(ctx)(await repository.find(trx, ctx, id));
  });

/** Only the author may change a note (G-02). */
export const update = (ctx, id, changes) =>
  withTenant(ctx, async (trx) => {
    if (!(await repository.update(trx, ctx, id, changes))) throw notFound();
    await audit.record(trx, ctx, { action: 'note.updated', entityType: 'note', entityId: id, after: { fields: Object.keys(changes), ...(changes.visibility && { visibility: changes.visibility }) } });
    return toNote(ctx)(await repository.find(trx, ctx, id));
  });
