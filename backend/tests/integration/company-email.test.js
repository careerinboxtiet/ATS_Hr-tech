import { beforeAll, describe, expect, it } from 'vitest';
import { companyTransport } from '#src/email/transport.js';
import { decrypt } from '#src/lib/crypto.js';
import { isPublicAddress } from '#src/lib/safe-host.js';
import * as emails from '#src/modules/emails/service.js';
import * as settings from '#src/modules/settings/service.js';
import { applyTo, audits, candidateWithResume, createCompany, createStaff, emailsTo, loggedIn, owner, publishedCampaign, runJobs } from '../helpers/api.js';
import { docx } from '../golden/make.js';
import { person } from '../helpers/files.js';

// An address on the public internet, written as a number so that no name has to be looked up.
const SMTP = { host: '93.184.215.14', port: 587, user: 'hr@acme.example', password: 'secret-word', from: 'hr@acme.example' };
let company, sanjay, admin, asha, hr, campaign, rahul, applicationId;
beforeAll(async () => {
  company = await createCompany('Mail');
  sanjay = await createStaff(company, 'superadmin');
  admin = await loggedIn(sanjay);
  asha = await createStaff(company, 'hr');
  hr = await loggedIn(asha);
  campaign = await publishedCampaign(hr);
  rahul = await candidateWithResume();
  applicationId = await applyTo(campaign, rahul);
});
/** Stands in for the company's mail server. */
const server = (fail) => {
  const sent = [];
  const makers = [];
  return { sent, makers, transport: { company: async (smtp) => { makers.push(smtp); return { sendMail: async (m) => { if (fail) throw fail; sent.push(m); } }; } } };
};
const latest = () => owner('email_logs').where({ application_id: applicationId }).orderBy('created_at', 'desc').first();
const deliver = (row, transport, isLastTry = false) => emails.deliver({ emailLogId: row.id, companyId: company.id, isLastTry }, transport);
const history = async () => (await hr.get(`/company/applications/${applicationId}/history`)).body.emails;

describe('before email is set up', () => {
  it('AC-HR-10-5 stage moves still reach the candidate in the app, and the SuperAdmin is warned', async () => {
    expect((await hr.post(`/company/applications/${applicationId}/stage`, { to: 'screened', expectedStage: 'applied' })).status).toBe(200);
    expect((await history())[0]).toMatchObject({ templateKey: 'stage_screened', status: 'skipped', canResend: false });
    expect((await rahul.client.get('/me/notifications')).body.items[0].title).toContain('Screened');
    expect((await admin.get('/company/dashboard?view=company')).body).toMatchObject({ smtpMissing: true, waitingNotices: 0 });
    const res = await hr.post(`/company/applications/${applicationId}/email`, { templateKey: 'shortlisted' });
    expect(res.body.error).toMatchObject({ code: 'EMAIL_NOT_SET_UP' });
    expect((await admin.post('/company/settings/smtp/test', { to: 'x@example.com' })).body.error.fields.to).toBeTruthy();
  });
  it('the notices that were held back can be sent once it is', async () => {
    await hr.upload(`/company/campaigns/${campaign.id}/bulk-uploads`, { field: 'files', name: 'a.docx', bytes: docx(person(7)) }, { sourceNote: 'Job fair' });
    await runJobs('bulk.item');
    expect((await admin.get('/company/dashboard?view=company')).body.waitingNotices).toBe(1);
    expect((await admin.post('/company/emails/notices')).body.error.code).toBe('EMAIL_NOT_SET_UP');
  });
});

