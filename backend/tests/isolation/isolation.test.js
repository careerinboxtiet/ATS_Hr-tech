import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { API_ROUTES } from '#src/app.js';
import { knex } from '#src/db/knex.js';
import { inCompany, withTenant } from '#src/db/tenant.js';
import { applyBody, applyTo, browser, candidateWithResume, createCandidate, createCompany, createPlatformOwner, createStaff, loggedIn, owner, publishedCampaign, runJobs, unique } from '../helpers/api.js';
import { docx } from '../golden/make.js';
import { person, readZip } from '../helpers/files.js';

/** Every route, read from the live app, so a new one cannot be forgotten. */
const routes = Object.entries(API_ROUTES).flatMap(([mount, router]) =>
  router.stack.filter((l) => l.route).flatMap((l) =>
    Object.keys(l.route.methods).map((method) => ({ method, path: mount + l.route.path.replace(/\/$/, '') }))));

/** Valid bodies, so a request is refused for who sent it and not for its shape. A route without one fails below. */
const BODIES = {
  'patch /candidate/resume/fields': () => ({ fields: [{ key: 'headline', value: 'Someone else' }] }),
  'post /candidate/resume': () => ({}),
  'post /candidate/resume/confirm': () => ({}),
  'post /candidate/checks': () => ({ jdText: 'Java' }),
  'post /candidate/applications': () => applyBody(campaign),
  'post /candidate/applications/:id/withdraw': () => ({ confirm: true }),
  'post /candidate/consents/:id/withdraw': () => ({ confirm: true }),
  // The wrong password, or the test person of every later test would be gone.
  'post /candidate/deletion-request': () => ({ confirm: true, password: 'not my password' }),
  'post /company/campaigns': () => ({ title: 'Someone else' }),
  'patch /company/campaigns/:id': () => ({ title: 'Someone else' }),
  'post /company/campaigns/:id/publish': () => ({}),
  'post /company/campaigns/:id/close': () => ({}),
  'post /company/campaigns/:id/rescore': () => ({}),
  'post /company/campaigns/:id/bulk-stage': () => ({ items: [{ applicationId, expectedStage: 'applied' }], to: 'screened' }),
  'post /company/campaigns/:id/bulk-uploads': () => ({}),
  'post /company/bulk-upload-items/:id/resolve': () => ({ action: 'discard' }),
  'patch /company/applications/:id/fields': () => ({ fields: [{ key: 'name', value: 'Someone else' }] }),
  'post /company/jd/parse': () => ({ jdText: 'Java' }),
  'post /company/applications/:id/stage': () => ({ to: 'screened', expectedStage: 'applied' }),
  'post /company/applications/:id/notes': () => ({ body: 'x' }),
  'post /company/applications/:id/email/preview': () => ({ templateKey: 'rejected' }),
  'patch /company/notes/:id': () => ({ body: 'x' }),
  'post /company/skills': () => ({ name: unique('Skill'), type: 'tool' }),
  'post /company/users': () => ({ email: `${unique('x')}@example.com`, fullName: 'Some One', role: 'hr' }),
  'patch /company/users/:id': () => ({ role: 'head_hr' }),
  'post /company/users/:id/invite': () => ({}),
  'put /company/campaigns/:id/pin': () => ({}),
  'delete /company/campaigns/:id/pin': () => ({}),
  'put /company/campaigns/:id/members': () => ({ userIds: [] }),
  'put /company/campaigns/:id/owner': () => ({ userId: victim.id }),
  'post /company/applications/:id/email': () => ({ templateKey: 'rejected' }),
  'post /company/emails/:id/resend': () => ({}),
  'post /company/emails/notices': () => ({}),
  'patch /company/skills/:id': () => ({ name: 'Someone else' }),
  'post /company/skills/:id/merge': () => ({ intoSkillId: skillOfA }),
  'post /company/tasks': () => ({ title: 'x', dueAt: new Date().toISOString() }),
  'patch /company/tasks/:id': () => ({ status: 'done' }),
  'post /company/messages': () => ({ userIds: 'all', title: 'x', body: 'x' }),
  'patch /company/settings': () => ({ smtp: null }),
  'post /company/settings/smtp/test': () => ({ to: 'x@example.com' }),
  'patch /company/email-templates/:key': () => ({ subject: 'x', body: 'x' }),
  'delete /company/email-templates/:key': () => ({}),
  'patch /platform/companies/:id': () => ({ status: 'suspended' }),
  'post /platform/applications/:id/view': () => ({ reason: 'I would like to look at this' }),
  'post /platform/skills': () => ({ name: unique('Skill'), type: 'tool' }),
  'patch /platform/skills/:id': () => ({ name: 'Someone else' }),
  'post /platform/skills/:id/merge': () => ({ intoSkillId: skillOfA }),
  'post /platform/unknown-terms/:id/resolve': () => ({ action: 'ignore' }),
  'post /platform/companies': () => ({ name: 'Other', slug: unique('s'), superAdmin: { email: `${unique('x')}@example.com`, fullName: 'Some One' } }),
};

