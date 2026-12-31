import { beforeAll, describe, expect, it } from 'vitest';
import { audits, browser, createCandidate, createCompany, createPlatformOwner, createStaff, emailsTo, loggedIn, logIn, owner, PASSWORD, tokenFor, unique } from '../helpers/api.js';

let acme, sanjay, admin;
beforeAll(async () => {
  acme = await createCompany('Acme');
  sanjay = await createStaff(acme, 'superadmin');
  admin = await loggedIn(sanjay);
});
const invite = (role = 'hr', email = `${unique('new')}@example.com`) => admin.post('/company/users', { email, fullName: 'Ravi Kumar', role });

describe('invites', () => {
  it('AC-ALL-01-6, AC-SA-03-3 invites by email, and accepting logs the person in with their role', async () => {
    const res = await invite();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ role: 'hr', status: 'invited' });
    const token = await tokenFor(res.body.email);
    const { expires_at: expires } = await owner('user_tokens').where({ user_id: res.body.id }).first();
    expect((expires - Date.now()) / 86_400_000).toBeCloseTo(7, 1);

    expect((await browser().get(`/auth/invite?token=${token}`)).body).toEqual({ companyName: acme.name, role: 'hr', fullName: 'Ravi Kumar' });
    const ravi = browser();
    const accepted = await ravi.post('/auth/accept-invite', { token, password: PASSWORD, fullName: 'Ravi K' });
    expect(accepted.body).toMatchObject({ role: 'hr', fullName: 'Ravi K', company: { id: acme.id } });
    expect((await ravi.get('/me')).status).toBe(200);
    expect((await browser().get(`/auth/invite?token=${token}`)).body.error.message).toBe('This link has already been used.');
  });

  it('AC-ALL-01-5 refuses an invite after 7 days and says who to ask', async () => {
    const { body } = await invite();
    await owner('user_tokens').where({ user_id: body.id }).update({ expires_at: new Date(Date.now() - 60_000) });
    const res = await browser().get(`/auth/invite?token=${await tokenFor(body.email)}`);
    expect(res.body.error).toMatchObject({ code: 'TOKEN_INVALID', message: 'This invite has expired. Ask your admin for a new one.' });
  });

  it('ACC-1 refuses an email that already has an account, and leaves nothing behind', async () => {
    const candidate = await createCandidate();
    const res = await invite('hr', candidate.email);
    expect(res.body.error.fields).toEqual({ email: 'This email already has an account.' });
    expect(await emailsTo(candidate.email)).toHaveLength(0);
  });

  it('deactivating someone who has not accepted cancels the invite, reactivating does not make them active', async () => {
    const { body } = await invite();
    await admin.patch(`/company/users/${body.id}`, { status: 'deactivated' });
    const token = await tokenFor(body.email);
    expect((await browser().post('/auth/accept-invite', { token, password: PASSWORD, fullName: 'Ravi K' })).body.error.code).toBe('TOKEN_INVALID');
    expect((await admin.patch(`/company/users/${body.id}`, { status: 'active' })).body.status).toBe('invited');
  });
});

