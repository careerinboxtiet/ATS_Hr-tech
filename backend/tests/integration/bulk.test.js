import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyBody, applyTo, audits, candidateWithResume, createCompany, createStaff, emailsTo, golden, loggedIn, owner, publishedCampaign, runJobs, unique } from '../helpers/api.js';
import { corpus, good, person } from '../helpers/files.js';
import { docx, zip } from '../golden/make.js';
import { decrypt, emailHash } from '#src/lib/crypto.js';
import { resetRateLimits } from '#src/lib/rate-window.js';

let acme, ashaUser, asha, sanjay;
beforeAll(async () => {
  acme = await createCompany('Acme');
  ashaUser = await createStaff(acme, 'hr', { full_name: 'Asha Rao' });
  [asha, sanjay] = await Promise.all([ashaUser, await createStaff(acme, 'superadmin')].map(loggedIn));
});

const SOURCE = { sourceNote: 'Job fair in Pune' };
// These tests upload more than the 20 times an hour one person may.
const send = async (campaign, files, fields = SOURCE, client = asha) => { resetRateLimits(); return client.upload(`/company/campaigns/${campaign.id}/bulk-uploads`, [files].flat().map((f) => ({ field: 'files', ...f })), fields); };
const sendZip = (campaign, files, client) => send(campaign, { field: 'zip', name: 'resumes.zip', bytes: files instanceof Buffer ? files : zip(files) }, SOURCE, client);
const work = async () => { await runJobs('bulk.expand'); await runJobs('bulk.item', { atOnce: 4 }); await runJobs('application.score', { atOnce: 4 }); };
const read = async (id) => (await asha.get(`/company/bulk-uploads/${id}?pageSize=100`)).body;
const attention = async (campaign, reason) => (await asha.get(`/company/campaigns/${campaign.id}/needs-attention${reason ? `?reason=${reason}` : ''}`)).body;
const resolve = (item, body) => asha.post(`/company/bulk-upload-items/${item.id}/resolve`, body);
const incoming = () => { const path = join(process.env.STORAGE_PATH, 'incoming'); return existsSync(path) ? readdirSync(path) : []; };
const applicationsOf = (campaign) => owner('applications').where({ campaign_id: campaign.id });

/** Uploads one file and reads it. @returns its item */
async function one(campaign, file) {
  const { status, body, text } = await send(campaign, file);
  if (status !== 202) throw new Error(text);
  await work();
  return (await read(body.id)).items.items[0];
}
const noEmail = () => ({ name: `${unique('no-email')}.docx`, bytes: docx(person(4, { name: 'Rohan Sharma', email: '', summary: unique('About me') })) });

