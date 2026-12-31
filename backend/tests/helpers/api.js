import { readFileSync } from 'node:fs';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import knexFactory from 'knex';
import request from 'supertest';
import { createApp } from '#src/app.js';
import { config } from '#src/config/index.js';
import { startQueue } from '#src/jobs/queue.js';
import { csrfToken, decrypt, emailHash, hashToken, newToken } from '#src/lib/crypto.js';
import { hashPassword } from '#src/lib/password.js';
import { copy as copyFile } from '#src/storage/index.js';

/** Connected as ats_owner. For setting up data and checking results only: the app never uses it. */
export const owner = knexFactory({ client: 'pg', connection: process.env.DATABASE_MIGRATION_URL, pool: { min: 0, max: 4 } });

export const PASSWORD = 'correct horse battery';
export const app = createApp();
// Letters only: a row of digits would look like a phone number to the tests that search for leaked ones.
export const unique = (name) => `${name}-${randomBytes(5).toString('hex').replace(/\d/g, (d) => 'ghijklmnop'[d])}`;

await startQueue();

const passwordHash = await hashPassword(PASSWORD);

export async function createCompany(name = 'Company') {
  const [company] = await owner('companies').insert({ name: unique(name), slug: unique('co') }).returning('*');
  return company;
}

async function createUser(fields) {
  const [user] = await owner('users')
    .insert({ email: `${unique('user')}@example.com`, password_hash: passwordHash, email_verified_at: new Date(), ...fields })
    .returning('*');
  return user;
}

export async function createStaff(company, role, { status = 'active', ...fields } = {}) {
  const user = await createUser({ full_name: unique(role), ...fields });
  await owner('company_members').insert({ company_id: company.id, user_id: user.id, role, status });
  return user;
}

export async function createCandidate(fields) {
  const user = await createUser(fields);
  await owner('candidate_profiles').insert({ user_id: user.id, full_name: unique('Candidate') });
  return user;
}

export const createPlatformOwner = () => createUser({ full_name: 'Owner', is_platform_owner: true });

