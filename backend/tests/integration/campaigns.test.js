import { beforeAll, describe, expect, it } from 'vitest';
import { applyBody, applyTo, audits, browser, candidateWithResume, createCompany, createStaff, day, loggedIn, owner, publishedCampaign, runJobs, skillId, unique, wants } from '../helpers/api.js';

const JD = `Node.js Developer

Requirements:
- 3+ years of experience
- Node.js, Express, REST API, PostgreSQL and Git

Nice to have:
- Docker, AWS`;

let acme, asha, ashaUser, rahul;
beforeAll(async () => {
  acme = await createCompany('Acme');
  ashaUser = await createStaff(acme, 'hr', { full_name: 'Asha Rao' });
  asha = await loggedIn(ashaUser);
  rahul = await candidateWithResume();
});
const draft = (fields) => asha.post('/company/campaigns', { title: 'Node.js Developer', ...fields });

describe('HR-01 create a campaign', () => {
  it('AC-HR-01-1 suggests skills and years from a job description', async () => {
    const { body } = await asha.post('/company/jd/parse', { jdText: JD });
    const named = (importance) => body.skills.filter((s) => s.importance === importance).map((s) => s.name).sort();
    expect(named('required')).toEqual(['Express', 'Git', 'Node.js', 'PostgreSQL', 'REST API']);
    expect(named('preferred')).toEqual(['AWS', 'Docker']);
    expect(body).toMatchObject({ minMonths: 36, maxMonths: null, isFresherJob: false, problem: null });
  });

  it('AC-HR-01-8 starts with the company defaults', async () => {
    const { status, body } = await draft();
    expect(status).toBe(201);
    expect(body).toMatchObject({ status: 'draft', ctcMode: 'optional', noticePeriodMode: 'required', visibility: 'public', applyUrl: null, owner: { name: 'Asha Rao' },
      currentVersion: { versionNo: 1, weights: { hard_skills: 40, job_title: 15, experience: 15, education: 10, soft_skills: 10, keywords: 10 } } });
  });

  it('AC-HR-01-3 adds an unknown skill for this company only', async () => {
    const name = unique('Zoho Recruit');
    const before = await owner('companies').where({ id: acme.id }).first('skill_version');
    const { status, body } = await asha.post('/company/skills', { name, type: 'tool' });
    expect(status).toBe(201);
    expect(body).toMatchObject({ name, type: 'tool', scope: 'company' });
    expect((await owner('companies').where({ id: acme.id }).first('skill_version')).skill_version).toBe(before.skill_version + 1);
    expect((await asha.get(`/company/skills?q=${encodeURIComponent(name)}`)).body.items).toHaveLength(1);
    const beta = await loggedIn(await createStaff(await createCompany('Beta'), 'hr'));
    expect((await beta.get(`/company/skills?q=${encodeURIComponent(name)}`)).body.items).toHaveLength(0);
  });

  it('finds a skill by another name and does not add it twice', async () => {
    expect((await asha.get('/company/skills?q=nodejs')).body.items[0].name).toBe('Node.js');
    expect((await asha.post('/company/skills', { name: 'NodeJS', type: 'hard' })).body).toMatchObject({ name: 'Node.js', scope: 'shared' });
  });

  it('AC-HR-01-5 and 01-7 refuses rules that make no sense', async () => {
    const weights = { hard_skills: 0, job_title: 25, experience: 25, education: 20, soft_skills: 20, keywords: 10 };
    expect((await draft({ weights })).body.error.fields['weights.hard_skills']).toBe('Must be more than 0.');
    expect((await draft({ weights: { ...weights, hard_skills: 5, job_title: 15 } })).body.error.fields.weights).toBe('Weights must total 100.');
    expect((await draft({ minMonths: 36, maxMonths: 24 })).body.error.fields).toHaveProperty('maxMonths');
    expect((await draft({ startDate: day(5), endDate: day(1) })).body.error.fields).toHaveProperty('endDate');
  });

  it('AC-HR-01-6 a draft may be incomplete, a published campaign may not', async () => {
    const { body } = await draft({ skills: await wants([], ['Docker']) });
    const refused = await asha.post(`/company/campaigns/${body.id}/publish`);
    expect(refused.status).toBe(400);
    expect(Object.keys(refused.body.error.fields).sort()).toEqual(['jdText', 'skills']);
  });

  it('the database refuses bad weights and changes to a used version on its own', async () => {
    const c = await publishedCampaign(asha);
    const [version] = await owner('campaign_versions').where({ campaign_id: c.id });
    const { id, ...copy } = version;
    const json = { degree_rule: '{}', keywords: '[]' };
    await expect(owner('campaign_versions').insert({ ...copy, ...json, version_no: 9, weights: '{"hard_skills":100}' })).rejects.toMatchObject({ code: '23514' });
    await owner('campaign_versions').where({ id }).update({ first_used_at: new Date() });
    await expect(owner('campaign_versions').where({ id }).update({ min_months: 1 })).rejects.toMatchObject({ code: '42501' });
  });
});

