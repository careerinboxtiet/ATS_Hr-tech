import { createHash, randomUUID } from 'node:crypto';
import { DEFAULT_TIMEZONE, RESUME_MAX_BYTES, ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { PARSER_VERSION, findTitle, isFresherResume, parseResume, relatedMonths, rereadSkills, studySpansOf, tokenize, totalMonths } from '#src/engine/index.js';
import { enqueue } from '#src/jobs/queue.js';
import { AppError, invalidFields, notFound } from '#src/lib/app-error.js';
import { extractFile } from '#src/lib/extract.js';
import { MIME, sniff } from '#src/lib/file-type.js';
import { today, toMonthNumber, toMonthObject } from '#src/lib/time.js';
import { tooLarge } from '#src/lib/upload.js';
import * as events from '#src/modules/events/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as storage from '#src/storage/index.js';
import * as repository from './repository.js';

const wrongType = (reason) => new AppError('FILE_TYPE_NOT_ALLOWED',
  reason === 'old_doc' ? 'Please save this file as PDF or DOCX first.' : 'Please upload a PDF or DOCX file.', { details: { reason } });

/** Refuses anything that is not a readable type or is too large. @returns {'pdf' | 'docx'} */
export function checkFile(bytes) {
  if (bytes.length > RESUME_MAX_BYTES) throw tooLarge(RESUME_MAX_BYTES);
  const type = sniff(bytes);
  if (type === 'locked') throw new AppError('RESUME_LOCKED', 'This file is locked. Remove the password and try again.');
  if (!MIME[type]) throw wrongType(type === 'old_doc' ? 'old_doc' : 'not_pdf_docx');
  return type;
}

/** Stores the file and its empty parse in the caller's transaction. A rollback also removes the file. */
export async function store(trx, ctx, { name, bytes }) {
  const type = checkFile(bytes);
  const [resumeId, parseId] = [randomUUID(), randomUUID()];
  const storageKey = await storage.save(ctx.companyId ? storage.companyFolder(ctx.companyId) : storage.candidateFolder, type, bytes);
  try {
    const hash = createHash('sha256').update(bytes).digest('hex');
    await repository.insertResume(trx, ctx, { id: resumeId, storageKey, name, mimeType: MIME[type], size: bytes.length, hash });
    await repository.insertParse(trx, ctx, { id: parseId, resumeId, parserVersion: PARSER_VERSION, skillDbVersion: (await skills.getReference(trx, ctx)).skillDbVersion });
    return { resumeId, parseId, storageKey, fileHash: hash };
  } catch (err) {
    await storage.remove(storageKey);
    throw err;
  }
}

export async function upload(ctx, file) {
  let stored;
  try {
    return await withTenant(ctx, async (trx) => {
      stored = await store(trx, ctx, file);
      await enqueue(trx, 'resume.parse', { parseId: stored.parseId, userId: ctx.userId });
      return { resumeId: stored.resumeId, parseId: stored.parseId, status: 'queued' };
    });
  } catch (err) {
    if (stored) await storage.remove(stored.storageKey);
    throw err;
  }
}

/** Reads one stored file and saves the result. @returns the parse, or null when the file could not be read */
export async function parseStored(trx, ctx, row, asOfDate) {
  const reference = await skills.getReference(trx, ctx);
  const versions = { parser: PARSER_VERSION, skillDb: reference.skillDbVersion };
  const file = await extractFile(storage.pathOf(row.storage_key), row.mime_type);
  const parsed = file.error ? { status: 'failed', reason: file.error } : parseResume(file, reference, asOfDate);
  if (parsed.status !== 'parsed') {
    await repository.finishParse(trx, row.id, { status: parsed.status, reason: parsed.reason, versions });
    return { parsed: null, reason: parsed.reason, status: parsed.status };
  }
  await repository.saveParsed(trx, ctx, { id: row.id, resumeId: row.resume_id }, { ...parsed, studySpans: studySpansOf(parsed.educations) }, versions);
  return { parsed };
}

/**
 * Reads a file a company uploaded. A file that cannot even be opened is not kept.
 * @returns {Promise<{ resumeId, parseId, storageKey, fileHash, fields, unknownTerms } | { resumeId?, storageKey?, problem: { status, reason } }>}
 */
export async function readNew(trx, ctx, file, asOfDate) {
  const failed = (reason) => ({ resumeId: null, problem: { status: 'failed', reason } });
  let type;
  try { type = checkFile(file.bytes); } catch (err) {
    return failed({ RESUME_LOCKED: 'locked', FILE_TOO_LARGE: 'too_large' }[err.code] ?? err.details.reason);
  }
  const stored = await store(trx, ctx, file);
  let result;
  try {
    result = await parseStored(trx, ctx, { id: stored.parseId, resume_id: stored.resumeId, storage_key: stored.storageKey, mime_type: MIME[type] }, asOfDate);
  } catch (err) {
    await storage.remove(stored.storageKey);
    throw err;
  }
  const { parsed, status, reason } = result;
  if (parsed) return { ...stored, fields: parsed.fields, unknownTerms: parsed.unknownTerms };
  if (status === 'unreadable') return { ...stored, problem: { status: 'needs_attention', reason: `unreadable_${reason}` } };
  await storage.remove(await repository.removeResume(trx, stored.resumeId));
  return failed(reason);
}

/** Runs in the worker as the candidate. The current resume changes only when the new one could be read (CA-02.2). */
export async function parse({ parseId, userId, isLastTry }) {
  const ctx = { userId, role: ROLES.CANDIDATE };
  let terms = [];
  try {
    await withTenant(ctx, async (trx) => {
      const row = await repository.findForParsing(trx, parseId);
      if (!row || row.status !== 'queued') return;
      const { parsed } = await parseStored(trx, ctx, row, today(DEFAULT_TIMEZONE));
      await events.publish(trx, [{ type: 'resume.parsed', id: parseId, userIds: [userId] }]);
      if (!parsed) return;
      await repository.setCurrentResume(trx, userId, row.resume_id);
      terms = parsed.unknownTerms;
    });
  } catch (err) {
    if (isLastTry) await withTenant(ctx, (trx) => repository.finishParse(trx, parseId, { status: 'failed', reason: 'error' }));
    throw err;
  }
  await skills.recordUnknownTerms(null, terms);
}

/** The candidate's stored parse in engine form. Null when there is no readable resume yet. */
export async function currentParse(trx, userId) {
  const row = await repository.currentParse(trx, userId);
  return row ? repository.loadParse(trx, row) : null;
}
export async function loadParse(trx, parseId) {
  const row = await repository.findParseRow(trx, parseId);
  if (!row) throw notFound();
  return repository.loadParse(trx, row);
}

/** Copies the candidate's file and parse to the company, in the caller's transaction. The caller removes the file if that fails. */
export async function copyToCompany(trx, companyId, parse) {
  const to = { resumeId: randomUUID(), parseId: randomUUID(), storageKey: await storage.copy(parse.storageKey, storage.companyFolder(companyId)) };
  try {
    await repository.copyToCompany(trx, { companyId, from: { resumeId: parse.resumeId, parseId: parse.id }, to });
  } catch (err) {
    await storage.remove(to.storageKey);
    throw err;
  }
  return to;
}
export const experiencesOf = (trx, parseIds) => repository.experiencesOf(trx, parseIds);
export const removeFile = (storageKey) => storage.remove(storageKey);

/** A company's copy. Its skills are looked up again when the company's list differs from the one the resume was read with. */
export async function companyParse(trx, ctx, resumeId, reference) {
  const row = await repository.findCompanyParse(trx, ctx, resumeId);
  if (!row) return null;
  const parse = await repository.loadParse(trx, row);
  if (!reference || parse.skillDbVersion === reference.skillDbVersion) return parse;
  const found = rereadSkills(parse, reference);
  await repository.replaceSkills(trx, ctx, parse.id, found, reference.skillDbVersion);
  return { ...parse, skills: found };
}
/** Nobody looks at the details of an uploaded resume one by one before they count (01 G-05). */
export const confirmForCompany = (trx, parseId) => repository.confirm(trx, parseId, null);
/** @returns the key of the file, for the caller to remove once this is committed */
export const removeFromCompany = (trx, resumeId) => repository.removeResume(trx, resumeId);
/** Also for a resume we could not read. */
export async function storedFile(trx, resumeId) {
  const row = await repository.findResume(trx, resumeId);
  return { path: storage.pathOf(row.storage_key), name: row.original_name, mimeType: row.mime_type };
}
/** The stored file, for sending to someone who may see it. */
export const fileOf = (parse) => ({ path: storage.pathOf(parse.storageKey), name: parse.fileName, mimeType: parse.mimeType });
/** Where each piece of text is on the page, for the highlights in the original PDF. */
export const positionsOf = async (trx, ctx, resumeId) => repository.positionMap(await repository.findCompanyParse(trx, ctx, resumeId));

const FIELD_ORDER = ['name', 'email', 'phone', 'headline', 'linkedin', 'github', 'portfolio'];
const monthsIn = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => (k === 'startMonth' || k === 'endMonth' ? [k === 'startMonth' ? 'start' : 'end', toMonthObject(v)] : [k, v])));