/** A browser stand-in: its own IP address, the right Origin, and the cookie and CSRF token once logged in. */
export function browser({ ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`, cookie, csrf } = {}) {
  const send = async (method, path, body, file, asBytes) => {
    const req = request(app)[method](`/api/v1${path}`).set('Origin', config.APP_URL).set('X-Forwarded-For', ip);
    if (cookie) req.set('Cookie', cookie);
    if (csrf) req.set('X-CSRF-Token', csrf);
    if (file) for (const [k, v] of Object.entries(body ?? {})) req.field(k, v);
    if (file) for (const f of [file].flat()) req.attach(f.field ?? 'file', f.bytes, f.name);
    if (asBytes) req.responseType('blob');
    const res = await (file || body === undefined ? req : req.send(body));
    if (res.headers['set-cookie']) cookie = res.headers['set-cookie'][0].split(';')[0];
    if (res.body?.csrfToken) csrf = res.body.csrfToken;
    return res;
  };
  return {
    get: (path) => send('get', path),
    post: (path, body = {}) => send('post', path, body),
    put: (path, body = {}) => send('put', path, body),
    /** `body` is the file's bytes. */
    download: (path) => send('get', path, undefined, undefined, true),
    patch: (path, body) => send('patch', path, body),
    upload: (path, file, fields) => send('post', path, fields, file),
    send,
    get cookie() { return cookie; },
  };
}

export const logIn = (user, client = browser(), password = PASSWORD) => client.post('/auth/login', { email: user.email, password });

/** Starts a session directly, skipping the 400 ms login. Tests about logging in use logIn. */
export async function loggedIn(user) {
  const token = newToken();
  const expires = new Date(Date.now() + 3_600_000);
  await owner('sessions').insert({ user_id: user.id, token_hash: hashToken(token), expires_at: expires, idle_expires_at: expires });
  return browser({ cookie: `sid=${token}`, csrf: csrfToken(token) });
}

/** Emails queued for an address, oldest first, decrypted. */
export async function emailsTo(email) {
  const rows = await owner('email_logs').where({ recipient_hash: emailHash(email) }).orderBy('created_at');
  return rows.map((row) => {
    const { text } = JSON.parse(decrypt(row.body, 'email_logs.body'));
    return { id: row.id, template: row.template_key, text, token: text.match(/token=([\w-]+)/)?.[1] };
  });
}

/** Runs a queue's waiting jobs in this process, as the worker would. */
export async function runJobs(queue, { atOnce = 1 } = {}) {
  const { handlers } = await import('#src/jobs/index.js');
  const { rows } = await owner.raw(`select id, data from pgboss.job where name = ? and state = 'created' order by created_on`, [queue]);
  const next = rows.values();
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (const { id, data } of next) {
      await handlers[queue].run({ id, data, retryCount: 1, retryLimit: 1 });
      await owner.raw(`delete from pgboss.job where name = ? and id = ?`, [queue, id]);
    }
  }));
  return rows.length;
}

export const tokenFor = async (email) => (await emailsTo(email)).at(-1).token;
export const audits = (where) => owner('audit_logs').where(where).orderBy('created_at');

export const golden = (file) => ({ name: file, bytes: readFileSync(new URL(`../golden/resumes/${file}`, import.meta.url)) });

const read = new Map();
const CHILDREN = ['parsed_fields', 'resume_experiences', 'resume_educations', 'resume_skills'];
/** Reading a PDF takes about a second in its own process, so each file is read once and its rows are copied for the next candidates. */
async function copyResume(from, user) {
  const [resumeId, parseId] = [randomUUID(), randomUUID()];
  const own = (row) => Object.fromEntries(Object.entries({ ...row, owner_user_id: user.id }).filter(([k]) => k !== 'created_at').map(([k, v]) => [k, v && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v]));
  const resume = await owner('resumes').where({ id: from.resumeId }).first();
  await owner('resumes').insert({ ...own(resume), id: resumeId, storage_key: await copyFile(resume.storage_key, 'candidates') });
  await owner('resume_parses').insert({ ...own(await owner('resume_parses').where({ id: from.parseId }).first()), id: parseId, resume_id: resumeId, confirmed_at: null, confirmed_by: null });
  for (const table of CHILDREN) await owner(table).insert((await owner(table).where({ parse_id: from.parseId })).map((r) => ({ ...own(r), id: randomUUID(), parse_id: parseId })));
  await owner('candidate_profiles').where({ user_id: user.id }).update({ current_resume_id: resumeId });
  return { resumeId, parseId };
}

/** A candidate whose resume has been read. The first one for each file, and every `fresh` one, goes through the real upload and also has a finished check. */
export async function candidateWithResume(file = '01-rahul-right.pdf', { confirmed = true, fresh = false } = {}) {
  const user = await createCandidate();
  const client = await loggedIn(user);
  if (read.has(file) && !fresh) {
    const copy = await copyResume(read.get(file), user);
    if (confirmed) await client.post('/candidate/resume/confirm');
    return Object.assign(user, { client, ...copy });
  }
  const { body } = await client.upload('/candidate/resume', golden(file));
  await runJobs('resume.parse');
  if (confirmed) await client.post('/candidate/resume/confirm');
  const check = await client.post('/candidate/checks', { jdText: 'Requirements: Node.js, Git' });
  await runJobs('candidate.check');
  // A fresh one may be changed or deleted by its test, so nobody copies it.
  if (!fresh) read.set(file, { parseId: body.parseId, resumeId: body.resumeId });
  return Object.assign(user, { client, parseId: body.parseId, resumeId: body.resumeId, checkId: check.body.checkId });
}

const skillIds = new Map();
/** The shared skill with this name. */
export async function skillId(name) {
  if (!skillIds.has(name)) skillIds.set(name, (await owner('skills').whereNull('company_id').where({ name, status: 'active' }).first('id')).id);
  return skillIds.get(name);
}
export const wants = async (required, preferred = []) =>
  Promise.all([...required.map((n) => [n, 'required']), ...preferred.map((n) => [n, 'preferred'])].map(async ([n, importance]) => ({ skillId: await skillId(n), importance })));

export const day = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + offset * 86_400_000));

/** A published campaign made through the API by a logged-in HR person. */
export async function publishedCampaign(client, fields = {}) {
  const created = await client.post('/company/campaigns', {
    title: 'Node.js Developer', location: 'Pune', jdText: 'We build payment services in Node.js.', minMonths: 24, skills: await wants(['Node.js', 'PostgreSQL', 'Git'], ['Docker']), keywords: ['microservices'], noticePeriodMode: 'optional', endDate: day(30), ...fields });
  if (created.status !== 201) throw new Error(created.text);
  const published = await client.post(`/company/campaigns/${created.body.id}/publish`);
  if (published.status !== 200) throw new Error(published.text);
  return { ...published.body, slug: published.body.applyUrl.split('/').at(-1) };
}

export const applyBody = (campaign, fields = {}) => ({ campaignSlug: campaign.slug, noticePeriodDays: 30, expectedCtc: 900_000, consent: true, noticeVersion: '2026-12-v1', ...fields });
/** Applies and, unless told otherwise, scores. @returns the application id */
export async function applyTo(campaign, candidate, fields, { score = true } = {}) {
  const res = await candidate.client.post('/candidate/applications', applyBody(campaign, fields));
  if (res.status !== 201) throw new Error(res.text);
  if (score) await runJobs('application.score');
  return res.body.applicationId;
}

/** Copies one scored application many times in the database, for speed tests. Every copy has its own person, resume, parse, skills and scores. */
export async function multiply(applicationId, times) {
  await owner.raw(`
    create temp table seeds on commit drop as select g as n, gen_random_uuid() as person, gen_random_uuid() as resume, gen_random_uuid() as parse, gen_random_uuid() as app from generate_series(1, ${Number(times)}) g;
    create temp table src on commit drop as select a.*, p.id as parse_id from applications a join resume_parses p on p.resume_id = a.resume_id where a.id = '${applicationId}';
    insert into company_candidates (id, company_id, full_name) select s.person, src.company_id, 'Person ' || s.n from seeds s, src;
    insert into resumes (id, company_id, storage_key, original_name, mime_type, size_bytes, file_hash) select s.resume, r.company_id, 'none/' || s.resume, r.original_name, r.mime_type, r.size_bytes, r.file_hash from seeds s, src join resumes r on r.id = src.resume_id;
    insert into resume_parses (id, company_id, resume_id, parser_version, skill_db_version, status, clean_text, position_map, structure, parse_rate, is_fresher, flags, page_count, word_count, confirmed_at)
      select s.parse, p.company_id, s.resume, p.parser_version, p.skill_db_version, p.status, p.clean_text, p.position_map, p.structure, 50 + s.n % 50, p.is_fresher, p.flags, p.page_count, p.word_count, p.confirmed_at from seeds s, src join resume_parses p on p.id = src.parse_id;
    insert into resume_skills (parse_id, company_id, skill_id, found_in, match_type, start_offset, end_offset) select s.parse, k.company_id, k.skill_id, k.found_in, k.match_type, k.start_offset, k.end_offset from seeds s, src join resume_skills k on k.parse_id = src.parse_id;
    insert into applications (id, company_id, campaign_id, company_candidate_id, resume_id, source, notice_period_days, expected_ctc, as_of_date, submitted_at)
      select s.app, src.company_id, src.campaign_id, s.person, s.resume, 'link', s.n % 90, src.expected_ctc, src.as_of_date, now() - s.n * interval '1 minute' from seeds s, src;
    insert into scores (company_id, application_id, parse_id, campaign_version_id, type, total, parser_version, engine_version, skill_db_version, as_of_date, input_hash, missing_required, tips, hard_skill_points, experience_months)
      select c.company_id, s.app, s.parse, c.campaign_version_id, c.type, s.n % 101, c.parser_version, c.engine_version, c.skill_db_version, c.as_of_date, c.input_hash, c.missing_required, c.tips, c.hard_skill_points, s.n % 120 from seeds s, src join scores c on c.application_id = src.id and c.is_current;
    analyze applications, scores, company_candidates, resume_parses, resume_skills;`);
}