describe('the mail server from .env', () => {
  it('is used by the company it names, by nobody else, and its password stays on the server', async () => {
    const own = await createCompany('Env');
    await owner('companies').where({ id: own.id }).update({ slug: 'env-mail' });
    const boss = await createStaff(own, 'superadmin');
    const client = await loggedIn(boss);
    const res = await client.get('/company/settings');
    expect(res.body.smtp).toEqual({ host: '93.184.215.14', port: 587, user: 'env@mail.example', from: 'env@mail.example', passwordSet: true, fromEnv: true });
    expect(res.text).not.toContain('env-secret');
    expect((await client.get('/company/dashboard?view=company')).body.smtpMissing).toBe(false);
    for (const smtp of [SMTP, null]) expect((await client.patch('/company/settings', { smtp })).body.error.fields['smtp.host']).toContain('.env');
    const used = [];
    expect(await settings.testSmtp({ userId: boss.id, companyId: own.id, role: 'superadmin' }, { to: 'x@example.com' }, async (smtp) => { used.push(smtp); return { sendMail: async () => {} }; })).toEqual({ ok: true });
    expect(used[0]).toMatchObject({ user: 'env@mail.example', password: 'env-secret', fromName: 'Env Jobs' });
    expect((await admin.get('/company/settings')).body.smtp).toBeNull();
  });
});

