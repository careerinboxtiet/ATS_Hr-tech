import { withTenant } from '#src/db/tenant.js';
import { companyTransport } from '#src/email/transport.js';
import { AppError, invalidFields } from '#src/lib/app-error.js';
import { publicAddress } from '#src/lib/safe-host.js';
import * as applications from '#src/modules/applications/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as repository from './repository.js';

export const defaultWeights = (trx) => repository.find(trx, 'default_weights');
export const noticeVersion = async (trx) => (await repository.find(trx, 'notice_version')).value;
export const hasSmtp = async (trx) => Boolean(await repository.find(trx, 'smtp'));
/** Everything needed to send in the company's name, password included. Null when email is not set up. Never leaves the server. */
export async function sender(trx, ctx) {
  const smtp = await repository.findWithSecret(trx, 'smtp');
  return smtp ? { ...smtp, fromName: (await repository.company(trx, ctx)).name } : null;
}

const read = async (trx, ctx) => {
  const smtp = await repository.findWithSecret(trx, 'smtp');
  const company = await repository.company(trx, ctx);
  return {
    defaultWeights: await defaultWeights(trx), timezone: company.timezone, retentionMonths: company.retention_months,
    smtp: smtp ? { host: smtp.host, port: smtp.port, user: smtp.user, from: smtp.from, passwordSet: Boolean(smtp.password) } : null,
  };
};
export const get = (ctx) => withTenant(ctx, (trx) => read(trx, ctx));

const canReach = (host) => publicAddress(host).catch((err) => { throw err instanceof AppError ? err : invalidFields({ 'smtp.host': 'We could not find this server. Check the name.' }); });

export async function update(ctx, { defaultWeights: weights, smtp, retentionMonths }) {
  if (smtp) await canReach(smtp.host);
  return withTenant(ctx, async (trx) => {
    const changed = [];
    if (weights) { await repository.save(trx, ctx, 'default_weights', weights); changed.push('defaultWeights'); }
    if (retentionMonths) { await repository.setRetention(trx, retentionMonths); changed.push('retentionMonths'); }
    if (smtp === null) { await repository.remove(trx, ctx, 'smtp'); changed.push('smtp'); }
    else if (smtp) {
      const { password, ...value } = smtp;
      const before = await repository.findWithSecret(trx, 'smtp');
      const sameLogin = before && ['host', 'port', 'user'].every((k) => before[k] === value[k]);
      // Otherwise anyone who can open this page could point the saved password at a server of their own and read it there.
      if (value.user && !password && !(sameLogin && before.password)) throw invalidFields({ 'smtp.password': 'Enter the password for this server.' });
      await repository.save(trx, ctx, 'smtp', value, value.user ? password || before.password : null);
      changed.push('smtp');
    }
    await audit.record(trx, ctx, { action: 'settings.updated', entityType: 'settings', after: { fields: changed, ...(retentionMonths && { retentionMonths }) } });
    return read(trx, ctx);
  });
}

/** Shown before a shorter retention is saved, because the next night it cannot be taken back. */
export const retentionPreview = (ctx, { months }) => withTenant(ctx, async (trx) => ({ toPurgeAtNextRun: await applications.countDue(trx, ctx, months) }));

const PROBLEMS = {
  EAUTH: 'The server refused the user name or password.', ETLS: 'The server does not offer an encrypted connection.', EENVELOPE: 'The server refused the sender or the recipient address.',
  ENOTFOUND: 'We could not find this server. Check the name.', ETIMEDOUT: 'The server did not answer in time. Check the host and port.', ECONNECTION: 'We could not connect. Check the host and port.', ESOCKET: 'We could not connect. Check the host and port, and that the server has a valid certificate.',
};
/** Sends one real email with the saved settings, so a wrong password shows here and not at the first candidate. */
export async function testSmtp(ctx, { to }, makeTransport = companyTransport) {
  const smtp = await withTenant(ctx, (trx) => sender(trx, ctx));
  if (!smtp) throw invalidFields({ to: 'Save the email settings first.' });
  try {
    await (await makeTransport(smtp)).sendMail({ to, subject: `Test email from ${smtp.fromName}`, text: 'Your email settings work. Candidates will get emails from this address.' });
    return { ok: true };
  } catch (err) {
    if (err instanceof AppError) throw err;
    return { ok: false, error: PROBLEMS[err.code] ?? 'The server refused the email. Check the settings.' };
  }
}
