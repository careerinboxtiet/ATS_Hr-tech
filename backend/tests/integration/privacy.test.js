import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { config } from '#src/config/index.js';
import * as purge from '#src/modules/purge/service.js';
import { decrypt, encrypt } from '#src/lib/crypto.js';
import { pathOf } from '#src/storage/index.js';
import { ENCRYPTED, rotate } from '../../scripts/rotate-keys.js';
import { docx } from '../golden/make.js';
import { PASSWORD, applyBody, applyTo, audits, candidateWithResume, createCandidate, createCompany, createStaff, loggedIn, logIn, owner, publishedCampaign, runJobs, unique } from '../helpers/api.js';
import { person, readZip } from '../helpers/files.js';

let company, hr, admin, campaign;
beforeAll(async () => {
  company = await createCompany('Privacy');
  hr = await loggedIn(await createStaff(company, 'hr'));
  admin = await loggedIn(await createStaff(company, 'superadmin'));
  campaign = await publishedCampaign(hr, { title: 'Privacy job' });
});
const application = (id) => owner('applications').where({ id }).first();
const move = (id, expectedStage, to) => hr.post(`/company/applications/${id}/stage`, { to, expectedStage, emailConfirmed: true });
const age = (id, months) => owner('applications').where({ id }).update({ stage_changed_at: owner.raw('now() - make_interval(months => ?)', [months]) });
const fileOf = async (resumeId) => pathOf((await owner('resumes').where({ id: resumeId }).first()).storage_key);

describe('AC-CA-07-1 a copy of my data', () => {
  it('has the details, the applications, the consents and each file once', async () => {
    const rahul = await candidateWithResume(undefined, { fresh: true });
    await applyTo(campaign, rahul);
    const res = await rahul.client.download('/candidate/data-export');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    const files = readZip(res.body);
    expect(Object.keys(files)).toEqual(['README.txt', 'data.json', 'resumes/1 01-rahul-right.pdf']);
    const data = JSON.parse(files['data.json']);
    expect(data).toMatchObject({
      account: { email: rahul.email }, resumeChecks: [{ jobDescription: 'Requirements: Node.js, Git', scores: { jdMatch: { total: expect.any(Number) } } }],
      applications: [{ jobTitle: 'Privacy job', companyName: company.name, answers: { noticePeriodDays: 30, expectedCtc: 900_000 }, stage: 'applied', file: 'resumes/1 01-rahul-right.pdf' }], consents: [{ purpose: 'application' }] });
    expect(data.resumes[0].details.text).toContain('Rahul Verma');
    expect(files['data.json']).not.toContain('storage');
    expect(await audits({ actor_id: rahul.id, action: 'data.exported' })).toHaveLength(1);
  });
  it('also works for someone who has nothing yet', async () => {
    const files = readZip((await (await loggedIn(await createCandidate())).download('/candidate/data-export')).body);
    expect(JSON.parse(files['data.json'])).toMatchObject({ resumes: [], applications: [], consents: [] });
  });
});