describe('HR-08 bulk upload', () => {
  it('AC-HR-08-2, 3, 8 a ZIP of 20 mixed files: each ends with a result, and one bad file stops nothing', async () => {
    const c = await publishedCampaign(asha);
    const tag = unique('z');
    const { status, body } = await sendZip(c, { '__MACOSX/resumes/._resume-1.docx': 'x', 'resumes/.DS_Store': 'x', ...corpus({ good: 15, sameEmail: 1, sameFile: 1, scanned: 1, noEmail: 1, fake: 1 }, tag) });
    expect(status).toBe(202);
    expect(body).toMatchObject({ status: 'expanding', total: 20, kind: 'zip', sourceNote: 'Job fair in Pune', counts: { queued: 20, done: 0 } });
    await runJobs('bulk.expand');
    expect(await read(body.id)).toMatchObject({ status: 'processing', total: 20, counts: { queued: 20 }, finishedAt: null });
    await runJobs('bulk.item', { atOnce: 4 });

    const upload = await read(body.id);
    expect(upload).toMatchObject({ status: 'finished', total: 20, counts: { queued: 0, done: 15, duplicate: 2, needsAttention: 2, failed: 1, discarded: 0 }, noticesSent: false });
    expect(upload.items.items.filter((i) => i.status !== 'done').map((i) => i.reason).sort()).toEqual(['duplicate_email', 'duplicate_file', 'no_email', 'not_pdf_docx', 'unreadable_scan']);
    expect(await owner('notifications').where({ user_id: ashaUser.id, type: 'bulk.finished' }).orderBy('created_at', 'desc').first()).toMatchObject({ title: '15 resumes added to Node.js Developer', body: '5 need your attention.', link: `/app/uploads/${body.id}` });
    expect(incoming()).not.toContain(body.id);

    await runJobs('application.score', { atOnce: 4 });
    const { body: ranked } = await asha.get(`/company/campaigns/${c.id}/applications?source=bulk`);
    expect(ranked.total).toBe(15);
    expect(ranked.items.every((a) => a.jdMatch !== null && a.stage === 'applied')).toBe(true);
    expect((await asha.get(`/company/campaigns/${c.id}`)).body.counts).toMatchObject({ applicants: 15, needsAttention: 5 });
    expect(await attention(c)).toMatchObject({ total: 5 });
    for (const [reason, total] of [['no_email', 1], ['unreadable', 1], ['duplicate', 2], ['failed', 1]]) expect(await attention(c, reason), reason).toMatchObject({ total });
  });

  it('creates everything an application needs, and tells the person', async () => {
    const c = await publishedCampaign(asha);
    await owner('settings').insert({ company_id: acme.id, setting_key: 'smtp', value: JSON.stringify({ host: 'mail.example.com' }) });
    try {
      const p = person(1, { tag: unique('p') });
      const item = await one(c, { name: 'one.docx', bytes: docx(p) });
      expect(item).toMatchObject({ status: 'done', reason: null });
      const application = await owner('applications').where({ id: item.applicationId }).first();
      expect(application).toMatchObject({ source: 'bulk', resume_source_note: 'Job fair in Pune', stage: 'applied', notice_period_days: null });
      const who = await owner('company_candidates').where({ id: application.company_candidate_id }).first();
      expect(who).toMatchObject({ full_name: p.name, email_hash: emailHash(p.email), user_id: null });
      expect(decrypt(who.email, 'company_candidates.email')).toBe(p.email);
      expect((await owner('resume_parses').where({ resume_id: application.resume_id }).first()).confirmed_at).not.toBeNull();
      expect(await owner('stage_history').where({ application_id: application.id })).toMatchObject([{ from_stage: null, to_stage: 'applied', moved_by: null }]);
      expect(await owner('consents').where({ application_id: application.id })).toMatchObject([{ purpose: 'bulk_notice', given_at: null, user_id: null, notice_version: '2026-12-v1' }]);
      const [email] = await emailsTo(p.email);
      expect(email).toMatchObject({ template: 'privacy_notice_bulk' });
      expect(email.text).toContain(`Hello ${p.name}`);
      expect((await asha.get(`/company/applications/${application.id}`)).body.application).toMatchObject({ source: 'bulk', sourceNote: 'Job fair in Pune' });
    } finally { await owner('settings').where({ company_id: acme.id, setting_key: 'smtp' }).del(); }
  });

  it('AC-HR-08-1 nothing is taken without its source, or before the campaign is published', async () => {
    const c = await publishedCampaign(asha);
    for (const fields of [{}, { sourceNote: ' ' }]) expect((await send(c, good(1), fields)).body.error).toMatchObject({ code: 'VALIDATION_FAILED', fields: { sourceNote: 'Tell us where these resumes came from first.' } });
    expect((await send(c, { field: 'other', ...good(1) })).status).toBe(400);
    expect((await asha.post(`/company/campaigns/${c.id}/bulk-uploads`, SOURCE)).body.error.fields).toHaveProperty('files');
    const { body: draft } = await asha.post('/company/campaigns', { title: 'Draft' });
    expect((await send(draft, good(1))).body.error).toMatchObject({ code: 'CAMPAIGN_CLOSED' });
    expect(await owner('bulk_uploads').where({ company_id: acme.id }).whereIn('campaign_id', [c.id, draft.id])).toEqual([]);
    expect(incoming()).toEqual([]);
  });

  it('AC-HR-08-4 stops at 500 for each campaign, before anything is read', async () => {
    const c = await publishedCampaign(asha);
    const [{ id }] = await owner('bulk_uploads').insert({ company_id: acme.id, campaign_id: c.id, uploaded_by: ashaUser.id, source_note: 'Earlier', kind: 'zip', total: 497, status: 'finished' }).returning('id');
    // The two that failed gave their places back.
    await owner.raw(`insert into bulk_upload_items (company_id, bulk_upload_id, file_name, status) select ?, ?, 'f', case when n <= 495 then 'needs_attention' else 'failed' end from generate_series(1, 497) n`, [acme.id, id]);
    const ten = corpus({ good: 10 }, unique('l'));
    const files = Object.entries(ten).map(([name, bytes]) => ({ name, bytes }));
    for (const res of [await sendZip(c, ten), await send(c, files)]) {
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({ code: 'BULK_LIMIT_REACHED', message: 'You can add 5 more resumes to this campaign.', details: { remaining: 5 } });
    }
    expect(await owner('bulk_uploads').where({ campaign_id: c.id })).toHaveLength(1);
    expect(incoming()).toEqual([]);
    // Two at once cannot both take the last places.
    const both = await Promise.all([files.slice(0, 5), files.slice(5)].map((five) => send(c, five)));
    expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
    expect((await send(c, files[0])).body.error.message).toBe('This campaign already has 500 uploaded resumes, which is the most it can have.');
    await runJobs('bulk.item');
  });

  it('a file that is too large or of the wrong kind fails alone', async () => {
    const c = await publishedCampaign(asha);
    const { body } = await send(c, [{ name: 'huge.pdf', bytes: Buffer.alloc(5 * 1024 * 1024 + 1, '%PDF-') }, { name: 'old.doc', bytes: Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]) }, { name: 'empty.pdf', bytes: Buffer.alloc(0) },
      golden('66-rahul-locked.pdf'), golden('69-meena-damaged.pdf'), good(2, { tag: unique('k') })]);
    await work();
    const { items: { items }, counts } = await read(body.id);
    expect(counts).toMatchObject({ failed: 5, done: 1 });
    expect(Object.fromEntries(items.map((i) => [i.fileName, i.reason]))).toEqual({ 'huge.pdf': 'too_large', 'old.doc': 'old_doc', 'empty.pdf': 'not_pdf_docx', '66-rahul-locked.pdf': 'locked', '69-meena-damaged.pdf': 'damaged', 'resume-2.docx': null });
    // Nothing is kept of a file nobody can open.
    expect(items.filter((i) => i.status === 'failed').every((i) => !i.hasFile)).toBe(true);
    expect(await owner('resumes').where({ company_id: acme.id, original_name: '69-meena-damaged.pdf' })).toEqual([]);
  });

  it('an error on our side fails the file, and the upload still finishes', async () => {
    const c = await publishedCampaign(asha);
    const { body } = await send(c, [good(1, { tag: unique('e') }), good(2, { tag: unique('e') })]);
    const [lost] = await owner('bulk_upload_items').where({ bulk_upload_id: body.id });
    rmSync(join(process.env.STORAGE_PATH, 'incoming', body.id, lost.id));
    await expect(runJobs('bulk.item')).rejects.toThrow('ENOENT');
    await owner.raw(`delete from pgboss.job where name = 'bulk.item' and data->>'itemId' = ?`, [lost.id]);
    await runJobs('bulk.item');
    expect(await read(body.id)).toMatchObject({ status: 'finished', counts: { failed: 1, done: 1 } });
    expect(incoming()).not.toContain(body.id);
  });

  it('running a job twice changes nothing', async () => {
    const c = await publishedCampaign(asha);
    const { body } = await sendZip(c, corpus({ good: 1 }, unique('t')));
    const { handlers } = await import('#src/jobs/index.js');
    const [{ data }] = (await owner.raw(`select data from pgboss.job where name = 'bulk.expand' and data->>'uploadId' = ?`, [body.id])).rows;
    await work();
    await handlers['bulk.expand'].run({ data, retryCount: 0, retryLimit: 1 });
    const [item] = await owner('bulk_upload_items').where({ bulk_upload_id: body.id });
    await handlers['bulk.item'].run({ data: { itemId: item.id, companyId: acme.id }, retryCount: 0, retryLimit: 1 });
    expect(await owner('bulk_upload_items').where({ bulk_upload_id: body.id })).toHaveLength(1);
    expect(await applicationsOf(c)).toHaveLength(1);
  });
});