describe('changing users', () => {
  it('AC-SA-03-1 deactivation ends the session on the next request and is audited', async () => {
    const ravi = await createStaff(acme, 'hr');
    const client = await loggedIn(ravi);
    const res = await admin.patch(`/company/users/${ravi.id}`, { status: 'deactivated' });
    expect(res.body).toMatchObject({ status: 'deactivated', campaignsToReassign: [] });
    expect((await client.get('/me')).body.error.code).toBe('NOT_LOGGED_IN');
    expect((await browser().post('/auth/login', { email: ravi.email, password: PASSWORD })).status).toBe(401);
    expect(await audits({ entity_id: ravi.id, action: 'user.deactivated' })).toMatchObject([
      { actor_id: sanjay.id, company_id: acme.id, before: { status: 'active' }, after: { status: 'deactivated' } }]);

    await admin.patch(`/company/users/${ravi.id}`, { status: 'active' });
    // The old session stays revoked: they log in again.
    expect((await client.get('/me')).status).toBe(401);
    expect((await logIn(ravi)).status).toBe(200);
  });

  it('a role change applies to the open session at once', async () => {
    const ravi = await createStaff(acme, 'hr');
    const client = await loggedIn(ravi);
    expect((await client.get('/company/users')).status).toBe(403);
    await admin.patch(`/company/users/${ravi.id}`, { role: 'superadmin' });
    expect((await client.get('/company/users')).status).toBe(200);
    await admin.patch(`/company/users/${ravi.id}`, { role: 'hr' });
    expect((await client.get('/company/users')).status).toBe(403);
  });

  it('AC-SA-03-2 the only active SuperAdmin cannot be demoted or deactivated', async () => {
    const company = await createCompany();
    const only = await createStaff(company, 'superadmin');
    await createStaff(company, 'superadmin', { status: 'deactivated' });
    const client = await loggedIn(only);
    for (const change of [{ role: 'hr' }, { status: 'deactivated' }]) {
      const res = await client.patch(`/company/users/${only.id}`, change);
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({ code: 'LAST_SUPERADMIN', message: 'A company needs at least one active admin.' });
    }
  });

  it('two SuperAdmins demoting each other at the same moment still leave one', async () => {
    for (let round = 0; round < 5; round++) {
      const company = await createCompany();
      const [a, b] = [await createStaff(company, 'superadmin'), await createStaff(company, 'superadmin')];
      const [ca, cb] = [await loggedIn(a), await loggedIn(b)];
      await Promise.all([
        ca.patch(`/company/users/${b.id}`, { role: 'hr' }), cb.patch(`/company/users/${a.id}`, { role: 'hr' })]);
      expect(await owner('company_members').where({ company_id: company.id, role: 'superadmin', status: 'active' })).toHaveLength(1);
    }
  });
});

describe('companies', () => {
  it('AC-PO-01-1 creates a company with its first SuperAdmin, who can then invite HR', async () => {
    const po = await loggedIn(await createPlatformOwner());
    const [slug, email] = [unique('gamma'), `${unique('admin')}@example.com`];
    const res = await po.post('/platform/companies', { name: 'Gamma', slug, superAdmin: { email, fullName: 'Gita Rao' } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Gamma', slug, status: 'active', timezone: 'Asia/Kolkata', users: 1 });
    expect((await owner('companies').where({ slug }).first()).retention_months).toBe(12);
    expect((await audits({ company_id: res.body.id })).map((a) => a.action).sort()).toEqual(['company.created', 'user.invited']);

    const gita = browser();
    const me = await gita.post('/auth/accept-invite', { token: await tokenFor(email), password: PASSWORD, fullName: 'Gita Rao' });
    expect(me.body).toMatchObject({ role: 'superadmin', company: { name: 'Gamma' } });
    expect((await gita.post('/company/users', { email: `${unique('hr')}@example.com`, fullName: 'New HR', role: 'hr' })).status).toBe(201);
  });

  it('creates nothing when the short name or the email is taken', async () => {
    const po = await loggedIn(await createPlatformOwner());
    const slugTaken = await po.post('/platform/companies', { name: 'X1', slug: acme.slug, superAdmin: { email: `${unique('a')}@example.com`, fullName: 'Some One' } });
    expect(slugTaken.body.error.fields).toEqual({ slug: 'Another company uses this short name.' });
    const slug = unique('free');
    const emailTaken = await po.post('/platform/companies', { name: 'X2', slug, superAdmin: { email: sanjay.email, fullName: 'Some One' } });
    expect(emailTaken.body.error.fields).toEqual({ 'superAdmin.email': 'This email already has an account.' });
    expect(await owner('companies').where({ slug })).toHaveLength(0);
  });
});
