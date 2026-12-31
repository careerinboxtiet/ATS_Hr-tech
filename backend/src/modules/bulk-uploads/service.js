import { randomUUID } from 'node:crypto';
import { BULK_MAX, BULK_MAX_BYTES, BULK_MAX_UNPACKED, NAME_MAX, RESUME_MAX_BYTES, SOURCE_NOTE_MAX } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { enqueue, enqueueMany, enqueueScoring } from '#src/jobs/queue.js';
import { AppError, invalidFields, isUniqueViolation, notFound } from '#src/lib/app-error.js';
import { emailHash } from '#src/lib/crypto.js';
import { paged, toPage } from '#src/lib/paged.js';
import { listZip, unzip } from '#src/lib/zip.js';
import * as applications from '#src/modules/applications/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as events from '#src/modules/events/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as settings from '#src/modules/settings/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as storage from '#src/storage/index.js';
import * as repository from './repository.js';

const incoming = (uploadId, key) => `${storage.incomingFolder(uploadId)}/${key}`;
/**
 * Staff cannot create people and applications: only the app does, from a file. Each use comes after a check, made as the
 * person themselves, that they can see the campaign. They stay the user, so what they did carries their name.
 */
const asSystem = (ctx) => ({ ...ctx, role: 'system' });

const toUpload = (u) => ({
  id: u.id, campaignId: u.campaign_id, campaignTitle: u.title, sourceNote: u.source_note, kind: u.kind, status: u.status, failureReason: u.failure_reason, total: u.total, createdAt: u.created_at, finishedAt: u.finished_at,
  counts: { queued: u.status === 'expanding' ? u.total : u.queued, done: u.done, duplicate: u.duplicate, needsAttention: u.needs_attention, failed: u.failed, discarded: u.discarded },
});
const toItem = (i) => ({
  id: i.id, fileName: i.file_name, status: i.status, reason: i.reason, applicationId: i.application_id, hasFile: Boolean(i.resume_id),
  duplicateOf: i.duplicate_of_application_id && { applicationId: i.duplicate_of_application_id, name: i.duplicate_name },
});

const PROGRESS_MS = 2000;
/** Upload → when its uploader was last told. Hundreds of files finish within minutes, and one look every two seconds is enough. */
const toldAt = new Map();
async function tellProgress(trx, item, isFinished) {
  const id = item.bulk_upload_id;
  if (!isFinished && Date.now() - (toldAt.get(id) ?? 0) < PROGRESS_MS) return;
  if (isFinished) toldAt.delete(id);
  else toldAt.set(id, Date.now());
  await events.publish(trx, [{ type: 'bulk.progress', id, userIds: [item.uploaded_by] }]);
}

const limitReached = (remaining) => new AppError('BULK_LIMIT_REACHED',
  remaining ? `You can add ${remaining} more ${remaining === 1 ? 'resume' : 'resumes'} to this campaign.` : `This campaign already has ${BULK_MAX} uploaded resumes, which is the most it can have.`, { details: { remaining } });
const remaining = async (trx, ctx, campaignId) => Math.max(0, BULK_MAX - (await repository.countUsed(trx, ctx, campaignId)));

/** @returns the source of the resumes. HR says where they came from before anything is stored (HR-08.2). */
function readSource({ sourceNote = '' }) {
  const note = sourceNote.trim();
  if (note.length < 2) throw invalidFields({ sourceNote: 'Tell us where these resumes came from first.' });
  if (note.length > SOURCE_NOTE_MAX) throw invalidFields({ sourceNote: `Use at most ${SOURCE_NOTE_MAX} characters.` });
  return note;
}

/**
 * Takes the files in and answers at once. Reading them happens in the worker, one job for each file.
 * @param receive streams the request to disk with the limits it is given
 */