/** A ZIP entry with any name, attributes and declared size. */
function oddZip({ name = 'a.pdf', data = Buffer.from('%PDF-'), declared, link, encrypted, count = 1 }) {
  const packed = deflateRawSync(data);
  const [locals, centrals] = [[], []];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const n = Buffer.from(count > 1 ? `${i}-${name}` : name);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(encrypted ? 1 : 0, 2); h.writeUInt16LE(8, 4); h.writeUInt32LE(packed.length, 14); h.writeUInt32LE(declared ?? data.length, 18); h.writeUInt16LE(n.length, 22);
    const tail = Buffer.alloc(14);
    if (link) tail.writeUInt32LE((0o120777 << 16) >>> 0, 6);
    tail.writeUInt32LE(offset, 10);
    locals.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, packed);
    centrals.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 3]), h, tail, n);
    offset += 30 + n.length + packed.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(count, 4); end.writeUInt16LE(count, 6); end.writeUInt32LE(central.length, 8); end.writeUInt32LE(offset, 12);
  return Buffer.concat([...locals, central, Buffer.from('PK\x05\x06', 'latin1'), end]);
}

describe('AC-HR-08-7 an unsafe ZIP is refused as a whole', () => {
  it.each([
    ['a ZIP inside a ZIP', () => zip({ 'more.zip': zip({ 'a.pdf': 'x' }) }), 'another ZIP inside'],
    ['a path that leaves the folder', () => zip({ '../x.pdf': 'x' }), 'unsafe file paths'], ['an absolute path', () => zip({ '/etc/x.pdf': 'x' }), 'unsafe file paths'], ['a Windows path', () => zip({ 'C:\\x.pdf': 'x' }), 'unsafe file paths'],
    ['more than 1 GB when unpacked', () => oddZip({ declared: 300_000_000, count: 4 }), 'too large together'], ['a link', () => oddZip({ link: true }), 'links in place of files'], ['a password', () => oddZip({ encrypted: true }), 'has a password'],
    ['nothing inside', () => zip({ 'folder/': '' }), 'no files'], ['not a ZIP', () => Buffer.from('hello'), "couldn't open this ZIP"], ['cut off', () => zip({ 'a.pdf': 'x'.repeat(100) }).subarray(0, 80), "couldn't open this ZIP"],
  ])('%s', async (_, make, message) => {
    const c = await publishedCampaign(sanjay);
    const res = await sendZip(c, make(), await loggedIn(ashaUser2));
    expect(res.status, res.text).toBe(400);
    expect(res.body.error.fields.files).toContain(message);
    expect(await owner('bulk_uploads').where({ campaign_id: c.id })).toEqual([]);
    expect(incoming()).toEqual([]);
  });
  let ashaUser2;
  beforeAll(async () => { ashaUser2 = await createStaff(acme, 'head_hr'); });

  it('501 files are over the limit', async () => {
    const c = await publishedCampaign(sanjay);
    expect((await sendZip(c, oddZip({ count: 501 }), sanjay)).body.error).toMatchObject({ code: 'BULK_LIMIT_REACHED', details: { remaining: 500 } });
  });

  it('a file larger than the ZIP says stops the unpacking, and HR is told', async () => {
    const c = await publishedCampaign(asha);
    const { status, body } = await sendZip(c, oddZip({ data: Buffer.alloc(3_000_000, 'a'), declared: 100 }));
    expect(status).toBe(202);
    await runJobs('bulk.expand');
    expect(await read(body.id)).toMatchObject({ status: 'failed', failureReason: expect.stringContaining("couldn't open this ZIP") });
    expect(incoming()).toEqual([]);
    expect((await owner('notifications').where({ user_id: ashaUser.id, link: `/app/uploads/${body.id}` }))).toHaveLength(1);
  });
});