/** What a route needs in its address when it is not about one record of a company. */
const QUERY = { '/company/search': '?q=Acme', '/company/settings/retention-preview': '?months=1' };
/** These answer about the caller's own company whatever the address says, or refuse because nothing is set up yet. */
const OWN_KEY = '/company/email-templates/:key';
const NEEDS_SETUP = { 'post /company/emails/notices': 409, 'post /company/settings/smtp/test': 400 };

let taskId, emailId, skillOfA, consentId;
let acme, victim, people, candidateA, campaign, applicationId, noteId, uploadId, itemId;
let colleague;
/** What each path parameter means, as a record owned by company A. */
const idFor = (path) => {
  if (path.startsWith('/company/users/')) return victim.id;
  if (path.startsWith('/candidate/checks/')) return candidateA.checkId;
  if (path.startsWith('/company/bulk-uploads/')) return uploadId;
  if (path.startsWith('/company/bulk-upload-items/')) return itemId;
  if (path.startsWith('/company/campaigns/')) return campaign.id;
  if (path.startsWith('/company/applications/') || path.startsWith('/candidate/applications/')) return applicationId;
  if (path.startsWith('/company/notes/')) return noteId;
  if (path.startsWith('/company/tasks/')) return taskId;
  if (path.startsWith('/company/emails/')) return emailId;
  if (path.startsWith('/company/skills/')) return skillOfA;
  if (path.startsWith('/candidate/consents/')) return consentId;
  if (path.startsWith('/platform/companies/')) return acme.id;
  if (path.startsWith('/platform/')) return applicationId;
  if (path === OWN_KEY) return 'rejected';
  throw new Error(`Add company A's record for ${path}`);
};
const rowsOfA = async () => JSON.stringify([
  await owner('companies').where({ id: acme.id }),
  await owner('company_members').where({ company_id: acme.id }).orderBy('id'),
  await owner('users').where({ id: victim.id }).select('email', 'full_name', 'status'),
  await owner('resume_parses').where({ owner_user_id: candidateA.id }).select('id', 'status', 'confirmed_at', 'updated_at'),
  await owner('candidate_checks').where({ user_id: candidateA.id }),
  await owner('consents').where({ user_id: candidateA.id }),
  ...await Promise.all(['campaigns', 'campaign_versions', 'applications', 'stage_history', 'notes', 'audit_logs', 'bulk_uploads', 'bulk_upload_items', 'campaign_members', 'campaign_pins', 'tasks', 'email_logs', 'email_templates', 'settings', 'skills', 'skill_aliases'].map((t) => owner(t).where({ company_id: acme.id }).orderBy('id'))),
]);

