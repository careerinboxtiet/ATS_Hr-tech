import { decrypt, encrypt } from '#src/lib/crypto.js';

const FIELD = 'parsed_fields.value';
const ORIGINAL = 'parsed_fields.original_value';
/** Every row belongs to one candidate or one company, never both. */
const ownerOf = (ctx) => (ctx.companyId ? { company_id: ctx.companyId } : { owner_user_id: ctx.userId });

export const insertResume = (trx, ctx, { id, storageKey, name, mimeType, size, hash }) =>
  trx('resumes').insert({ id, ...ownerOf(ctx), storage_key: storageKey, original_name: name, mime_type: mimeType, size_bytes: size, file_hash: hash });

export const insertParse = (trx, ctx, { id, resumeId, parserVersion, skillDbVersion }) =>
  trx('resume_parses').insert({ id, ...ownerOf(ctx), resume_id: resumeId, parser_version: parserVersion, skill_db_version: skillDbVersion });

/** Never the resume of someone who deleted their account: it only waits for the purge. */
const parses = (trx) => trx('resume_parses as p').join('resumes as r', 'r.id', 'p.resume_id').whereNull('r.deleted_at')
  .select('p.*', 'r.storage_key', 'r.original_name', 'r.mime_type', 'r.file_hash');

/** Locked, so the same job running twice waits and then finds the work done. */
export const findForParsing = (trx, id) => parses(trx).where('p.id', id).forUpdate('p').first();
export const findParseRow = (trx, id) => parses(trx).where('p.id', id).first();
export const latestParse = (trx, userId) => parses(trx).where('p.owner_user_id', userId).orderBy('p.created_at', 'desc').first();
export const currentParse = (trx, userId) => parses(trx).join('candidate_profiles as c', 'c.current_resume_id', 'r.id').where('c.user_id', userId).first();
export const listMine = (trx, userId) => parses(trx).select('r.created_at as uploaded_at').where('p.owner_user_id', userId).orderBy('r.created_at', 'desc');
export const setCurrentResume = (trx, userId, resumeId) => trx('candidate_profiles').where({ user_id: userId }).update({ current_resume_id: resumeId });
export const confirm = (trx, parseId, userId) =>
  trx('resume_parses').where({ id: parseId }).update({ confirmed_at: trx.fn.now(), confirmed_by: userId }).returning('confirmed_at').then(([r]) => r.confirmed_at);

export const finishParse = (trx, id, { status, reason, versions }) =>
  trx('resume_parses').where({ id }).update({ status, failure_reason: reason ?? null, ...(versions && { parser_version: versions.parser, skill_db_version: versions.skillDb }) });

/** Saves everything the parser found, in the caller's transaction. */
export async function saveParsed(trx, ctx, { id, resumeId }, parsed, versions) {
  const owner = { parse_id: id, ...ownerOf(ctx) };
  const many = (table, rows) => (rows.length ? trx.batchInsert(table, rows, 200) : undefined);
  await trx('resumes').where({ id: resumeId }).update({ page_count: parsed.pageCount });
  await trx('resume_parses').where({ id }).update({
    status: 'parsed', failure_reason: null, parser_version: versions.parser, skill_db_version: versions.skillDb,
    clean_text: encrypt(parsed.cleanText, 'resume_parses.clean_text'), position_map: encrypt(JSON.stringify(parsed.positionMap), 'resume_parses.position_map'),
    structure: JSON.stringify({ kind: parsed.kind, sections: parsed.sections, headings: parsed.headings, excluded: parsed.excluded, bullets: parsed.bullets, studySpans: parsed.studySpans }),
    parse_rate: parsed.parseRate, is_fresher: parsed.isFresher, flags: JSON.stringify(parsed.flags), page_count: parsed.pageCount, word_count: parsed.wordCount,
  });
  await many('parsed_fields', parsed.fields.map((f) => ({
    ...owner, field_key: f.key, value: encrypt(f.value, FIELD), original_value: encrypt(f.value, ORIGINAL), start_offset: f.start, end_offset: f.end, confidence: f.confidence })));
  await many('resume_experiences', parsed.experiences.map((e) => ({
    ...owner, ordinal: e.ordinal, kind: e.kind, title: e.title, title_id: e.titleId, employer: e.employer, start_month: e.startMonth, end_month: e.endMonth, is_current: e.isCurrent,
    date_precision: e.datePrecision, confidence: e.confidence, start_offset: e.start, end_offset: e.end,
    spans: JSON.stringify({ title: e.titleSpan, employer: e.employerSpan, date: e.dateSpan, dateFormat: e.dateFormat }) })));
  await many('resume_educations', parsed.educations.map((e) => ({
    ...owner, ordinal: e.ordinal, degree: e.degree, degree_level: e.degreeLevel, field_of_study: e.fieldOfStudy, institute: e.institute, marks_value: e.marksValue, marks_type: e.marksType,
    end_year: e.endYear, in_progress: e.inProgress, confidence: e.confidence, start_offset: e.start, end_offset: e.end })));
  await many('resume_skills', parsed.skills.map((s) => ({ ...owner, skill_id: s.skillId, found_in: s.foundIn, match_type: s.matchType, start_offset: s.start, end_offset: s.end })));
}

