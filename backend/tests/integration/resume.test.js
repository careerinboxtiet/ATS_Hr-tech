import { existsSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { config } from '#src/config/index.js';
import { withTenant } from '#src/db/tenant.js';
import { candidateWithResume, createCandidate, golden, loggedIn, owner, runJobs } from '../helpers/api.js';

const JD = `Node.js Developer
Requirements:
- 3-5 years of experience
- Node.js, Express and PostgreSQL
- Git, Kafka
Nice to have: Docker`;

describe('upload and read a resume (CA-02)', () => {
  let me;
  beforeAll(async () => { me = await loggedIn(await createCandidate()); });

  it('starts empty, then shows what was read', async () => {
    expect((await me.get('/candidate/resume')).body).toEqual({ current: null, pending: null, confirmed: false, checksLeftToday: 10 });
    const res = await me.upload('/candidate/resume', golden('01-rahul-right.pdf'));
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ status: 'queued' });
    expect((await me.get('/candidate/resume')).body).toMatchObject({ current: null, pending: { parseId: res.body.parseId, status: 'queued' } });
    await runJobs('resume.parse');
    const { current, pending, confirmed } = (await me.get('/candidate/resume')).body;
    expect(pending).toBeNull();
    expect(confirmed).toBe(false);
    expect(current).toMatchObject({ status: 'parsed', isFresher: false, fileName: '01-rahul-right.pdf' });
    const value = (key) => current.fields.find((f) => f.key === key);
    expect(value('email')).toMatchObject({ value: 'rahul.verma@example.com', confidence: 'high', edited: null });
    expect(current.text.slice(value('email').start, value('email').end)).toBe('rahul.verma@example.com');
    expect(current.experiences[0]).toMatchObject({ title: 'Backend Developer', start: { year: 2024, month: 7 }, end: null, isCurrent: true });
  });

  it('CA-02.2 a file we cannot read keeps the old resume', async () => {
    const before = (await me.get('/candidate/resume')).body.current.resumeId;
    for (const [file, status, reason] of [['64-meena-scan.pdf', 'unreadable', 'scan'], ['66-rahul-locked.pdf', 'failed', 'locked'], ['69-meena-damaged.pdf', 'failed', 'damaged']]) {
      if (!existsSync(new URL(`../golden/resumes/${file}`, import.meta.url))) throw new Error(`missing ${file}`);
      expect((await me.upload('/candidate/resume', golden(file))).status).toBe(202);
      await runJobs('resume.parse');
      const { current, pending } = (await me.get('/candidate/resume')).body;
      expect(current.resumeId).toBe(before);
      expect(pending).toMatchObject({ status, reason });
    }
  });

  it('refuses wrong, old, large and missing files at once, and stores nothing', async () => {
    const count = () => readdirSync(config.STORAGE_PATH, { recursive: true }).length;
    const before = count();
    const send = (name, bytes) => me.upload('/candidate/resume', { name, bytes });
    const old = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]);
    expect((await send('cv.pdf', Buffer.from('MZ program'))).body.error).toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED', details: { reason: 'not_pdf_docx' } });
    expect((await send('cv.doc', old)).body.error).toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED', details: { reason: 'old_doc' } });
    const large = await send('cv.pdf', Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(6 * 1024 * 1024)]));
    expect(large.status).toBe(413);
    expect(large.body.error.code).toBe('FILE_TOO_LARGE');
    expect((await me.post('/candidate/resume')).body.error.fields).toHaveProperty('file');
    expect(count()).toBe(before);
  });

  it('names and contact details are encrypted at rest', async () => {
    const [field] = await owner('parsed_fields').where({ field_key: 'email' }).limit(1);
    expect(field.value).toMatch(/^v1\./);
    const [parse] = await owner('resume_parses').where({ status: 'parsed' }).limit(1);
    expect(parse.clean_text).toMatch(/^v1\./);
    expect(JSON.stringify(parse.structure)).not.toMatch(/Rahul|@/);
  });

  it('the text and the original value never change once saved', async () => {
    const [parse] = await owner('resume_parses').where({ status: 'parsed' }).limit(1);
    await expect(owner('resume_parses').where({ id: parse.id }).update({ clean_text: 'x' })).rejects.toThrow(/never changes/);
    await expect(owner('parsed_fields').where({ parse_id: parse.id }).update({ original_value: 'x' })).rejects.toThrow(/never changes/);
  });
});