/** What people see of a parse (06 §3.6). `text` is plain text and is never to be shown as HTML. */
export function toResumeView(p, { asOfDate = today(DEFAULT_TIMEZONE), family = null, candidateId } = {}) {
  const edited = (row, original) => (row.editedAt ? { by: row.editedBy === candidateId ? 'candidate' : 'hr', at: row.editedAt, original } : null);
  const months = totalMonths(p.experiences, asOfDate);
  return {
    resumeId: p.resumeId, parseId: p.id, fileName: p.fileName, mimeType: p.mimeType, status: p.status, parseRate: p.parseRate, isFresher: p.isFresher, flags: p.flags, pageCount: p.pageCount,
    text: p.cleanText, sections: p.sections.map(({ key, start, end, headingStart, headingEnd }) => ({ key, start, end, headingStart, headingEnd })),
    fields: FIELD_ORDER.flatMap((key) => p.fields.filter((f) => f.key === key))
      .map((f) => ({ key: f.key, value: f.value, confidence: f.confidence, start: f.start, end: f.end, edited: edited(f, f.originalValue) })),
    experiences: p.experiences.map((e) => ({
      id: e.id, title: e.title, employer: e.employer, start: toMonthObject(e.startMonth), end: e.isCurrent ? null : toMonthObject(e.endMonth), isCurrent: e.isCurrent, datePrecision: e.datePrecision, kind: e.kind,
      confidence: e.confidence, startOffset: e.start, endOffset: e.end, edited: edited(e, monthsIn(e.original)) })),
    educations: p.educations.map((e) => ({
      id: e.id, degree: e.degree, degreeLevel: e.degreeLevel, fieldOfStudy: e.fieldOfStudy, institute: e.institute, marksValue: e.marksValue, marksType: e.marksType, endYear: e.endYear, inProgress: e.inProgress,
      confidence: e.confidence, startOffset: e.start, endOffset: e.end, edited: edited(e, e.original) })),
    summary: { totalMonths: months.fullTime, relatedMonths: relatedMonths(p.experiences, family, asOfDate), internshipMonths: months.internship, projects: months.projects },
  };
}

