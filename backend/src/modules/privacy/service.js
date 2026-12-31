import { readFile } from 'node:fs/promises';
import { withTenant } from '#src/db/tenant.js';
import { AppError, notFound } from '#src/lib/app-error.js';
import { zipStream } from '#src/lib/make-zip.js';
import { cleanName } from '#src/lib/upload.js';
import * as audit from '#src/modules/audit/service.js';
import * as auth from '#src/modules/auth/service.js';
import * as checks from '#src/modules/checks/service.js';
import * as me from '#src/modules/me/service.js';
import * as myApplications from '#src/modules/my-applications/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as repository from './repository.js';

const toConsent = (k) => ({ id: k.id, purpose: k.purpose, noticeVersion: k.notice_version, givenAt: k.given_at, withdrawnAt: k.withdrawn_at, application: k.application_id && { id: k.application_id, companyName: k.company_name, jobTitle: k.job_title, stage: k.stage } });
const listConsents = async (trx, ctx) => (await repository.consents(trx, ctx.userId)).map(toConsent);
export const consents = (ctx) => withTenant(ctx, async (trx) => ({ items: await listConsents(trx, ctx) }));

/** The company stops using the application (CA-07.2). Our own terms end with the account, not before. */
export async function withdraw(ctx, id) {
  const consent = (await withTenant(ctx, (trx) => listConsents(trx, ctx))).find((k) => k.id === id);
  if (!consent) throw notFound();
  if (!consent.application) throw new AppError('NOT_ALLOWED', 'To take this back, delete your account.');
  if (!consent.withdrawnAt) await myApplications.withdraw(ctx, consent.application.id, { consent: true });
}

const README = 'data.json has everything we store about you. The resumes folder has your files: the ones you uploaded, and the copies companies got.\n';

/**
 * Everything we hold about a person as one ZIP (CA-07.1). It goes straight to them and nothing is stored, so there is no
 * second copy that would have to be protected and deleted.
 */
export async function dataCopy(ctx) {
  const account = await me.getMe(ctx);
  const data = await withTenant(ctx, async (trx) => {
    await audit.record(trx, ctx, { action: 'data.exported', entityType: 'user', entityId: ctx.userId });
    return { resumes: await resumes.exportMine(trx, ctx), checks: await checks.exportMine(trx, ctx), applications: await myApplications.exportMine(trx), consents: await listConsents(trx, ctx) };
  });
  // The same file sent to five companies is in the ZIP once.
  const files = new Map();
  const withFileName = ({ file, ...item }) => {
    if (!file) return { ...item, file: null };
    if (!files.has(file.hash)) files.set(file.hash, { path: file.path, name: `resumes/${files.size + 1} ${cleanName(file.name)}` });
    return { ...item, file: files.get(file.hash).name };
  };
  const { fullName, email, phone, emailVerified } = account;
  const json = { createdAt: new Date(), account: { fullName, email, phone, emailVerified }, resumes: data.resumes.map(withFileName), resumeChecks: data.checks, applications: data.applications.map(withFileName), consents: data.consents };
  async function* entries() {
    yield ['README.txt', README];
    yield ['data.json', JSON.stringify(json, null, 2)];
    for (const { path, name } of files.values()) yield [name, await readFile(path)];
  }
  return { name: 'my-ats-score-finder-data.zip', zip: zipStream(entries()) };
}

/** Hidden at once everywhere, erased later by the nightly purge (CA-07.3). */
export async function deleteAccount(ctx, { password }) {
  await auth.requirePassword(ctx, password);
  return withTenant(ctx, async (trx) => {
    const closed = await repository.closeAccount(trx);
    await auth.revokeAllSessions(trx, ctx.userId);
    return { hiddenAt: closed.hidden_at, purgeAfter: closed.purge_after };
  });
}