describe('check and correct the details (CA-03)', () => {
  let me, view;
  beforeAll(async () => { me = (await candidateWithResume(undefined, { fresh: true })).client; view = (await me.get('/candidate/resume')).body.current; });

  it('keeps the original next to each change', async () => {
    const [job] = view.experiences;
    const res = await me.patch('/candidate/resume/fields', { fields: [{ key: 'name', value: 'Rahul V Verma' }, { key: 'portfolio', value: 'rahul.example.com' }],
      experiences: [{ id: job.id, title: 'Python Developer', start: { year: 2024, month: 1 } }], educations: [{ id: view.educations[0].id, institute: 'DIT Pune' }] });
    expect(res.status).toBe(200);
    expect(res.body.fields.find((f) => f.key === 'name')).toMatchObject({ value: 'Rahul V Verma', edited: { original: 'Rahul Verma' } });
    expect(res.body.fields.find((f) => f.key === 'portfolio')).toMatchObject({ edited: { original: null } });
    expect(res.body.experiences[0]).toMatchObject({ title: 'Python Developer', start: { year: 2024, month: 1 }, edited: { original: { title: 'Backend Developer', start: { year: 2024, month: 7 } } } });
    expect(res.body.summary.totalMonths).toBeGreaterThan(view.summary.totalMonths - 1);
    const again = await me.patch('/candidate/resume/fields', { experiences: [{ id: job.id, title: 'Data Engineer' }] });
    expect(again.body.experiences[0].edited.original.title).toBe('Backend Developer');
  });

  it('CA-03.3 skills cannot be typed in', async () => {
    for (const body of [{ skills: ['Kubernetes'] }, { fields: [{ key: 'skills', value: 'Kubernetes' }] }]) expect((await me.patch('/candidate/resume/fields', body)).status).toBe(400);
  });
  it('refuses wrong values', async () => {
    const [job] = view.experiences;
    const bad = [{ fields: [{ key: 'email', value: 'nope' }] }, { fields: [{ key: 'phone', value: '12' }] }, { fields: [{ key: 'linkedin', value: 'javascript:alert(1)' }] },
      { experiences: [{ id: job.id, isCurrent: false, end: { year: 2001, month: 1 } }] }, { experiences: [{ id: job.id, start: { year: 2024, month: 13 } }] }];
    for (const body of bad) expect((await me.patch('/candidate/resume/fields', body)).status, JSON.stringify(body)).toBe(400);
  });
  it("cannot change someone else's entry", async () => {
    const other = await candidateWithResume('02-meena-right.pdf', { fresh: true });
    const theirs = (await other.client.get('/candidate/resume')).body.current.experiences[0];
    expect((await me.patch('/candidate/resume/fields', { experiences: [{ id: theirs.id, title: 'Hacked' }] })).status).toBe(404);
  });
});

describe('resume checker (CA-04)', () => {
  it('needs a readable resume', async () => {
    const me = await loggedIn(await createCandidate());
    expect((await me.post('/candidate/checks', {})).body.error.code).toBe('PARSE_NOT_READY');
  });

  it('scores the resume alone and against a job', async () => {
    const { client } = await candidateWithResume(undefined, { fresh: true });
    const start = await client.post('/candidate/checks', { jdText: JD });
    expect(start.status).toBe(202);
    expect((await client.get(`/candidate/checks/${start.body.checkId}`)).body).toMatchObject({ status: 'pending' });
    await runJobs('candidate.check');
    const { body } = await client.get(`/candidate/checks/${start.body.checkId}`);
    expect(body).toMatchObject({ status: 'ready', jdProblem: null, checksLeftToday: 8 });
    expect(body.quality.total).toBeGreaterThan(0);
    expect(body.jdMatch.versions.skillDb).toMatch(/^\d+\.0$/);
    const state = Object.fromEntries(body.skillsTable.map((s) => [s.name, s.state]));
    expect(state).toMatchObject({ 'Node.js': 'proven', Express: 'proven', Git: 'listed_only', 'Apache Kafka': 'missing' });
    expect(body.jdMatch.missingRequired.map((s) => s.name)).toContain('Apache Kafka');
    const git = body.jdMatch.parts.find((p) => p.key === 'hard_skills').evidence.find((e) => e.name === 'Git');
    expect(body.resumeText.slice(git.locations[0].start, git.locations[0].end)).toBe('Git');
    expect(body.jdMatch.parts.reduce((sum, p) => sum + p.points, 0)).toBeCloseTo(body.jdMatch.total, 0);
    expect(body.atsView.sections.find((s) => s.key === 'experience').text).toContain('Sahyadri Payments');
    for (const key of ['inputHash', 'rank', 'position', 'applicantCount']) expect(JSON.stringify(body)).not.toContain(`"${key}"`);
  });

  it('without a job there is no JD Match, and a text without skills says so', async () => {
    const { client } = await candidateWithResume(undefined, { fresh: true });
    const [plain, vague] = [await client.post('/candidate/checks', {}), await client.post('/candidate/checks', { jdText: 'We want a nice person.' })];
    await runJobs('candidate.check');
    expect((await client.get(`/candidate/checks/${plain.body.checkId}`)).body).toMatchObject({ jdMatch: null, jdProblem: null, skillsTable: [] });
    expect((await client.get(`/candidate/checks/${vague.body.checkId}`)).body).toMatchObject({ jdMatch: null, jdProblem: 'NO_SKILLS_IN_JD' });
  });

  it('CA-04 ten checks a day, even when sent at once', async () => {
    const { client } = await candidateWithResume(undefined, { fresh: true });
    const all = await Promise.all(Array.from({ length: 11 }, () => client.post('/candidate/checks', {})));
    expect(all.filter((r) => r.status === 202)).toHaveLength(9);
    expect(all.find((r) => r.status === 429).body.error).toMatchObject({ code: 'CHECK_LIMIT_REACHED', details: { resetsAt: expect.any(String) } });
    await runJobs('candidate.check');
  });

  it('a repeated job changes nothing, and the app cannot rewrite a score', async () => {
    const { checkId, id } = await candidateWithResume(undefined, { fresh: true });
    const { run } = await import('#src/modules/checks/service.js');
    const before = await owner('scores').where({ check_id: checkId }).orderBy('type');
    await run({ checkId, userId: id, isLastTry: true });
    expect(await owner('scores').where({ check_id: checkId }).orderBy('type')).toEqual(before);
    await expect(withTenant({ userId: id, role: 'candidate' }, (trx) => trx('scores').update({ total: 100 }))).rejects.toMatchObject({ code: '42501' });
  });
});

it('unknown skill words are counted without any link to the person', async () => {
  const rows = await owner('unknown_terms').select('*');
  for (const row of rows) expect(row.term).not.toMatch(/@|\d{5}/);
});