export async function upload(ctx, campaignId, receive) {
  const left = await withTenant(ctx, async (trx) => {
    const campaign = await campaigns.requireVisible(trx, ctx, campaignId);
    if (campaign.status === 'draft') throw new AppError('CAMPAIGN_CLOSED', 'Publish this campaign before you upload resumes.');
    return remaining(trx, ctx, campaignId);
  });
  if (!left) throw limitReached(0);

  const id = randomUUID();
  try {
    const { fields, kind, files } = await receive({
      maxFiles: left, maxFileBytes: RESUME_MAX_BYTES, maxBytes: BULK_MAX_BYTES, tooMany: () => limitReached(left), begin: readSource, write: (key, stream) => storage.receive(incoming(id, key), stream) });
    const total = kind === 'zip' ? (await listZip(storage.pathOf(incoming(id, files[0].key)), { maxUnpacked: BULK_MAX_UNPACKED })).length : files.length;
    return await withTenant(ctx, async (trx) => {
      await repository.lockIntake(trx, campaignId);
      const now = await remaining(trx, ctx, campaignId);
      if (total > now) throw limitReached(now);
      await repository.insertUpload(trx, ctx, { id, campaignId, sourceNote: readSource(fields), kind, total, status: kind === 'zip' ? 'expanding' : 'processing' });
      if (kind === 'zip') await enqueue(trx, 'bulk.expand', { uploadId: id, companyId: ctx.companyId, key: files[0].key });
      else await addItems(trx, ctx, id, files.map((f) => ({ id: f.key, ...f })));
      await audit.record(trx, ctx, { action: 'bulk.uploaded', entityType: 'bulk_upload', entityId: id, after: { campaignId, kind, total } });
      return toUpload(await repository.findUpload(trx, ctx, id));
    });
  } catch (err) {
    await storage.removeFolder(storage.incomingFolder(id));
    throw err;
  }
}

async function addItems(trx, ctx, uploadId, files) {
  const items = files.map((f) => ({ ...f, reason: f.size > RESUME_MAX_BYTES ? 'too_large' : null }));
  await repository.insertItems(trx, ctx, uploadId, items);
  const jobs = items.filter((i) => !i.reason).map((i) => ({ itemId: i.id, companyId: ctx.companyId }));
  if (jobs.length) await enqueueMany(trx, 'bulk.item', jobs);
  else await finish(trx, ctx, uploadId);
}

/** Unpacks a ZIP into one file for each resume. Safe to repeat: nothing is recorded until all of it is on disk. */
export async function expand({ uploadId, companyId, key, isLastTry }) {
  const ctx = { role: 'system', companyId };
  const upload = await withTenant(ctx, (trx) => repository.findUpload(trx, ctx, uploadId));
  if (upload?.status !== 'expanding') return;
  try {
    const path = storage.pathOf(incoming(uploadId, key));
    const files = (await listZip(path, { maxUnpacked: BULK_MAX_UNPACKED })).map((f) => ({ ...f, id: randomUUID() }));
    await unzip(path, files.filter((f) => f.size <= RESUME_MAX_BYTES), (f, stream) => storage.receive(incoming(uploadId, f.id), stream));
    await withTenant(ctx, async (trx) => {
      if ((await repository.lockUpload(trx, ctx, uploadId)).status !== 'expanding') return;
      await repository.setUpload(trx, ctx, uploadId, { status: 'processing' });
      await addItems(trx, ctx, uploadId, files);
    });
  } catch (err) {
    // A ZIP that turns out to be broken will not get better.
    const isBroken = err instanceof AppError;
    if (isBroken || isLastTry) {
      await withTenant(ctx, async (trx) => {
        await repository.setUpload(trx, ctx, uploadId, { status: 'failed', failure_reason: isBroken ? err.fields.files : 'Something went wrong on our side. Upload this ZIP again.', finished_at: trx.fn.now() });
        await notifications.notify(trx, ctx, [upload.uploaded_by], { type: 'bulk.finished', title: `We couldn't open the ZIP for ${upload.title}`, link: `/app/uploads/${uploadId}` });
      });
      await storage.removeFolder(storage.incomingFolder(uploadId));
    }
    if (!isBroken) throw err;
  }
}