describe('settings', () => {
  it('AC-SA-05-3 refuses servers on private networks, by address and by name', async () => {
    for (const host of ['10.0.0.5', '127.0.0.1', '169.254.169.254', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', '::ffff:10.0.0.5', 'fd00::1', 'fe80::1', 'localhost']) {
      const { status, body } = await admin.patch('/company/settings', { smtp: { ...SMTP, host } });
      expect([body.error?.code, status], host).toEqual(['SMTP_HOST_NOT_ALLOWED', 422]);
      // And again at the moment of connecting, whatever was saved.
      await expect(companyTransport({ ...SMTP, host, fromName: 'x' }), host).rejects.toMatchObject({ code: 'SMTP_HOST_NOT_ALLOWED' });
    }
    // 127.0.0.1 as one number. Some systems understand it and some cannot find it.
    expect((await admin.patch('/company/settings', { smtp: { ...SMTP, host: '2130706433' } })).status).toBeGreaterThanOrEqual(400);
    expect(['8.8.8.8', '2606:4700::1111'].map(isPublicAddress)).toEqual([true, true]);
    expect(['172.31.0.1', '224.0.0.1', '255.255.255.255', '2002:0a00:0005::1', '64:ff9b::a00:5', '2001:db8::1'].map(isPublicAddress)).toEqual(Array(6).fill(false));
    expect((await admin.patch('/company/settings', { smtp: { ...SMTP, port: 6379 } })).body.error.fields['smtp.port']).toBe('Use port 25, 465, 587 or 2525.');
    expect((await admin.get('/company/settings')).body.smtp).toBeNull();
  });

  it('AC-SA-05-2 never gives the password back, and keeps it only for the same server', async () => {
    const { password: _, ...shown } = SMTP;
    expect((await admin.patch('/company/settings', { smtp: { ...shown } })).body.error.fields['smtp.password']).toBeTruthy();
    const saved = await admin.patch('/company/settings', { smtp: SMTP });
    expect(saved.body.smtp).toEqual({ ...shown, passwordSet: true });
    expect((await admin.get('/company/settings')).text).not.toContain('secret-word');
    const row = await owner('settings').where({ company_id: company.id, setting_key: 'smtp' }).first();
    expect(JSON.stringify(row)).not.toContain('secret-word');
    expect(decrypt(row.secret_value, 'settings.secret_value')).toBe('secret-word');

    expect((await admin.patch('/company/settings', { smtp: { ...shown, from: 'jobs@acme.example' } })).body.smtp).toMatchObject({ from: 'jobs@acme.example', passwordSet: true });
    // A saved password must not go to a server that someone types in later.
    expect((await admin.patch('/company/settings', { smtp: { ...shown, host: '8.8.8.8' } })).body.error.fields['smtp.password']).toBeTruthy();
    expect((await audits({ company_id: company.id, action: 'settings.updated' })).map((a) => a.after)).toEqual([{ fields: ['smtp'] }, { fields: ['smtp'] }]);
  });

  it('the test email says what is wrong in plain words', async () => {
    const ctx = { userId: sanjay.id, companyId: company.id, role: 'superadmin' };
    const ok = server();
    expect(await settings.testSmtp(ctx, { to: 'me@example.com' }, ok.transport.company)).toEqual({ ok: true });
    expect(ok.makers[0]).toMatchObject({ host: SMTP.host, password: 'secret-word', fromName: company.name });
    const wrong = server(Object.assign(new Error('535 5.7.8 bad'), { code: 'EAUTH' }));
    expect(await settings.testSmtp(ctx, { to: 'me@example.com' }, wrong.transport.company)).toEqual({ ok: false, error: 'The server refused the user name or password.' });
  });

  it('AC-SA-05-1 new default weights are for new campaigns only', async () => {
    const defaultWeights = { hard_skills: 50, job_title: 10, experience: 10, education: 10, soft_skills: 10, keywords: 10 };
    expect((await admin.patch('/company/settings', { defaultWeights: { ...defaultWeights, keywords: 20 } })).status).toBe(400);
    expect((await admin.patch('/company/settings', { defaultWeights })).body.defaultWeights).toEqual(defaultWeights);
    expect((await hr.get(`/company/campaigns/${campaign.id}`)).body.currentVersion.weights.hard_skills).toBe(40);
    expect((await hr.post('/company/campaigns', { title: 'Next job' })).body.currentVersion.weights).toEqual(defaultWeights);
  });
});

describe('sending', () => {
  it('sends the notices that waited', async () => {
    expect((await admin.post('/company/emails/notices')).body).toEqual({ queued: 1 });
    expect((await admin.post('/company/emails/notices')).body).toEqual({ queued: 0 });
    const row = await owner('email_logs').where({ company_id: company.id, template_key: 'privacy_notice_bulk' }).first();
    const smtp = server();
    await deliver(row, smtp.transport);
    expect(smtp.sent[0].subject).toBe(`${company.name} has your resume`);
  });

  it('AC-HR-10-1, AC-HR-10-2 what HR previews is what is sent, with names shown as text', async () => {
    await owner('company_candidates').where({ user_id: rahul.id }).update({ full_name: '<script>alert(1)</script>' });
    const message = { templateKey: 'interview_invite', subject: 'Meet us, {{candidate_name}}', body: 'Hello {{candidate_name}},\n\nCome on {{interview_date}} to {{interview_place}}.\n\n{{hr_name}}', interviewDate: '2027-01-15T10:30', interviewPlace: 'Pune office' };
    const preview = await hr.post(`/company/applications/${applicationId}/email/preview`, message);
    const sent = await hr.post(`/company/applications/${applicationId}/email`, message);
    expect(sent.status).toBe(202);
    const smtp = server();
    await deliver({ id: sent.body.emailLogId }, smtp.transport);
    expect(smtp.sent[0]).toMatchObject({ subject: preview.body.subject, text: preview.body.text, html: preview.body.html });
    expect(preview.body.text).toContain('Come on 15 Jan 2027, 10:30 am to Pune office.');
    expect(preview.body.html).not.toContain('<script>');
    expect((await history())[0]).toMatchObject({ templateKey: 'interview_invite', status: 'sent' });
    expect((await latest()).body).toBeNull();
    expect((await audits({ entity_id: applicationId, action: 'email.sent' }))).toHaveLength(1);
  });

  it('AC-HR-10-4 a failed email keeps its stage change, tells the sender and can be sent again', async () => {
    await hr.post(`/company/applications/${applicationId}/stage`, { to: 'shortlisted', expectedStage: 'screened' });
    const broken = server(Object.assign(new Error('535 no'), { responseCode: 535 }));
    const row = await latest();
    await expect(deliver(row, broken.transport)).rejects.toThrow('535');
    expect((await latest()).status).toBe('queued');
    await expect(deliver(row, broken.transport, true)).rejects.toThrow('535');
    expect((await history())[0]).toMatchObject({ templateKey: 'shortlisted', status: 'failed', canResend: true });
    expect((await hr.get(`/company/applications/${applicationId}`)).body.application.stage).toBe('shortlisted');
    expect((await hr.get('/me/notifications')).body.items[0]).toMatchObject({ type: 'email.failed', link: `/app/applications/${applicationId}?tab=history` });
    expect((await admin.get('/company/dashboard?view=company')).body).toMatchObject({ smtpMissing: false, failedEmails: 1 });

    await owner('consents').where({ application_id: applicationId }).update({ withdrawn_at: new Date() });
    expect((await hr.post(`/company/emails/${row.id}/resend`)).body.error.code).toBe('NOT_ALLOWED');
    await owner('consents').where({ application_id: applicationId }).update({ withdrawn_at: null });
    expect((await hr.post(`/company/emails/${row.id}/resend`)).status).toBe(202);
    expect((await hr.post(`/company/emails/${row.id}/resend`)).body.error.code).toBe('ALREADY_HANDLED');
    const works = server();
    await deliver(row, works.transport);
    expect(works.sent[0].subject).toContain('shortlist');
    expect((await history())[0].status).toBe('sent');
  });

  it('a candidate is not told that the company could not write to them', async () => {
    const row = await owner('email_logs').where({ company_id: company.id, template_key: 'application_received' }).first();
    expect(row.sent_by).toBe(rahul.id);
    await owner('email_logs').where({ id: row.id }).update({ status: 'queued', subject: null, body: (await owner('email_logs').first('recipient')).recipient });
    const before = await owner('notifications').where({ user_id: rahul.id });
    await expect(deliver(row, server(new Error('no')).transport, true)).rejects.toThrow();
    expect(await owner('notifications').where({ user_id: rahul.id })).toHaveLength(before.length);
  });

  it('AC-SA-06-1 a message to all HR arrives in the app and by email', async () => {
    const meera = await createStaff(company, 'head_hr');
    const gone = await createStaff(company, 'hr', { status: 'deactivated' });
    const res = await admin.post('/company/messages', { userIds: 'all', title: 'Reviews {{x}}', body: 'Please finish by Friday.\n\nThank you', alsoEmail: true });
    expect(res.body).toEqual({ sent: 2 });
    for (const user of [asha, meera]) {
      expect((await (await loggedIn(user)).get('/me/notifications')).body.items[0]).toMatchObject({ type: 'message', title: 'Reviews {{x}}', body: 'Please finish by Friday.\n\nThank you' });
      expect(await emailsTo(user.email)).toMatchObject([{ template: 'hr_message', text: 'Please finish by Friday.\n\nThank you' }]);
    }
    expect(await emailsTo(gone.email)).toEqual([]);
    expect((await admin.post('/company/messages', { userIds: [gone.id], title: 'x', body: 'x' })).status).toBe(400);
    expect((await admin.post('/company/messages', { userIds: [rahul.id], title: 'x', body: 'x' })).status).toBe(400);
  });
});

describe('templates', () => {
  it('AC-HR-10-3, AC-SA-05-4 refuses unknown fields, uses the company\'s text and can go back', async () => {
    const path = '/company/email-templates/rejected';
    const original = (await admin.get(path)).body;
    expect(original).toMatchObject({ isDefault: true, allowedFields: expect.arrayContaining(['candidate_name']) });
    expect((await admin.patch(path, { subject: 'About {{job_title}}', body: 'You asked for {{salary}}' })).body.error.fields.body).toBe('There is no field called salary.');
    expect((await admin.patch(path, { subject: 'About {{job_title}}', body: 'Thank you, {{candidate_name}}.' })).body).toMatchObject({ isDefault: false, subject: 'About {{job_title}}' });
    expect((await hr.post(`/company/applications/${applicationId}/email/preview`, { templateKey: 'rejected' })).body.subject).toBe('About Node.js Developer');
    expect((await admin.get('/company/email-templates')).body.find((t) => t.key === 'rejected').isDefault).toBe(false);
    expect((await admin.send('delete', path, {})).status).toBe(204);
    expect((await admin.get(path)).body).toEqual(original);
    expect(await owner('email_templates').where({ company_id: company.id })).toEqual([]);
    expect((await admin.get('/company/email-templates/privacy_notice_bulk')).status).toBe(400);
  });
});