beforeAll(async () => {
  acme = await createCompany('Acme');
  victim = await createStaff(acme, 'hr');
  candidateA = await candidateWithResume(undefined, { fresh: true });
  const hr = await loggedIn(victim);
  campaign = await publishedCampaign(hr, { title: unique('Acme job') });
  applicationId = await applyTo(campaign, candidateA);
  consentId = (await owner('consents').where({ application_id: applicationId }).first('id')).id;
  noteId = (await hr.post(`/company/applications/${applicationId}/notes`, { body: 'Only for Acme eyes', visibility: 'shared' })).body.id;
  uploadId = (await hr.upload(`/company/campaigns/${campaign.id}/bulk-uploads`, { field: 'files', name: 'Kept by Acme.docx', bytes: docx(person(1, { email: '' })) }, { sourceNote: 'Job fair in Pune' })).body.id;
  await runJobs('bulk.item');
  itemId = (await hr.get(`/company/bulk-uploads/${uploadId}`)).body.items.items[0].id;
  taskId = (await hr.post('/company/tasks', { title: 'Call the Acme people', dueAt: new Date(Date.now() + 3_600_000).toISOString(), campaignId: campaign.id })).body.id;
  emailId = (await owner('email_logs').where({ application_id: applicationId }).first('id')).id;
  skillOfA = (await hr.post('/company/skills', { name: unique('Acme Skill'), type: 'tool' })).body.id;
  colleague = await loggedIn(await createStaff(acme, 'hr'));
  const beta = await createCompany('Beta');
  people = {
    superadmin: await loggedIn(await createStaff(beta, 'superadmin')),
    head_hr: await loggedIn(await createStaff(beta, 'head_hr')),
    hr: await loggedIn(await createStaff(beta, 'hr')),
    candidate: await loggedIn(await createCandidate()),
    nobody: browser(),
  };
});
afterEach(() => { delete process.env.REPO_DROP_COMPANY_FILTER; });

/** Company areas that are not for every member of staff. Anything else under /company is. */
const LEADS = ['superadmin', 'head_hr'];
const ONLY_FOR = {
  '/company/users': ['superadmin'], '/company/candidates': ['superadmin'], '/company/top-candidates': ['superadmin'], '/company/messages': ['superadmin'], '/company/emails/notices': ['superadmin'],
  '/company/email-templates': ['superadmin'], '/company/settings': ['superadmin'], '/company/audit-logs': ['superadmin'], '/company/skills/:id': ['superadmin'],
  '/company/team': LEADS, '/company/campaigns/:id/members': LEADS, '/company/campaigns/:id/owner': LEADS,
};
const mayUse = (who, path) => path.startsWith('/company') && (Object.entries(ONLY_FOR).find(([area]) => path.startsWith(area))?.[1] ?? ['superadmin', 'head_hr', 'hr']).includes(who);