/** The caller holds the campaign's intake lock, so the last two files cannot each think the other is still waiting. */
async function finish(trx, ctx, uploadId) {
  if (!await repository.finishUpload(trx, ctx, uploadId)) return false;
  const u = await repository.findUpload(trx, ctx, uploadId);
  const waiting = u.duplicate + u.needs_attention + u.failed;
  await notifications.notify(trx, ctx, [u.uploaded_by], {
    type: 'bulk.finished', title: `${u.done} ${u.done === 1 ? 'resume' : 'resumes'} added to ${u.title}`, body: waiting ? `${waiting} need your attention.` : null, link: `/app/uploads/${uploadId}` });
  return true;
}

/** Reads one file and makes it an application, or says why not. One bad file never stops the others (HR-08.4). Safe to repeat. */
export async function readItem({ itemId, companyId, isLastTry }) {
  const ctx = { role: 'system', companyId };
  let read;
  let done = {};
  try {
    done = await withTenant(ctx, async (trx) => {
      const item = await repository.lockItem(trx, ctx, itemId);
      if (item?.status !== 'queued') return {};
      read = await resumes.readNew(trx, ctx, { name: item.file_name, bytes: await storage.read(incoming(item.bulk_upload_id, itemId)) }, item.today);
      await repository.lockIntake(trx, item.campaign_id);
      const result = read.problem ?? await place(trx, ctx, { ...item, resume_id: read.resumeId }, read);
      await repository.setItem(trx, ctx, itemId, { resume_id: read.resumeId, ...result });
      const isFinished = await finish(trx, ctx, item.bulk_upload_id);
      await tellProgress(trx, item, isFinished);
      return { uploadId: item.bulk_upload_id, isFinished };
    });
  } catch (err) {
    if (read?.storageKey) await resumes.removeFile(read.storageKey);
    if (isLastTry) done = await giveUp(ctx, itemId);
    if (done.isFinished) await storage.removeFolder(storage.incomingFolder(done.uploadId));
    throw err;
  }
  if (done.isFinished) await storage.removeFolder(storage.incomingFolder(done.uploadId));
  await skills.recordUnknownTerms(null, read?.unknownTerms ?? []);
}

const giveUp = (ctx, itemId) =>
  withTenant(ctx, async (trx) => {
    const item = await repository.lockItem(trx, ctx, itemId);
    await repository.lockIntake(trx, item.campaign_id);
    await repository.setItem(trx, ctx, itemId, { status: 'failed', reason: 'error' });
    return { uploadId: item.bulk_upload_id, isFinished: await finish(trx, ctx, item.bulk_upload_id) };
  });

const valueOf = (fields, key) => fields.find((f) => f.key === key)?.value ?? null;

/** Turns a readable file into an application. The caller holds the intake lock. @returns what to record on the item */
async function place(trx, ctx, item, { parseId, fileHash, fields }) {
  const email = valueOf(fields, 'email');
  const hash = email && emailHash(email);
  const same = await repository.findSame(trx, ctx, item.campaign_id, { fileHash, emailHash: hash });
  if (same) return { status: 'duplicate', reason: same.same_file ? 'duplicate_file' : 'duplicate_email', duplicate_of_application_id: same.id };
  if (!email) return { status: 'needs_attention', reason: 'no_email' };

  let person = await repository.findPerson(trx, ctx, hash);
  if (!person) {
    person = { id: randomUUID(), full_name: (valueOf(fields, 'name') ?? item.file_name.replace(/\.\w+$/, '')).slice(0, NAME_MAX) };
    await repository.insertPerson(trx, ctx, { id: person.id, fullName: person.full_name, email, emailHash: hash, phone: valueOf(fields, 'phone') });
  }
  const id = randomUUID();
  await resumes.confirmForCompany(trx, parseId);
  await repository.insertApplication(trx, ctx, { id, campaignId: item.campaign_id, personId: person.id, resumeId: item.resume_id, sourceNote: item.source_note, asOfDate: item.today });
  await repository.insertFirstStage(trx, ctx, id);
  await repository.insertNotice(trx, ctx, { personId: person.id, applicationId: id, noticeVersion: await settings.noticeVersion(trx) });
  await audit.record(trx, ctx, { action: 'application.created', entityType: 'application', entityId: id, after: { campaignId: item.campaign_id, source: 'bulk' } });
  await enqueueScoring(trx, ctx.companyId, [id]);
  await sendNotice(trx, ctx, { applicationId: id, to: email, name: person.full_name, title: item.title, companyName: item.company_name });
  return { status: 'done', reason: null, application_id: id };
}