/** Only what counting months needs, for many resumes at once. @returns parse id → experiences */
export async function experiencesOf(trx, parseIds) {
  const rows = await trx('resume_experiences as e').leftJoin('job_titles as t', 't.id', 'e.title_id').whereIn('e.parse_id', parseIds).select('e.parse_id', 'e.kind', 'e.start_month', 'e.end_month', 'e.is_current', 't.family');
  return Map.groupBy(rows.map((e) => ({ parseId: e.parse_id, kind: e.kind, startMonth: e.start_month, endMonth: e.end_month, isCurrent: e.is_current, titleFamily: e.family })), (e) => e.parseId);
}

/** Reads a stored parse back in the shape the engine produced it, plus the ids and edits people need. */
export async function loadParse(trx, row) {
  const of = { parse_id: row.id };
  const fields = await trx('parsed_fields').where(of).orderBy('field_key');
  const experiences = await trx('resume_experiences as e').leftJoin('job_titles as t', 't.id', 'e.title_id').where(of).orderBy('ordinal').select('e.*', 't.family');
  const educations = await trx('resume_educations').where(of).orderBy('ordinal');
  const skills = await trx('resume_skills').where(of).orderBy('start_offset').select('skill_id', 'found_in', 'match_type', 'start_offset', 'end_offset');
  const { kind, sections, headings, excluded, bullets, studySpans = educations.map((e) => [e.start_offset, e.end_offset]) } = row.structure;
  return {
    id: row.id, resumeId: row.resume_id, storageKey: row.storage_key, fileName: row.original_name, mimeType: row.mime_type, fileHash: row.file_hash, confirmedAt: row.confirmed_at,
    status: row.status, skillDbVersion: row.skill_db_version, kind, sections, headings, excluded, bullets, studySpans, cleanText: decrypt(row.clean_text, 'resume_parses.clean_text'),
    flags: row.flags, pageCount: row.page_count, wordCount: row.word_count, parseRate: Number(row.parse_rate), isFresher: row.is_fresher,
    fields: fields.map((f) => ({
      key: f.field_key, value: decrypt(f.value, FIELD), originalValue: decrypt(f.original_value, ORIGINAL), start: f.start_offset, end: f.end_offset, confidence: f.confidence, editedAt: f.edited_at, editedBy: f.edited_by })),
    experiences: experiences.map((e) => ({
      id: e.id, ordinal: e.ordinal, kind: e.kind, title: e.title, titleId: e.title_id, titleFamily: e.family, employer: e.employer, startMonth: e.start_month, endMonth: e.end_month, isCurrent: e.is_current,
      datePrecision: e.date_precision, dateFormat: e.spans.dateFormat ?? null, confidence: e.confidence, start: e.start_offset, end: e.end_offset, titleSpan: e.spans.title ?? null, employerSpan: e.spans.employer ?? null,
      dateSpan: e.spans.date ?? null, original: e.original, editedAt: e.edited_at, editedBy: e.edited_by })),
    educations: educations.map((e) => ({
      id: e.id, ordinal: e.ordinal, degree: e.degree, degreeLevel: e.degree_level, fieldOfStudy: e.field_of_study, institute: e.institute, marksValue: e.marks_value === null ? null : Number(e.marks_value), marksType: e.marks_type,
      endYear: e.end_year, inProgress: e.in_progress, confidence: e.confidence, start: e.start_offset, end: e.end_offset, original: e.original, editedAt: e.edited_at, editedBy: e.edited_by })),
    skills: skills.map((s) => ({ skillId: s.skill_id, foundIn: s.found_in, matchType: s.match_type, start: s.start_offset, end: s.end_offset })),
  };
}