describe('HR-02 the apply link', () => {
  it('AC-HR-02-1 and CA-01 a published job is public, with an unguessable link', async () => {
    const title = unique('Backend Engineer');
    const c = await publishedCampaign(asha, { title });
    expect(Buffer.from(c.slug, 'base64url').length * 8).toBeGreaterThanOrEqual(96);
    const visitor = browser();
    const { body: list } = await visitor.get(`/public/campaigns?q=${title}`);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ slug: c.slug, title, companyName: acme.name, location: 'Pune', skills: ['Git', 'Node.js', 'PostgreSQL', 'Docker'] });
    expect((await visitor.get(`/public/campaigns?q=${title}&maxExp=12`)).body.items).toHaveLength(0);
    const { body: job, headers } = await visitor.get(`/public/campaigns/${c.slug}`);
    expect(job).toMatchObject({ applyState: 'open', linkOnly: false, skills: { required: ['Git', 'Node.js', 'PostgreSQL'], preferred: ['Docker'] }, noticeVersion: '2026-12-v1' });
    expect(headers).not.toHaveProperty('x-robots-tag');
    expect(JSON.stringify([list, job])).not.toContain(c.id);
  });

  it('AC-HR-02-2 a link-only job is not listed and tells search engines to stay away', async () => {
    const title = unique('Quiet');
    const c = await publishedCampaign(asha, { title, visibility: 'link_only' });
    expect((await browser().get(`/public/campaigns?q=${title}`)).body.total).toBe(0);
    expect((await browser().get(`/public/campaigns/${c.slug}`)).headers['x-robots-tag']).toBe('noindex');
  });

  it('a draft has no public page', async () => {
    const { body } = await draft();
    expect((await owner('campaigns').where({ id: body.id }).first('apply_slug')).apply_slug).toBeNull();
    expect((await browser().get('/public/campaigns/AAAAAAAAAAAAAAAAAAAAAA')).status).toBe(404);
  });

  it('AC-HR-02-3 before the start date nobody can apply', async () => {
    const c = await publishedCampaign(asha, { startDate: day(1) });
    expect((await browser().get(`/public/campaigns/${c.slug}`)).body).toMatchObject({ applyState: 'not_started', startDate: day(1) });
    const { body } = await rahul.client.post('/candidate/applications', applyBody(c));
    expect(body.error).toMatchObject({ code: 'CAMPAIGN_CLOSED', details: { opensOn: day(1) } });
  });

  it('AC-HR-02-4 the last day ends at midnight in the company time zone', async () => {
    const { rows: [t] } = await owner.raw(`select app.closes_at('2027-01-15', 'Asia/Kolkata') = '2027-01-15 23:59:59+05:30'::timestamptz + interval '1 second' as exact`);
    expect(t.exact).toBe(true);
    const c = await publishedCampaign(asha, { endDate: day(0) });
    expect((await browser().get(`/public/campaigns/${c.slug}`)).body.applyState).toBe('open');
    await owner('campaigns').where({ id: c.id }).update({ end_date: day(-1) });
    expect((await browser().get(`/public/campaigns/${c.slug}`)).body.applyState).toBe('closed');
    expect((await rahul.client.post('/candidate/applications', applyBody(c))).body.error.code).toBe('CAMPAIGN_CLOSED');

    const { handlers } = await import('#src/jobs/index.js');
    await handlers['campaign.close'].run();
    expect((await asha.get(`/company/campaigns/${c.id}`)).body.status).toBe('closed');
    expect(await audits({ entity_id: c.id, action: 'campaign.closed' })).toHaveLength(1);

    // AC-HR-02-5
    expect((await asha.patch(`/company/campaigns/${c.id}`, { endDate: day(3) })).body.campaign.status).toBe('active');
    expect((await browser().get(`/public/campaigns/${c.slug}`)).body.applyState).toBe('open');
  });

  it('AC-HR-02-6 a suspended company takes no applications', async () => {
    const other = await createCompany('Paused');
    const hr = await loggedIn(await createStaff(other, 'hr'));
    const title = unique('Paused');
    const c = await publishedCampaign(hr, { title });
    await owner('companies').where({ id: other.id }).update({ status: 'suspended' });
    expect((await browser().get(`/public/campaigns?q=${title}`)).body.total).toBe(0);
    expect((await browser().get(`/public/campaigns/${c.slug}`)).body.applyState).toBe('closed');
    expect((await rahul.client.post('/candidate/applications', applyBody(c))).body.error.code).toBe('CAMPAIGN_CLOSED');
  });
});