/** Everyone whose resume we got from someone else is told about it (HR-08.9). */
const sendNotice = (trx, ctx, { applicationId, to, name, title, companyName }) =>
  emails.queueCompanyEmail(trx, ctx, { to, templateKey: 'privacy_notice_bulk', applicationId, values: { candidate_name: name, job_title: title, company_name: companyName } });

export const get = (ctx, id, page) =>
  withTenant(ctx, async (trx) => {
    const row = await repository.findUpload(trx, ctx, id);
    if (!row) throw notFound();
    return { ...toUpload(row), noticesSent: await emails.canSend(trx), items: toPage(await paged(repository.listItems(trx, ctx, id), page), toItem) };
  });

export const list = (ctx, campaignId) =>
  withTenant(ctx, async (trx) => {
    await campaigns.requireVisible(trx, ctx, campaignId);
    return { items: (await repository.listUploads(trx, ctx, campaignId)).map(toUpload), remaining: await remaining(trx, ctx, campaignId) };
  });

export const attention = (ctx, campaignId, { reason, ...page }) =>
  withTenant(ctx, async (trx) => {
    await campaigns.requireVisible(trx, ctx, campaignId);
    return toPage(await paged(repository.listAttention(trx, ctx, campaignId, reason), page), toItem);
  });

async function requireItem(trx, ctx, id) {
  const item = await repository.findItem(trx, ctx, id);
  if (!item) throw notFound();
  return item;
}

/** One file with what we read from it and, for a duplicate, the resume we already have. */
export const getItem = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const item = await requireItem(trx, ctx, id);
    const view = async (resumeId) => { const parse = resumeId && await resumes.companyParse(trx, ctx, resumeId); return parse ? resumes.toResumeView(parse) : null; };
    const same = item.duplicate_of_application_id && await applications.requireApplication(trx, ctx, item.duplicate_of_application_id);
    return { ...toItem(item), sourceNote: item.source_note, resume: await view(item.resume_id),
      existing: same ? { applicationId: same.id, name: same.full_name, stage: same.stage, source: same.source, submittedAt: same.submitted_at, resume: await view(same.resume_id) } : null };
  });

export const file = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const item = await requireItem(trx, ctx, id);
    if (!item.resume_id) throw notFound();
    await audit.record(trx, ctx, { action: 'resume.downloaded', entityType: 'bulk_upload_item', entityId: id });
    return resumes.storedFile(trx, item.resume_id);
  });

