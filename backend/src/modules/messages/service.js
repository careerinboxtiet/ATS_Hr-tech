import { withTenant } from '#src/db/tenant.js';
import { invalidFields } from '#src/lib/app-error.js';
import * as audit from '#src/modules/audit/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as users from '#src/modules/users/service.js';

/** A message to one, several or all HR people, in the app and if wanted by email (SA-06.1). */
export const send = (ctx, { userIds, title, body, alsoEmail }) =>
  withTenant(ctx, async (trx) => {
    const people = await users.hrPeople(trx, ctx, userIds === 'all' ? undefined : userIds);
    if (!people.length || (userIds !== 'all' && people.length !== new Set(userIds).size)) throw invalidFields({ userIds: 'Choose people who work here now.' });
    if (alsoEmail) await emails.requireSmtp(trx);
    await notifications.notify(trx, ctx, people.map((p) => p.id), { type: 'message', title, body });
    if (alsoEmail) for (const p of people) await emails.queueCompanyEmail(trx, ctx, { to: p.email, templateKey: 'hr_message', template: { subject: '{{title}}', body: '{{message}}' }, values: { title, message: body } });
    await audit.record(trx, ctx, { action: 'message.sent', entityType: 'message', after: { userIds: people.map((p) => p.id), alsoEmail } });
    return { sent: people.length };
  });