describe('what HR decides', () => {
  it('AC-HR-08-6 types the missing email', async () => {
    const c = await publishedCampaign(asha);
    const item = await one(c, noEmail());
    expect(item).toMatchObject({ status: 'needs_attention', reason: 'no_email', hasFile: true });
    expect((await asha.get(`/company/bulk-upload-items/${item.id}`)).body).toMatchObject({ existing: null, resume: { fields: expect.arrayContaining([expect.objectContaining({ key: 'name', value: 'Rohan Sharma' })]) } });
    expect((await resolve(item, { action: 'set_email', email: 'rohan@' })).body.error.fields).toHaveProperty('email');
    expect((await resolve(item, { action: 'use_new' })).status).toBe(400);
    const email = `${unique('rohan')}@example.com`;
    const { status, body } = await resolve(item, { action: 'set_email', email });
    expect(status).toBe(200);
    expect(body).toMatchObject({ status: 'done', reason: null, applicationId: expect.any(String) });
    await runJobs('application.score');
    const { body: page } = await asha.get(`/company/applications/${body.applicationId}`);
    expect(page).toMatchObject({ candidate: { name: 'Rohan Sharma', email }, scores: { jdMatch: { total: expect.any(Number) } } });
    expect(await owner('email_logs').where({ application_id: body.applicationId })).toMatchObject([{ template_key: 'privacy_notice_bulk', recipient_hash: emailHash(email) }]);
    expect(await audits({ entity_id: item.id })).toMatchObject([{ action: 'bulk.resolved', actor_id: ashaUser.id, actor_role: 'hr' }]);
    expect((await resolve(item, { action: 'discard' })).body.error.code).toBe('ALREADY_HANDLED');
    // A second person with the same address is a duplicate, not another applicant.
    const other = await one(c, noEmail());
    expect((await resolve(other, { action: 'set_email', email: email.toUpperCase() })).body).toMatchObject({ status: 'duplicate', reason: 'duplicate_email', duplicateOf: { applicationId: body.applicationId, name: 'Rohan Sharma' } });
  });

  it('AC-HR-08-5 compares two resumes and keeps one of them', async () => {
    const c = await publishedCampaign(asha);
    const p = person(7, { tag: unique('d') });
    const first = await one(c, { name: 'first.docx', bytes: docx(p) });
    const scoresOf = () => owner('scores').where({ application_id: first.applicationId, is_current: true }).orderBy('type');
    const before = await scoresOf();
    const duplicate = async (summary) => one(c, { name: 'second.docx', bytes: docx({ ...p, summary }) });
    const second = await duplicate('A newer version.');
    expect(second).toMatchObject({ status: 'duplicate', reason: 'duplicate_email', duplicateOf: { applicationId: first.applicationId, name: p.name } });
    const { body } = await asha.get(`/company/bulk-upload-items/${second.id}`);
    expect(body.resume.text).toContain('A newer version.');
    expect(body.existing).toMatchObject({ applicationId: first.applicationId, stage: 'applied', resume: { fileName: 'first.docx' } });
    expect(await scoresOf()).toEqual(before);

    expect((await resolve(second, { action: 'keep_existing' })).body).toMatchObject({ status: 'discarded', hasFile: false });
    expect(await owner('resumes').where({ company_id: acme.id, original_name: 'second.docx' })).toEqual([]);
    expect(await scoresOf()).toEqual(before);

    const third = await duplicate('The newest version, with React.');
    expect((await resolve(third, { action: 'use_new' })).body).toMatchObject({ status: 'done', applicationId: first.applicationId });
    await runJobs('application.score');
    expect((await asha.get(`/company/applications/${first.applicationId}`)).body.resume).toMatchObject({ fileName: 'second.docx' });
    const after = await scoresOf();
    expect(after).toHaveLength(2);
    expect(after.map((s) => s.parse_id)).not.toContain(before[0].parse_id);
    expect(await applicationsOf(c)).toHaveLength(1);
    expect(await attention(c)).toMatchObject({ total: 0 });
  });

  it('a scanned file can be opened and left out', async () => {
    const c = await publishedCampaign(asha);
    const item = await one(c, golden('63-rahul-scan.pdf'));
    expect(item).toMatchObject({ status: 'needs_attention', reason: 'unreadable_scan', hasFile: true });
    expect((await asha.get(`/company/bulk-upload-items/${item.id}`)).body.resume).toBeNull();
    const file = await asha.get(`/company/bulk-upload-items/${item.id}/file`);
    expect(file.headers).toMatchObject({ 'content-disposition': 'attachment; filename=63-rahul-scan.pdf', 'x-content-type-options': 'nosniff' });
    expect((await resolve(item, { action: 'discard' })).body).toMatchObject({ status: 'discarded', hasFile: false });
    expect((await asha.get(`/company/bulk-upload-items/${item.id}/file`)).status).toBe(404);
    expect(await attention(c)).toMatchObject({ total: 0 });
  });

  it('corrects what we read from an uploaded resume, which scores it again', async () => {
    const c = await publishedCampaign(asha);
    const { applicationId } = await one(c, good(1, { tag: unique('c') }));
    const other = await one(c, good(2, { tag: unique('c') }));
    const email = `${unique('new')}@example.com`;
    const edit = (body, id = applicationId) => asha.patch(`/company/applications/${id}/fields`, body);
    const { body: page } = await asha.get(`/company/applications/${applicationId}`);
    const job = page.resume.experiences[0];
    const { status, body } = await edit({ fields: [{ key: 'name', value: 'Diya Correct' }, { key: 'email', value: email }], experiences: [{ id: job.id, start: { year: 2010, month: 1 } }] });
    expect(status).toBe(200);
    expect(body.fields.find((f) => f.key === 'name')).toMatchObject({ value: 'Diya Correct', edited: { by: 'hr' } });
    expect(await runJobs('application.score')).toBe(1);
    const { body: after } = await asha.get(`/company/applications/${applicationId}`);
    expect(after.candidate).toMatchObject({ name: 'Diya Correct', email });
    expect(after.resume.summary.totalMonths).toBeGreaterThan(page.resume.summary.totalMonths);
    // The first notice went to the wrong address.
    expect(await owner('email_logs').where({ application_id: applicationId, recipient_hash: emailHash(email) })).toHaveLength(1);
    expect((await edit({ fields: [{ key: 'email', value: email }] }, other.applicationId)).body.error.fields).toEqual({ 'fields.0.value': 'Another candidate already has this email address.' });
    const rahul = await candidateWithResume();
    expect((await edit({ fields: [{ key: 'name', value: 'X' }] }, await applyTo(c, rahul))).body.error.code).toBe('NOT_ALLOWED');
    // The person deleted their account: their resume cannot be read this way either.
    await owner('resumes').where({ id: owner('applications').where({ id: applicationId }).select('resume_id') }).update({ deleted_at: new Date() });
    const hidden = await edit({ fields: [] });
    expect([hidden.status, hidden.text.includes('Diya')]).toEqual([404, false]);
  });
});