/** What HR decides about a file that could not become an application by itself (HR-08.6, HR-08.7). */
export async function resolve(ctx, id, { action, email }) {
  await withTenant(ctx, (trx) => requireItem(trx, ctx, id));
  const system = asSystem(ctx);
  let unused = null;
  await withTenant(system, async (trx) => {
    const item = await repository.lockItem(trx, system, id);
    await repository.lockIntake(trx, item.campaign_id);
    if (!['needs_attention', 'duplicate', 'failed'].includes(item.status)) throw new AppError('ALREADY_HANDLED', 'This file has already been handled.');
    const fits = { set_email: item.reason === 'no_email', keep_existing: item.status === 'duplicate', use_new: item.status === 'duplicate', discard: item.status !== 'duplicate' }[action];
    if (!fits) throw invalidFields({ action: 'This cannot be done with this file.' });

    const steps = {
      set_email: async () => {
        const parse = await resumes.companyParse(trx, system, item.resume_id);
        const { fields } = await resumes.applyEdits(trx, system, parse, { fields: [{ key: 'email', value: email }] });
        return place(trx, system, item, { parseId: parse.id, fileHash: parse.fileHash, fields });
      },
      use_new: async () => {
        const application = await repository.lockApplication(trx, system, item.duplicate_of_application_id);
        if (application.stage === 'withdrawn') throw new AppError('NOT_ALLOWED', 'This candidate has withdrawn, so their resume can no longer change.');
        await resumes.confirmForCompany(trx, (await resumes.companyParse(trx, system, item.resume_id)).id);
        // The earlier resume stays: older scores point into it.
        await repository.setResume(trx, system, application.id, item.resume_id);
        await enqueueScoring(trx, ctx.companyId, [application.id]);
        return { status: 'done', reason: null, application_id: application.id };
      },
      leaveOut: async () => {
        if (item.resume_id) unused = await resumes.removeFromCompany(trx, item.resume_id);
        return { status: 'discarded' };
      },
    };
    const change = await (steps[action] ?? steps.leaveOut)();
    await repository.setItem(trx, system, id, { ...change, ...(change.status !== 'duplicate' && { resolved_by: ctx.userId, resolved_at: trx.fn.now() }) });
    await audit.record(trx, ctx, { action: 'bulk.resolved', entityType: 'bulk_upload_item', entityId: id, before: { status: item.status, reason: item.reason }, after: { action, status: change.status, applicationId: change.application_id } });
  });
  if (unused) await resumes.removeFile(unused);
  return withTenant(ctx, async (trx) => toItem(await requireItem(trx, ctx, id)));
}

/** HR corrects what we read from an uploaded resume. Someone who applied themselves has checked their own details. */
export async function correct(ctx, applicationId, changes) {
  await withTenant(ctx, (trx) => applications.requireApplication(trx, ctx, applicationId));
  const system = asSystem(ctx);
  try {
    return await withTenant(system, async (trx) => {
      const { source, stage, resume_id: resumeId, company_candidate_id: personId } = await repository.lockApplication(trx, system, applicationId);
      if (source !== 'bulk') throw new AppError('NOT_ALLOWED', 'The candidate checked these details, so only they can change them.');
      if (stage === 'withdrawn') throw new AppError('NOT_ALLOWED', 'This candidate has withdrawn, so their details can no longer change.');
      const current = await resumes.companyParse(trx, system, resumeId);
      if (!current) throw notFound();
      const parse = await resumes.applyEdits(trx, system, current, changes);

      const edited = Object.fromEntries((changes.fields ?? []).map((f) => [f.key, f.value]));
      const changed = await repository.updatePerson(trx, system, personId, { fullName: edited.name, email: edited.email, emailHash: edited.email && emailHash(edited.email), phone: edited.phone });
      if (changed && edited.email) {
        const a = await applications.requireApplication(trx, system, applicationId);
        await sendNotice(trx, system, { applicationId, to: a.email, name: a.full_name, title: a.job_title, companyName: a.company_name });
      }
      await audit.record(trx, ctx, { action: 'field.corrected', entityType: 'application', entityId: applicationId,
        after: { fields: Object.keys(edited), experiences: changes.experiences?.length ?? 0, educations: changes.educations?.length ?? 0 } });
      await enqueueScoring(trx, ctx.companyId, [applicationId]);
      return resumes.toResumeView(parse);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'company_candidates_email_uq')) throw invalidFields({ [`fields.${changes.fields.findIndex((f) => f.key === 'email')}.value`]: 'Another candidate already has this email address.' });
    throw err;
  }
}
