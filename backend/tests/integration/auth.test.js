import { describe, expect, it } from 'vitest';
import { withTenant } from '#src/db/tenant.js';
import { createSession } from '#src/modules/auth/repository.js';
import * as emails from '#src/modules/emails/service.js';
import {
  audits, browser, createCandidate, createCompany, createPlatformOwner, createStaff, emailsTo, loggedIn, logIn, owner, PASSWORD, tokenFor, unique,
} from '../helpers/api.js';

const newEmail = () => `${unique('person')}@example.com`;
const signup = (email, client = browser()) => client.post('/auth/signup', { email, password: PASSWORD, fullName: 'Rahul Verma' });
const expire = (email) =>
  owner('user_tokens').whereIn('user_id', owner('users').where({ email }).select('id')).update({ expires_at: new Date(Date.now() - 60_000) });

describe('sign up', () => {
  it('AC-ALL-01-1 creates an unverified candidate, records consent and queues the email', async () => {
    const email = newEmail();
    expect((await signup(email)).status).toBe(202);
    const user = await owner('users').where({ email }).first();
    expect(user.email_verified_at).toBeNull();
    expect(await owner('consents').where({ user_id: user.id }).first()).toMatchObject({ purpose: 'platform_terms', notice_version: '2026-12-v1' });
    const [sent] = await emailsTo(email);
    expect(sent.template).toBe('verify_email');
    expect(await owner('pgboss.job').whereRaw(`data->>'emailLogId' = ?`, [sent.id])).toHaveLength(1);
  });

  it('AC-ALL-01-2, AC-ALL-01-13 answers the same for a used email and tells its owner instead', async () => {
    const staff = await createStaff(await createCompany(), 'hr');
    const [known, unknown] = [await signup(staff.email.toUpperCase()), await signup(newEmail())];
    expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
    expect((await emailsTo(staff.email)).map((e) => e.template)).toEqual(['account_exists']);
    expect(await owner('candidate_profiles').where({ user_id: staff.id })).toHaveLength(0);
  });

  it('AC-ALL-01-4 a verification link logs the candidate in once', async () => {
    const email = newEmail();
    await signup(email);
    const token = await tokenFor(email);
    const client = browser();
    const res = await client.post('/auth/verify-email', { token, password: PASSWORD });
    expect(res.body).toMatchObject({ email, role: 'candidate', emailVerified: true, company: null, fullName: 'Rahul Verma' });
    expect((await client.get('/me')).status).toBe(200);
    const again = await browser().post('/auth/verify-email', { token, password: PASSWORD });
    expect(again.body.error).toMatchObject({ code: 'TOKEN_INVALID', message: 'This link has already been used.' });
  });

  it('a new verification link replaces the old one', async () => {
    const email = newEmail();
    await signup(email);
    const first = await tokenFor(email);
    await browser().post('/auth/resend-verification', { email });
    expect((await browser().post('/auth/verify-email', { token: first, password: PASSWORD })).body.error.details.state).toBe('expired');
    expect((await browser().post('/auth/verify-email', { token: await tokenFor(email), password: PASSWORD })).status).toBe(200);
  });

  it('AC-ALL-01-14 clicking the link of an account someone else made with my address does not give it to them', async () => {
    const email = newEmail();
    const stranger = browser();
    await signup(email, stranger);
    await logIn({ email }, stranger);
    const token = await tokenFor(email);
    const refused = await browser().post('/auth/verify-email', { token, password: 'what I would have chosen' });
    expect(refused.body.error.fields).toEqual({ password: 'This is not the password this account was made with.' });
    expect((await owner('users').where({ email }).first()).email_verified_at).toBeNull();
    // Setting a new password takes the account over, and the stranger is out.
    await browser().post('/auth/forgot-password', { email });
    expect((await browser().post('/auth/reset-password', { token: await tokenFor(email), password: 'only I know this one' })).status).toBe(204);
    expect((await stranger.get('/me')).status).toBe(401);
    expect((await logIn({ email }, browser(), PASSWORD)).status).toBe(401);
    expect((await logIn({ email }, browser(), 'only I know this one')).body.emailVerified).toBe(true);
  });

  it('reports each field problem in plain words and refuses unknown keys', async () => {
    const res = await browser().post('/auth/signup', { email: 'nope', password: 'short', fullName: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({
      email: 'Enter a valid email, like name@example.com.', password: 'Use at least 10 characters.', fullName: 'Enter your full name.',
    });
    expect((await browser().post('/auth/forgot-password', { email: newEmail(), admin: true })).status).toBe(400);
    // Mistakes do not use up the 5 sign-ups an hour.
    const client = browser();
    for (let i = 0; i < 6; i++) await signup('nope', client);
    expect((await signup(newEmail(), client)).status).toBe(202);
  });
});

describe('log in', () => {
  it('AC-ALL-01-9 gives one message for a wrong password and an unknown email', async () => {
    const user = await createCandidate();
    const wrong = await browser().post('/auth/login', { email: user.email, password: 'not the password' });
    const unknown = await browser().post('/auth/login', { email: newEmail(), password: 'not the password' });
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({ code: 'NOT_LOGGED_IN', message: 'Email or password is incorrect.' });
    }
  });

  it('AC-ALL-01-10 blocks an email after 10 failures, even with the right password from another address', async () => {
    const user = await createCandidate();
    // In parallel, so the limit cannot be passed by sending many tries at once.
    const tries = await Promise.all(Array.from({ length: 14 }, () => browser().post('/auth/login', { email: user.email, password: 'wrong' })));
    expect(tries.filter((r) => r.status === 401)).toHaveLength(10);
    const blocked = await browser().post('/auth/login', { email: user.email, password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(800);
    expect(blocked.body.error.message).toBe('Too many tries. Wait 15 minutes and try again.');
  });

  it('successful logins are not counted, so an office on one address is not locked out', async () => {
    const user = await createCandidate();
    const client = browser();
    for (let batch = 0; batch < 2; batch++) {
      const logins = await Promise.all(Array.from({ length: 6 }, () => client.post('/auth/login', { email: user.email, password: PASSWORD })));
      expect(logins.map((r) => r.status)).toEqual(Array(6).fill(200));
    }
  });

  it('AC-ALL-01-11 returns the role and company that decide the landing page, and audits the login', async () => {
    const company = await createCompany();
    for (const role of ['superadmin', 'head_hr', 'hr']) {
      const user = await createStaff(company, role);
      expect((await logIn(user)).body).toMatchObject({ role, company: { id: company.id, name: company.name } });
      expect(await audits({ actor_id: user.id })).toMatchObject([{ action: 'auth.login', company_id: company.id }]);
    }
    expect((await logIn(await createPlatformOwner())).body).toMatchObject({ role: 'platform_owner', company: null });
  });

  it('AC-ALL-01-12 refuses staff of a suspended company and ends their sessions', async () => {
    const company = await createCompany();
    const user = await createStaff(company, 'hr');
    const client = await loggedIn(user);
    await owner('companies').where({ id: company.id }).update({ status: 'suspended' });
    expect((await client.get('/me')).status).toBe(401);
    const res = await browser().post('/auth/login', { email: user.email, password: PASSWORD });
    expect(res.body.error).toMatchObject({ code: 'COMPANY_SUSPENDED', message: "Your company's account is paused. Contact your administrator." });
    // Without the right password, the pause is not revealed.
    expect((await browser().post('/auth/login', { email: user.email, password: 'wrong' })).body.error.code).toBe('NOT_LOGGED_IN');
  });

  it('a login checked against a password that was just changed gets no session', async () => {
    const user = await createCandidate();
    const start = (passwordHash) => withTenant({}, (trx) => createSession(trx, { userId: user.id, tokenHash: unique('hash'), idleSeconds: 60, maxSeconds: 60, ip: null, userAgent: null, passwordHash }));
    expect(await start('an older hash')).toBeNull();
    expect(await start(user.password_hash)).toEqual(expect.any(String));
  });

  it('logs out for good', async () => {
    const client = browser();
    await logIn(await createCandidate(), client);
    const { cookie } = client;
    expect(cookie).toMatch(/^sid=[\w-]{43}$/);
    expect((await client.post('/auth/logout')).status).toBe(204);
    expect((await browser({ cookie }).get('/me')).status).toBe(401);
  });

  it('expired sessions stop working', async () => {
    const user = await createCandidate();
    for (const column of ['expires_at', 'idle_expires_at']) {
      const client = await loggedIn(user);
      await owner('sessions').where({ user_id: user.id }).update({ [column]: new Date(Date.now() - 1000) });
      expect((await client.get('/me')).status).toBe(401);
    }
  });
});

describe('reset password', () => {
  it('AC-ALL-01-7 answers the same way and in similar time for any email', async () => {
    const user = await createCandidate();
    const timed = async (email) => {
      const start = performance.now();
      const res = await browser().post('/auth/forgot-password', { email });
      return { answer: [res.status, res.body], ms: performance.now() - start };
    };
    const [known, unknown] = [[], []];
    for (let i = 0; i < 3; i++) { known.push(await timed(user.email)); unknown.push(await timed(newEmail())); }
    expect(known[0].answer).toEqual(unknown[0].answer);
    const average = (list) => list.reduce((sum, t) => sum + t.ms, 0) / list.length;
    expect(Math.abs(average(known) - average(unknown))).toBeLessThan(100);
    expect(average(unknown)).toBeGreaterThan(390);
  });

  it('AC-ALL-01-8 a valid link changes the password and ends every session, an old one is refused', async () => {
    const user = await createCandidate();
    const [one, two] = [await loggedIn(user), await loggedIn(user)];
    await browser().post('/auth/forgot-password', { email: user.email });
    await expire(user.email);
    const late = await browser().post('/auth/reset-password', { token: await tokenFor(user.email), password: 'a brand new password' });
    expect(late.body.error).toMatchObject({ code: 'TOKEN_INVALID', details: { state: 'expired' } });
    expect((await one.get('/me')).status).toBe(200);

    await browser().post('/auth/forgot-password', { email: user.email });
    const res = await browser().post('/auth/reset-password', { token: await tokenFor(user.email), password: 'a brand new password' });
    expect(res.status).toBe(204);
    expect([(await one.get('/me')).status, (await two.get('/me')).status]).toEqual([401, 401]);
    expect((await browser().post('/auth/login', { email: user.email, password: PASSWORD })).status).toBe(401);
    expect((await browser().post('/auth/login', { email: user.email, password: 'a brand new password' })).status).toBe(200);
  });

  it('a link of one kind cannot be used as another', async () => {
    const user = await createCandidate();
    await browser().post('/auth/forgot-password', { email: user.email });
    const token = await tokenFor(user.email);
    for (const path of ['/auth/verify-email', '/auth/accept-invite']) {
      const body = path.includes('invite') ? { token, password: PASSWORD, fullName: 'Someone' } : { token, password: PASSWORD };
      expect((await browser().post(path, body)).body.error).toMatchObject({ code: 'TOKEN_INVALID', details: { state: 'invalid' } });
    }
  });

  it('allows 3 emails an hour for one address', async () => {
    const email = newEmail();
    for (let i = 0; i < 3; i++) expect((await browser().post('/auth/forgot-password', { email })).status).toBe(202);
    expect((await browser().post('/auth/forgot-password', { email })).status).toBe(429);
  });
});

describe('/me', () => {
  it('saves the theme, name and an encrypted phone', async () => {
    const user = await createCandidate();
    const client = await loggedIn(user);
    const res = await client.patch('/me', { theme: 'glass-dark', fullName: 'New Name', phone: '098765 43210' });
    expect(res.body).toMatchObject({ theme: 'glass-dark', fullName: 'New Name', phone: '+919876543210' });
    expect((await owner('candidate_profiles').where({ user_id: user.id }).first()).phone).toMatch(/^v1\./);
    expect((await client.patch('/me', { phone: '123' })).body.error.fields.phone).toBe('Enter a valid phone number.');
    expect((await client.patch('/me', { role: 'superadmin' })).status).toBe(400);
  });
});

describe('sending email', () => {
  it('sends once, then clears the content', async () => {
    const email = newEmail();
    await signup(email);
    const [{ id }] = await emailsTo(email);
    const sent = [];
    const transport = { sendMail: async (mail) => sent.push(mail) };
    await emails.deliver({ emailLogId: id, isLastTry: false }, { platform: transport });
    await emails.deliver({ emailLogId: id, isLastTry: false }, { platform: transport });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: email, subject: 'Confirm your email' });
    expect(await owner('email_logs').where({ id }).first()).toMatchObject({ status: 'sent', subject: null, body: null, attempts: 1 });
  });

  it('keeps a failed email queued until the last try, without storing the address in the error', async () => {
    const email = newEmail();
    await signup(email);
    const [{ id }] = await emailsTo(email);
    const transport = { sendMail: async () => { throw Object.assign(new Error(`no mailbox ${email}`), { responseCode: 550 }); } };
    await expect(emails.deliver({ emailLogId: id, isLastTry: false }, { platform: transport })).rejects.toThrow('550');
    expect(await owner('email_logs').where({ id }).first()).toMatchObject({ status: 'queued', error: '550' });
    await expect(emails.deliver({ emailLogId: id, isLastTry: true }, { platform: transport })).rejects.toThrow();
    expect(await owner('email_logs').where({ id }).first()).toMatchObject({ status: 'failed', attempts: 2 });
  });
});