export const getMine = (ctx) =>
  withTenant(ctx, async (trx) => {
    // The newest first: if the worker finishes between the two reads, the second one already has the result.
    const latest = await repository.latestParse(trx, ctx.userId);
    const current = await currentParse(trx, ctx.userId);
    const isNewer = latest && latest.id !== current?.id;
    return {
      current: current && toResumeView(current, { candidateId: ctx.userId }),
      pending: isNewer ? { parseId: latest.id, status: latest.status, reason: latest.failure_reason, fileName: latest.original_name } : null,
      confirmed: Boolean(current?.confirmedAt),
    };
  });

const notReady = (status) => new AppError('PARSE_NOT_READY', 'Upload a resume first. If you just did, wait until we have read it.', { details: { status } });

/** Changes what the parser read. Skills cannot be typed in: they count only when the resume shows them (CA-03.3). */
export async function applyEdits(trx, ctx, parse, { fields = [], experiences = [], educations = [] }) {
  const reference = await skills.getReference(trx, ctx);
  for (const field of fields) await repository.saveField(trx, ctx, parse.id, field);

  for (const [i, change] of experiences.entries()) {
    const old = parse.experiences.find((e) => e.id === change.id);
    if (!old) throw notFound();
    const next = {
      title: change.title ?? old.title, employer: change.employer === undefined ? old.employer : change.employer, isCurrent: change.isCurrent ?? old.isCurrent,
      startMonth: change.start === undefined ? old.startMonth : change.start && toMonthNumber(change.start), endMonth: change.end === undefined ? old.endMonth : change.end && toMonthNumber(change.end),
    };
    if (!next.isCurrent && next.endMonth !== null && next.startMonth !== null && next.endMonth < next.startMonth) throw invalidFields({ [`experiences.${i}.end`]: 'The end is before the start.' });
    const title = next.title && findTitle(reference, tokenize(next.title))?.title;
    const datesChanged = change.start !== undefined || change.end !== undefined || change.isCurrent !== undefined;
    await repository.updateExperience(trx, ctx, parse.id, change.id, {
      title: next.title, title_id: title?.id ?? null, employer: next.employer, start_month: next.startMonth, end_month: next.isCurrent ? null : next.endMonth, is_current: next.isCurrent,
      ...(datesChanged && { date_precision: next.startMonth === null ? null : 'month' }),
    }, { title: old.title, employer: old.employer, startMonth: old.startMonth, endMonth: old.endMonth, isCurrent: old.isCurrent });
  }
  for (const change of educations) {
    const old = parse.educations.find((e) => e.id === change.id);
    if (!old) throw notFound();
    const { degree = old.degree, fieldOfStudy = old.fieldOfStudy, institute = old.institute } = change;
    await repository.updateEducation(trx, ctx, parse.id, change.id, { degree, field_of_study: fieldOfStudy, institute }, { degree: old.degree, fieldOfStudy: old.fieldOfStudy, institute: old.institute });
  }
  const updated = await loadParse(trx, parse.id);
  const isFresher = isFresherResume(updated.experiences, updated.sections, today(DEFAULT_TIMEZONE));
  if (isFresher !== updated.isFresher) await repository.setFresher(trx, parse.id, isFresher);
  return { ...updated, isFresher };
}

export const updateMine = (ctx, changes) =>
  withTenant(ctx, async (trx) => {
    const parse = await currentParse(trx, ctx.userId);
    if (!parse) throw notReady(null);
    return toResumeView(await applyEdits(trx, ctx, parse, changes), { candidateId: ctx.userId });
  });

export const confirmMine = (ctx) =>
  withTenant(ctx, async (trx) => {
    const parse = await currentParse(trx, ctx.userId);
    if (!parse) throw notReady(null);
    return { confirmedAt: await repository.confirm(trx, parse.id, ctx.userId) };
  });

/** For the copy of someone's data (CA-07.1): every resume they uploaded, also the ones we could not read. */
export async function exportMine(trx, ctx) {
  const items = [];
  for (const row of await repository.listMine(trx, ctx.userId)) {
    const parse = row.status === 'parsed' ? await loadParse(trx, row.id) : null;
    items.push({ uploadedAt: row.uploaded_at, details: parse && toResumeView(parse, { candidateId: ctx.userId }), file: { path: storage.pathOf(row.storage_key), name: row.original_name, hash: row.file_hash } });
  }
  return items;
}