describe('AC-CA-07-2 taking back a consent', () => {
  const consentOf = async (client) => (await client.get('/candidate/consents')).body.items[0];
  it('withdraws the application at any stage and stops emails', async () => {
    const rahul = await candidateWithResume();
    const id = await applyTo(campaign, rahul);
    await move(id, 'applied', 'selected');
    const consent = await consentOf(rahul.client);
    expect(consent).toMatchObject({ purpose: 'application', withdrawnAt: null, application: { id, jobTitle: 'Privacy job', companyName: company.name } });
    expect((await rahul.client.post(`/candidate/consents/${consent.id}/withdraw`, {})).status).toBe(400);
    expect((await rahul.client.post(`/candidate/consents/${consent.id}/withdraw`, { confirm: true })).status).toBe(204);
    expect((await rahul.client.post(`/candidate/consents/${consent.id}/withdraw`, { confirm: true })).status).toBe(204);
    expect(await consentOf(rahul.client)).toMatchObject({ withdrawnAt: expect.any(String), application: { stage: 'withdrawn' } });
    const list = async (query) => (await hr.get(`/company/campaigns/${campaign.id}/applications${query}`)).body.items.find((a) => a.id === id);
    expect(await list('')).toBeUndefined();
    expect(await list('?stage=withdrawn')).toMatchObject({ consentWithdrawn: true });
    expect((await hr.post(`/company/applications/${id}/email`, { templateKey: 'rejected' })).body.error.code).toBe('NOT_ALLOWED');
    expect((await owner('stage_history').where({ application_id: id }).orderBy('moved_at', 'desc').first()).reason).toBe('Consent withdrawn');
  });
  it('leaves someone who was turned down where they are, for good', async () => {
    const priya = await candidateWithResume();
    const id = await applyTo(campaign, priya);
    await move(id, 'applied', 'rejected');
    const { stage_changed_at: before } = await application(id);
    await priya.client.post(`/candidate/consents/${(await consentOf(priya.client)).id}/withdraw`, { confirm: true });
    expect(await application(id)).toMatchObject({ stage: 'rejected', stage_changed_at: before });
    expect((await move(id, 'rejected', 'screened')).body.error.code).toBe('NOT_ALLOWED');
  });
  it('our own terms end with the account', async () => {
    const kavya = await createCandidate();
    const [{ id }] = await owner('consents').insert({ user_id: kavya.id, purpose: 'platform_terms', notice_version: '2026-12-v1' }).returning('id');
    expect((await (await loggedIn(kavya)).post(`/candidate/consents/${id}/withdraw`, { confirm: true })).body.error).toMatchObject({ code: 'NOT_ALLOWED', message: 'To take this back, delete your account.' });
  });
});

describe('AC-CA-07-3 deleting the account', () => {
  it('needs the password', async () => {
    const client = await loggedIn(await createCandidate());
    expect((await client.post('/candidate/deletion-request', { confirm: true, password: 'something else' })).body.error.fields).toEqual({ password: 'This is not your password.' });
    expect((await client.get('/me')).status).toBe(200);
  });

  it('hides everything at once, and the purge erases it when the time is over', async () => {
    const other = await createCompany('Second');
    await owner('companies').where({ id: other.id }).update({ retention_months: 24 });
    const otherHr = await loggedIn(await createStaff(other, 'hr'));
    const rahul = await candidateWithResume(undefined, { fresh: true });
    const [first, second] = [await applyTo(campaign, rahul), await applyTo(await publishedCampaign(otherHr), rahul)];
    await hr.post(`/company/applications/${first}/notes`, { body: 'Called Rahul', visibility: 'shared' });
    const files = [await fileOf(rahul.resumeId), await fileOf((await application(first)).resume_id), await fileOf((await application(second)).resume_id)];

    const gone = await rahul.client.post('/candidate/deletion-request', { confirm: true, password: PASSWORD });
    expect(gone.status).toBe(202);
    const months = (new Date(gone.body.purgeAfter) - new Date(gone.body.hiddenAt)) / 86_400_000 / 30.44;
    expect(Math.round(months)).toBe(24);
    expect(gone.headers['set-cookie'][0]).toMatch(/^sid=;/);
    expect((await rahul.client.get('/me')).status).toBe(401);
    expect((await logIn(rahul)).status).toBe(401);

    // HR still sees that someone applied, and no longer who.
    const page = (await hr.get(`/company/applications/${first}`)).body;
    expect(page).toMatchObject({ application: { stage: 'withdrawn', consentWithdrawn: true }, candidate: { name: 'Deleted candidate', deleted: true, email: null, phone: null, links: [] }, resume: null });
    expect(JSON.stringify(page)).not.toContain('Verma');
    for (const path of ['/resume', '/resume/positions']) expect((await hr.get(`/company/applications/${first}${path}`)).status).toBe(404);
    expect((await hr.get('/company/search?q=Rahul')).body.candidates.map((c) => c.id)).not.toContain(first);

    await purge.run();
    expect(await application(first)).toBeTruthy();
    const pass = (where) => owner('deletion_requests').where({ user_id: rahul.id, ...where }).update({ purge_after: owner.raw(`now() - interval '1 day'`) });
    // The first company's time is over, the second one's not: the account waits.
    await pass({ company_id: company.id });
    await purge.run();
    expect(await application(first)).toBeUndefined();
    expect(await application(second)).toBeTruthy();
    expect(files.map(existsSync)).toEqual([true, false, true]);
    expect((await owner('users').where({ id: rahul.id }).first()).email).toBe(rahul.email);
    expect((await audits({ company_id: company.id, action: 'privacy.purged' })).at(-1).after).toEqual({ applications: 1 });

    await pass({});
    await purge.run();
    expect(files.map(existsSync)).toEqual([false, false, false]);
    expect(await owner('users').where({ id: rahul.id }).first()).toMatchObject({ email: `deleted+${rahul.id}@invalid`, status: 'deleted', password_hash: null });
    for (const [table, where] of [['candidate_profiles', { user_id: rahul.id }], ['resumes', { owner_user_id: rahul.id }], ['consents', { user_id: rahul.id }], ['candidate_checks', { user_id: rahul.id }], ['sessions', { user_id: rahul.id }], ['company_candidates', { user_id: rahul.id }], ['notes', { application_id: first }]]) expect(await owner(table).where(where), table).toEqual([]);
    expect(new Set((await owner('deletion_requests').where({ user_id: rahul.id })).map((d) => d.status))).toEqual(new Set(['purged']));
    // The same address is free again.
    expect((await owner('users').where({ email: rahul.email }))).toEqual([]);
  });
});