describe('AC-CA-05-5 the person applies too', () => {
  it('gets the same record, with their own resume and answers', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const { applicationId } = await one(c, { name: 'rahul.docx', bytes: docx(person(1, { email: rahul.email })) });
    const { status, body } = await rahul.client.post('/candidate/applications', applyBody(c));
    expect(status).toBe(201);
    expect(body.applicationId).toBe(applicationId);
    const [application, ...rest] = await applicationsOf(c);
    expect(rest).toEqual([]);
    expect(application).toMatchObject({ source: 'link', notice_period_days: 30, stage: 'applied' });
    expect(await owner('resumes').where({ id: application.resume_id }).first()).toMatchObject({ copied_from_id: rahul.resumeId });
    expect(await owner('company_candidates').where({ user_id: rahul.id })).toHaveLength(1);
    await runJobs('application.score');
    expect((await rahul.client.get(`/candidate/applications/${applicationId}`)).body.scores.jdMatch.total).toEqual(expect.any(Number));
    expect((await rahul.client.post('/candidate/applications', applyBody(c))).body.error.code).toBe('ALREADY_APPLIED');
    // Uploading them again finds the one who applied.
    expect(await one(c, { name: 'again.docx', bytes: docx(person(2, { email: rahul.email })) })).toMatchObject({ status: 'duplicate', duplicateOf: { applicationId } });
  });
});