const COPIED = {
  parsed_fields: 'field_key, value, original_value, start_offset, end_offset, confidence, edited_by, edited_at',
  resume_experiences: 'ordinal, title, title_id, employer, start_month, end_month, is_current, date_precision, kind, confidence, start_offset, end_offset, spans, original, edited_by, edited_at',
  resume_educations: 'ordinal, degree, degree_level, field_of_study, institute, marks_value, marks_type, end_year, in_progress, confidence, start_offset, end_offset, original, edited_by, edited_at',
  resume_skills: 'skill_id, found_in, match_type, start_offset, end_offset',
};
/** Copies a candidate's resume and confirmed parse for a company, so later changes to either never touch the other (CA-05.4). */
export async function copyToCompany(trx, { companyId, from, to }) {
  await trx.raw(`insert into resumes (id, company_id, copied_from_id, storage_key, original_name, mime_type, size_bytes, file_hash, page_count)
    select ?, ?, id, ?, original_name, mime_type, size_bytes, file_hash, page_count from resumes where id = ?`, [to.resumeId, companyId, to.storageKey, from.resumeId]);
  const parse = 'parser_version, skill_db_version, status, clean_text, position_map, structure, parse_rate, is_fresher, flags, page_count, word_count, confirmed_at, confirmed_by';
  await trx.raw(`insert into resume_parses (id, company_id, resume_id, ${parse}) select ?, ?, ?, ${parse} from resume_parses where id = ?`, [to.parseId, companyId, to.resumeId, from.parseId]);
  for (const [table, columns] of Object.entries(COPIED)) await trx.raw(`insert into ${table} (parse_id, company_id, ${columns}) select ?, ?, ${columns} from ${table} where parse_id = ?`, [to.parseId, companyId, from.parseId]);
}
export const findCompanyParse = (trx, ctx, resumeId) => parses(trx).where({ 'p.resume_id': resumeId, 'p.company_id': ctx.companyId, 'p.status': 'parsed' }).orderBy('p.created_at', 'desc').first();
export async function replaceSkills(trx, ctx, parseId, skills, skillDbVersion) {
  await trx('resume_skills').where({ parse_id: parseId }).del();
  if (skills.length) await trx.batchInsert('resume_skills', skills.map((s) => ({ parse_id: parseId, ...ownerOf(ctx), skill_id: s.skillId, found_in: s.foundIn, match_type: s.matchType, start_offset: s.start, end_offset: s.end })), 200);
  await trx('resume_parses').where({ id: parseId }).update({ skill_db_version: skillDbVersion });
}
export const findResume = (trx, id) => trx('resumes').where({ id }).first('storage_key', 'original_name', 'mime_type');
/** Its parse and everything read from it go too. */
export const removeResume = (trx, id) => trx('resumes').where({ id }).del('storage_key').then(([r]) => r.storage_key);
export const positionMap = (row) => JSON.parse(decrypt(row.position_map, 'resume_parses.position_map'));

/** A field the parser did not find has no original value. */
export const saveField = (trx, ctx, parseId, { key, value }) =>
  trx('parsed_fields').insert({ parse_id: parseId, ...ownerOf(ctx), field_key: key, value: encrypt(value, FIELD), confidence: 'high', edited_by: ctx.userId, edited_at: trx.fn.now() })
    .onConflict(['parse_id', 'field_key']).merge(['value', 'edited_by', 'edited_at', 'confidence']);

const editable = (table) => (trx, ctx, parseId, id, changes, original) =>
  trx(table).where({ id, parse_id: parseId })
    .update({ ...changes, original: trx.raw('coalesce(original, ?::jsonb)', [JSON.stringify(original)]), edited_by: ctx.userId, edited_at: trx.fn.now(), confidence: 'high' });
export const updateExperience = editable('resume_experiences');
export const updateEducation = editable('resume_educations');
export const setFresher = (trx, parseId, isFresher) => trx('resume_parses').where({ id: parseId }).update({ is_fresher: isFresher });