describe('HR-03 edit a live campaign', () => {
  it('AC-HR-03-1 to 03-4 only rules make a new version, and old scores stay until re-scored', async () => {
    const c = await publishedCampaign(asha);
    const id = await applyTo(c, await candidateWithResume());
    const path = `/company/campaigns/${c.id}`;
    const list = async (query = '') => (await asha.get(`${path}/applications${query}`)).body;
    const [first] = (await list()).items;

    const renamed = await asha.patch(path, { title: 'Senior Node.js Developer', openings: 3, jdText: 'New words.' });
    expect(renamed.body).toMatchObject({ newVersion: false, scoredApplications: 0, campaign: { title: 'Senior Node.js Developer', openings: 3, currentVersion: { versionNo: 1 } } });
    expect(await list()).toMatchObject({ olderRulesCount: 0 });

    const changed = await asha.patch(path, { skills: await wants(['Node.js', 'PostgreSQL', 'Git', 'Kubernetes']) });
    expect(changed.body).toMatchObject({ newVersion: true, scoredApplications: 1, campaign: { hasOlderScores: true, currentVersion: { versionNo: 2 } } });
    expect(await list()).toMatchObject({ olderRulesCount: 1, items: [{ olderRules: true, jdMatch: first.jdMatch }] });
    expect((await list('?older=1')).total).toBe(1);

    expect((await asha.post(`${path}/rescore`)).body).toEqual({ queued: 1 });
    await asha.post(`${path}/rescore`); // pressing twice queues the work once
    expect(await runJobs('application.score')).toBe(1);
    const after = await list();
    expect(after).toMatchObject({ olderRulesCount: 0, items: [{ olderRules: false }] });
    expect(after.items[0].missingRequired.map((s) => s.name)).toContain('Kubernetes');
    const scores = await owner('scores').where({ application_id: id, type: 'jd_match' }).orderBy('created_at');
    expect(scores.map((s) => s.is_current)).toEqual([false, true]);
    expect(scores[0].campaign_version_id).not.toBe(scores[1].campaign_version_id);
  });

  it('scoring again with nothing changed saves nothing', async () => {
    const c = await publishedCampaign(asha);
    const id = await applyTo(c, await candidateWithResume());
    await asha.post(`/company/campaigns/${c.id}/rescore`);
    await runJobs('application.score');
    expect(await owner('scores').where({ application_id: id })).toHaveLength(2);
    expect(await owner('campaign_versions').where({ campaign_id: c.id }).whereNotNull('first_used_at')).toHaveLength(1);
  });

  it('AC-HR-03-5 a new company skill marks this company only, and then counts', async () => {
    const other = await createCompany('Gamma');
    const hr = await loggedIn(await createStaff(other, 'hr'));
    const [mine, theirs] = [await publishedCampaign(asha), await publishedCampaign(hr)];
    const person = await candidateWithResume();
    await applyTo(mine, person);
    await applyTo(theirs, person);
    // "Payments" is in the resume but in nobody's list, so only a company skill can find it.
    const { body: skill } = await hr.post('/company/skills', { name: 'Payments', type: 'tool' });
    expect(skill.scope).toBe('company');
    expect((await hr.get(`/company/campaigns/${theirs.id}`)).body.hasOlderScores).toBe(true);
    expect((await asha.get(`/company/campaigns/${mine.id}`)).body.hasOlderScores).toBe(false);
    await hr.post(`/company/campaigns/${theirs.id}/rescore`);
    await runJobs('application.score');
    expect((await hr.get(`/company/campaigns/${theirs.id}`)).body.hasOlderScores).toBe(false);
  });

  it('a draft keeps one version however often it is saved', async () => {
    const { body } = await draft();
    for (const minMonths of [12, 24]) expect((await asha.patch(`/company/campaigns/${body.id}`, { minMonths })).body.newVersion).toBe(false);
    expect((await asha.get(`/company/campaigns/${body.id}`)).body).toMatchObject({ versions: [{ versionNo: 1 }], currentVersion: { minMonths: 24 } });
  });
});

it('SA-02 shows how many campaigns someone runs', async () => {
  const admin = await loggedIn(await createStaff(acme, 'superadmin'));
  const user = await createStaff(acme, 'hr');
  const c = await publishedCampaign(await loggedIn(user), { title: 'Accountant' });
  expect((await admin.get('/company/users')).body.find((u) => u.id === user.id).activeCampaigns).toBe(1);
  expect((await admin.patch(`/company/users/${user.id}`, { status: 'deactivated' })).body.campaignsToReassign).toEqual([{ id: c.id, title: 'Accountant' }]);
  expect(await skillId('Git')).toBeTruthy();
});