it('an application sent while the account is being deleted is refused', async () => {
  const rahul = await candidateWithResume();
  let applying;
  await owner.transaction(async (trx) => {
    await trx('users').where({ id: rahul.id }).update({ status: 'deactivated' });
    applying = rahul.client.post('/candidate/applications', applyBody(campaign)).then((r) => r);
    // It has passed the session check and waits for the lock.
    await expect.poll(async () => Number((await owner.raw(`select count(*) from pg_locks where not granted`)).rows[0].count), { timeout: 10_000 }).toBeGreaterThan(0);
  });
  expect((await applying).body.error.code).toBe('NOT_LOGGED_IN');
  expect(await owner('company_candidates').where({ user_id: rahul.id })).toEqual([]);
});

describe('AC-SA-05-4 how long a company keeps people', () => {
  it('shows how many would go before it is saved, and erases them the next night', async () => {
    const strict = await createCompany('Strict');
    const [boss, clerk] = [await loggedIn(await createStaff(strict, 'superadmin')), await loggedIn(await createStaff(strict, 'hr'))];
    const job = await publishedCampaign(clerk);
    const [old, fresh, open] = [await applyTo(job, await candidateWithResume()), await applyTo(job, await candidateWithResume()), await applyTo(job, await candidateWithResume())];
    for (const id of [old, fresh]) await clerk.post(`/company/applications/${id}/stage`, { to: 'rejected', expectedStage: 'applied', emailConfirmed: true });
    await age(old, 7); await age(open, 30);
    const preview = async (months) => (await boss.get(`/company/settings/retention-preview?months=${months}`)).body;
    expect(await preview(12)).toEqual({ toPurgeAtNextRun: 0 });
    expect(await preview(6)).toEqual({ toPurgeAtNextRun: 1 });
    expect((await boss.patch('/company/settings', { retentionMonths: 0 })).body.error.fields).toHaveProperty('retentionMonths');
    expect((await boss.patch('/company/settings', { retentionMonths: 6 })).body.retentionMonths).toBe(6);
    expect((await admin.get('/company/settings')).body.retentionMonths).toBe(company.retention_months);
    expect((await audits({ company_id: strict.id, action: 'settings.updated' }))[0].after).toEqual({ fields: ['retentionMonths'], retentionMonths: 6 });

    const person1 = (await application(old)).company_candidate_id;
    await purge.run();
    expect([await application(old), await application(fresh), await application(open)].map(Boolean)).toEqual([false, true, true]);
    expect(await owner('company_candidates').where({ id: person1 }).first()).toMatchObject({ full_name: 'Deleted candidate', email: null, email_hash: null, user_id: null });
    // The log says that something happened to this application and no longer what.
    const kept = await audits({ entity_id: old });
    expect(kept.length).toBeGreaterThan(0);
    for (const row of kept) expect(row).toMatchObject({ before: null, after: null, reason: null, ip: null });
    expect(await purge.run()).toMatchObject({ applications: 0, accounts: 0 });
  });

  it('also erases a resume that a newer one replaced', async () => {
    const id = await applyTo(campaign, await candidateWithResume());
    const newer = await applyTo(await publishedCampaign(hr), await candidateWithResume());
    const [{ resume_id: replaced }, { resume_id: current }] = [await application(id), await application(newer)];
    // What "use the new resume" leaves behind: only the scores still know the first file.
    await owner('applications').where({ id }).update({ resume_id: current, stage: 'rejected' });
    const file = await fileOf(replaced);
    await age(id, 60);
    await purge.run();
    expect(await owner('resumes').whereIn('id', [replaced, current]).pluck('id')).toEqual([current]);
    expect(existsSync(file)).toBe(false);
  });

  it('the login of the purge can reach only what the purge erases', async () => {
    const { rows } = await owner.raw(`select c.relname as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (has_table_privilege('ats_purge', c.oid, 'select, insert, update, delete, truncate') or has_any_column_privilege('ats_purge', c.oid, 'select, insert, update')) order by 1`);
    const reachable = rows.map((r) => r.name);
    for (const table of ['settings', 'skills', 'campaigns', 'company_members', 'parsed_fields', 'email_templates']) expect(reachable, table).not.toContain(table);
    expect((await owner.raw(`select has_column_privilege('ats_purge', 'users', 'password_hash', 'select') as ok`)).rows[0].ok).toBe(false);
  });

  it('erases uploaded files nobody dealt with, and nothing newer', async () => {
    const upload = await hr.upload(`/company/campaigns/${campaign.id}/bulk-uploads`, [1, 2].map((n) => ({ field: 'files', name: `${unique('no-email')}.docx`, bytes: docx(person(n, { email: '' })) })), { sourceNote: 'Job fair in Pune' });
    await runJobs('bulk.item');
    const [a, b] = await owner('bulk_upload_items').where({ bulk_upload_id: upload.body.id }).orderBy('file_name');
    const paths = [await fileOf(a.resume_id), await fileOf(b.resume_id)];
    await owner('bulk_upload_items').where({ id: a.id }).update({ created_at: owner.raw(`now() - interval '91 days'`) });
    await purge.run();
    expect(paths.map(existsSync)).toEqual([false, true]);
    expect((await owner('bulk_upload_items').where({ bulk_upload_id: upload.body.id })).map((i) => i.id)).toEqual([b.id]);
  });
});