const guarded = routes.filter((r) => /^\/(company|platform|candidate)\//.test(r.path));

describe('AC-X-1 another company or role never reaches company A', () => {
  it('finds the routes', () => expect(guarded.length).toBeGreaterThanOrEqual(5));

  for (const { method, path } of guarded) {
    for (const who of ['superadmin', 'head_hr', 'hr', 'candidate', 'nobody']) {
      it(`${who}: ${method} ${path}`, async () => {
        const makeBody = BODIES[`${method} ${path}`];
        if (method !== 'get' && !makeBody) throw new Error(`Add a valid body for ${method} ${path}`);
        const before = await rowsOfA();
        const hasParam = path.includes(':');
        const res = await people[who].send(method, (hasParam ? path.replace(/:\w+/g, idFor(path)) : path) + (QUERY[path] ?? ''), makeBody?.());

        if (who === 'nobody') expect(res.status).toBe(401);
        else if (path.startsWith('/candidate') && who === 'candidate') expect(res.status, res.text).toBeGreaterThanOrEqual(hasParam ? 404 : 200);
        else if (!mayUse(who, path)) expect(res.status).toBe(403);
        else if (NEEDS_SETUP[`${method} ${path}`]) expect(res.status).toBe(NEEDS_SETUP[`${method} ${path}`]);
        else if (hasParam && path !== OWN_KEY) expect(res.status).toBe(404);
        else expect(res.status).toBeLessThan(300);

        for (const secret of [acme.id, acme.name, victim.id, victim.email, victim.full_name, candidateA.id, candidateA.parseId, candidateA.checkId, 'rahul.verma@example.com', campaign.id, campaign.title, applicationId, noteId, uploadId, itemId, taskId, emailId, skillOfA, consentId, 'Call the Acme people', 'Kept by Acme', 'Job fair in Pune', 'Only for Acme eyes']) expect(res.text ?? '').not.toContain(secret);
        expect(await rowsOfA()).toBe(before);
      });
    }
  }

  it('the Platform Owner has no access to company routes', async () => {
    const po = await loggedIn(await createPlatformOwner());
    for (const { method, path } of guarded.filter((r) => r.path.startsWith('/company'))) {
      expect((await po.send(method, path.replace(':key', 'rejected').replace(/:\w+/g, victim.id), BODIES[`${method} ${path}`]?.())).status).toBe(403);
    }
  });
});

describe('AC-X-3 HR sees only campaigns they own or share', () => {
  for (const { method, path } of guarded.filter((r) => /^\/company\/(campaigns|applications|notes|bulk-uploads|bulk-upload-items|tasks|emails)\/:id/.test(r.path) && mayUse('hr', r.path))) {
    it(`${method} ${path}`, async () => {
      const before = await rowsOfA();
      const res = await colleague.send(method, path.replace(/:\w+/g, idFor(path)), BODIES[`${method} ${path}`]?.());
      expect(res.status).toBe(404);
      expect(await rowsOfA()).toBe(before);
    });
  }
  it('and their lists are empty', async () => {
    expect((await colleague.get('/company/campaigns')).body).toMatchObject({ items: [], total: 0 });
    expect((await colleague.get('/company/tasks')).body).toMatchObject({ items: [], total: 0 });
    expect((await colleague.get('/company/dashboard')).body).toEqual({ tiles: { activeCampaigns: 0, applicants: 0, shortlisted: 0, selected: 0 }, pinned: [], recentActivity: [] });
    expect((await colleague.get('/company/search?q=Acme')).body).toEqual({ campaigns: [], candidates: [] });
  });
});

describe('AC-X-4 a candidate never learns about ranks, counts, notes or other people', () => {
  const keysOf = (value, inEvidence = false) => (Array.isArray(value) ? value.flatMap((v) => keysOf(v, inEvidence))
    : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => [...(k === 'reason' && inEvidence ? [] : [k]), ...keysOf(v, inEvidence || k === 'evidence')]) : []);
  it('in any answer about their own things', async () => {
    const paths = guarded.filter((r) => r.method === 'get' && r.path.startsWith('/candidate')).map((r) => (r.path.includes(':') ? r.path.replace(/:\w+/g, idFor(r.path)) : r.path));
    expect(paths.length).toBeGreaterThanOrEqual(4);
    for (const path of paths) {
      // The copy of their data is a ZIP, and what it says about them is in one file of it.
      const copy = path === '/candidate/data-export' && await candidateA.client.download(path);
      const { status, body, text } = copy ? { status: copy.status, text: readZip(copy.body)['data.json'], body: JSON.parse(readZip(copy.body)['data.json']) } : await candidateA.client.get(path);
      expect(status, path).toBe(200);
      // `reason` inside a score's evidence says why a point was given. Anywhere else it would be HR's reason.
      const keys = new Set(keysOf(body));
      for (const key of ['rank', 'position', 'notes', 'reason', 'applicantCount', 'counts', 'movedBy']) expect(keys, `${key} in ${path}`).not.toContain(key);
      for (const secret of [victim.id, victim.full_name, 'Only for Acme eyes', campaign.id, acme.id]) expect(text, path).not.toContain(secret);
    }
  });
});