describe('changing the encryption key', () => {
  it('covers every encrypted column the code uses, and every value still opens', async () => {
    const id = await applyTo(campaign, await candidateWithResume());
    const [now] = config.FIELD_ENCRYPTION_KEYS;
    const next = { id: 'next', key: Buffer.alloc(32, 7) };
    // The code reads its keys once, so the new one goes in front of the same list.
    config.FIELD_ENCRYPTION_KEYS.unshift(next);
    try {
      const done = await rotate(owner);
      for (const table of ['company_candidates', 'applications', 'resume_parses', 'parsed_fields']) expect(done[table], table).toBeGreaterThan(0);
      for (const [table, columns] of Object.entries(ENCRYPTED)) for (const c of columns) expect(await owner(table).whereRaw(`split_part(??, '.', 2) = ?`, [c, now.id]), `${table}.${c}`).toEqual([]);
      expect((await hr.get(`/company/applications/${id}`)).body.candidate.name).toBe('Rahul Verma');
      expect(decrypt(encrypt('x', 'a.b'), 'a.b')).toBe('x');
    } finally {
      config.FIELD_ENCRYPTION_KEYS.shift();
      config.FIELD_ENCRYPTION_KEYS.push(next);
      await rotate(owner, now.id);
      config.FIELD_ENCRYPTION_KEYS.pop();
    }
    expect(await rotate(owner)).toMatchObject({ applications: 0, parsed_fields: 0 });
  });
  it('knows every place that encrypts', async () => {
    const { rows } = await owner.raw(`select table_name || '.' || column_name as name from information_schema.columns where table_schema = 'public' and data_type = 'text'`);
    const { globSync, readFileSync } = await import('node:fs');
    const code = globSync('src/modules/**/*.js').map((f) => readFileSync(f, 'utf8')).join('\n');
    const used = rows.map((r) => r.name).filter((name) => code.includes(`'${name}'`));
    const known = Object.entries(ENCRYPTED).flatMap(([t, cs]) => cs.map((c) => `${t}.${c}`));
    expect(used.filter((name) => !known.includes(name))).toEqual([]);
  });
});