describe('AC-X-2 row-level security holds without the company filter', () => {
  it('the switch really removes the filter', () => {
    const sql = () => inCompany(knex('company_members'), { companyId: acme.id }).toString();
    expect(sql()).toContain(acme.id);
    process.env.REPO_DROP_COMPANY_FILTER = '1';
    expect(sql()).not.toContain(acme.id);
  });

  it('lists only own users and cannot change others', async () => {
    process.env.REPO_DROP_COMPANY_FILTER = '1';
    const list = await people.superadmin.get('/company/users');
    expect(list.status).toBe(200);
    expect(list.body.length).toBeGreaterThan(0);
    expect(list.text).not.toContain(victim.id);
    const before = await rowsOfA();
    expect((await people.superadmin.patch(`/company/users/${victim.id}`, { role: 'head_hr' })).status).toBe(404);
    expect(await rowsOfA()).toBe(before);
  });

  it('hides tasks, dashboards, candidates, settings and the audit log', async () => {
    process.env.REPO_DROP_COMPANY_FILTER = '1';
    for (const path of ['/company/tasks', '/company/dashboard', '/company/dashboard?view=company', '/company/team', '/company/candidates', '/company/top-candidates', '/company/search?q=Acme', '/company/settings', '/company/email-templates', '/company/audit-logs']) {
      const { status, text } = await people.superadmin.get(path);
      expect(status, path).toBe(200);
      for (const secret of [acme.id, victim.id, victim.full_name, campaign.id, campaign.title, applicationId, taskId, 'Call the Acme people']) expect(text, path).not.toContain(secret);
    }
  });

  it('hides campaigns, applications and notes', async () => {
    process.env.REPO_DROP_COMPANY_FILTER = '1';
    for (const who of ['superadmin', 'hr']) {
      const list = await people[who].get(`/company/campaigns?q=${campaign.title}`);
      expect(list.body.total).toBe(0);
      for (const path of [`/company/campaigns/${campaign.id}`, `/company/campaigns/${campaign.id}/applications`, `/company/applications/${applicationId}`, `/company/applications/${applicationId}/notes`, `/company/campaigns/${campaign.id}/needs-attention`, `/company/bulk-uploads/${uploadId}`, `/company/bulk-upload-items/${itemId}`]) expect((await people[who].get(path)).status, path).toBe(404);
    }
  });
});

describe('the app database role', () => {
  it('every table has forced row-level security', async () => {
    const { rows } = await owner.raw(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
      and not (relrowsecurity and relforcerowsecurity) and relname not like 'knex_%'`);
    expect(rows).toEqual([]);
  });

  it('sees nothing when no one is set', async () => {
    for (const table of ['companies', 'company_members', 'candidate_profiles', 'consents', 'audit_logs', 'email_logs', 'notifications', 'deletion_requests', 'resumes', 'resume_parses', 'parsed_fields', 'resume_experiences', 'resume_educations', 'resume_skills', 'candidate_checks', 'scores', 'score_parts', 'score_evidence', 'unknown_terms',
      'campaigns', 'campaign_versions', 'campaign_skills', 'campaign_members', 'campaign_pins', 'company_candidates', 'applications', 'stage_history', 'notes', 'bulk_uploads', 'bulk_upload_items', 'tasks']) {
      expect(await withTenant({}, (trx) => trx(table).select('id')), table).toEqual([]);
    }
    expect(await withTenant({}, (trx) => trx('users').select('id'))).toEqual([]);
  });

  it('AC-SA-07-2 cannot change the audit log, read credentials or promote anyone', async () => {
    const ctx = { role: 'superadmin', companyId: acme.id, userId: victim.id };
    const refused = [
      (trx) => trx('audit_logs').update({ action: 'x' }),
      (trx) => trx('audit_logs').del(),
      (trx) => trx('users').select('password_hash'),
      (trx) => trx('users').update({ is_platform_owner: true }),
      (trx) => trx('sessions').select('id'),
      (trx) => trx('user_tokens').select('id'),
      (trx) => trx.raw(`select auth.consume_token('x', 'invite')`),
      (trx) => trx.raw('set role ats_definer'),
    ];
    for (const query of refused) await expect(withTenant(ctx, query)).rejects.toMatchObject({ code: '42501' });
  });

  it('forgets who was asking when the transaction ends', async () => {
    await withTenant({ role: 'platform_owner' }, (trx) => trx('companies').first('id'));
    expect((await knex('companies').select('id'))).toEqual([]);
  });
});
