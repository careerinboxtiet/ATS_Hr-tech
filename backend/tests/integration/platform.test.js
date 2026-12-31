import { beforeAll, describe, expect, it } from 'vitest';
import * as skills from '#src/modules/skills/service.js';
import { applyTo, audits, browser, candidateWithResume, createCompany, createPlatformOwner, createStaff, day, logIn, loggedIn, owner, publishedCampaign, skillId, unique } from '../helpers/api.js';

let pooja, po, company, other, hr, hrClient, admin, rahul, campaign, applicationId;
beforeAll(async () => {
  pooja = await createPlatformOwner();
  po = await loggedIn(pooja);
  [company, other] = [await createCompany('Watched'), await createCompany('Other')];
  hr = await createStaff(company, 'hr');
  hrClient = await loggedIn(hr);
  admin = await loggedIn(await createStaff(company, 'superadmin'));
  rahul = await candidateWithResume();
  campaign = await publishedCampaign(hrClient, { title: unique('Watched job') });
  applicationId = await applyTo(campaign, rahul);
});
const PERSONAL = ['Rahul', 'rahul.verma@example.com', '98201'];

describe('companies', () => {
  it('AC-PO-01-2 suspending logs the staff out, closes the jobs and can be undone', async () => {
    const paused = await createCompany('Paused');
    const [boss, clerk] = [await createStaff(paused, 'superadmin'), await createStaff(paused, 'hr')];
    const clerkClient = await loggedIn(clerk);
    const job = await publishedCampaign(clerkClient);
    expect((await po.patch(`/platform/companies/${paused.id}`, { status: 'suspended' })).body).toMatchObject({ id: paused.id, status: 'suspended' });
    expect((await clerkClient.get('/me')).status).toBe(401);
    expect((await logIn(boss)).body.error.code).toBe('COMPANY_SUSPENDED');
    expect((await browser().get(`/public/campaigns/${job.slug}`)).body).not.toMatchObject({ isOpen: true });
    await po.patch(`/platform/companies/${paused.id}`, { status: 'active' });
    expect((await logIn(boss)).status).toBe(200);
    expect((await audits({ company_id: paused.id, entity_type: 'company' })).map((a) => a.action)).toEqual(['company.suspended', 'company.reactivated']);
  });
  it('changes the name and time zone, and never the short name', async () => {
    const res = await po.patch(`/platform/companies/${other.id}`, { name: 'Renamed Ltd', timezone: 'Asia/Dubai' });
    expect(res.body).toMatchObject({ name: 'Renamed Ltd', timezone: 'Asia/Dubai', slug: other.slug });
    expect((await po.patch(`/platform/companies/${other.id}`, { slug: 'new' })).status).toBe(400);
    expect((await po.patch(`/platform/companies/${other.id}`, { timezone: 'Mars/Base' })).body.error.fields).toHaveProperty('timezone');
    expect((await po.patch(`/platform/companies/${pooja.id}`, { name: 'Nobody' })).status).toBe(404);
  });
});

describe('campaigns, applicants and activity', () => {
  it('AC-PO-02-1 lists every company, and no names of candidates', async () => {
    const list = await po.get(`/platform/campaigns?companyId=${company.id}`);
    expect(list.body.items).toEqual([expect.objectContaining({ id: campaign.id, company: { id: company.id, name: company.name }, owner: hr.full_name, counts: { applicants: 1, shortlisted: 0, selected: 0 } })]);
    expect((await po.get(`/platform/campaigns?q=${campaign.title}&status=closed`)).body.total).toBe(0);
    const people = await po.get(`/platform/campaigns/${campaign.id}/applications`);
    expect(people.body.items).toEqual([{ id: applicationId, submittedAt: expect.any(String), stage: 'applied', source: 'link', jdMatch: expect.any(Number) }]);
    for (const text of PERSONAL) expect(list.text + people.text).not.toContain(text);
    expect((await po.get(`/platform/campaigns/${company.id}/applications`)).status).toBe(404);
  });
  it('counts what happened, by company and by day', async () => {
    const now = await po.get(`/platform/activity?from=${day(0)}&to=${day(0)}`);
    expect(now.body.byCompany.find((c) => c.id === company.id)).toMatchObject({ campaignsCreated: 1, applicants: 1, stageMoves: 0 });
    expect(now.body.totals.applicants).toBe(now.body.byCompany.reduce((n, c) => n + c.applicants, 0));
    const before = await po.get(`/platform/activity?to=${day(-1)}`);
    expect(before.body.byCompany.find((c) => c.id === company.id)).toMatchObject({ campaignsCreated: 0, applicants: 0 });
  });
});

describe('AC-PO-02-2 opening one candidate', () => {
  const view = (reason) => po.post(`/platform/applications/${applicationId}/view`, reason === undefined ? {} : { reason });
  it('needs a reason, and nothing is logged without one', async () => {
    for (const reason of [undefined, 'because', '          ']) expect((await view(reason)).body.error.code).toBe('REASON_REQUIRED');
    expect(await audits({ action: 'po.application_viewed', entity_id: applicationId })).toEqual([]);
  });
  it('shows the candidate as the company sees them, and the company sees the visit', async () => {
    const reason = 'Asked by the company about a wrong score';
    const res = await view(reason);
    const theirs = (await hrClient.get(`/company/applications/${applicationId}`)).body;
    expect(res.status).toBe(200);
    expect(res.body).toEqual(theirs);
    expect(res.body.candidate.name).toBe('Rahul Verma');
    const [entry] = await audits({ action: 'po.application_viewed', entity_id: applicationId });
    expect(entry).toMatchObject({ company_id: company.id, actor_id: pooja.id, reason });
    const seen = (await admin.get('/company/audit-logs?action=po.application_viewed')).body.items[0];
    expect(seen).toMatchObject({ reason, actor: { role: 'platform_owner' } });
  });
  it('and gives nothing else', async () => {
    for (const path of ['', '/resume', '/history', '/notes']) expect((await po.get(`/company/applications/${applicationId}${path}`)).status).toBe(403);
    expect((await po.post(`/platform/applications/${company.id}/view`, { reason: 'There is no such person' })).status).toBe(404);
  });
});

describe('AC-PO-03 the shared skills list', () => {
  const add = (fields) => po.post('/platform/skills', { name: unique('Shared Skill'), type: 'tool', ...fields });
  it('AC-PO-03-1 a new alias counts for every company at once', async () => {
    const alias = unique('PostgreSQL Alias');
    const { body: skill } = await add({});
    const seen = async () => (await hrClient.get(`/company/skills?q=${alias}`)).body.items.map((s) => s.name);
    expect(await seen()).toEqual([]);
    expect((await po.patch(`/platform/skills/${skill.id}`, { aliases: [alias] })).body).toMatchObject({ scope: 'shared', aliases: [alias.toLowerCase()].map(() => expect.any(String)) });
    expect(await seen()).toEqual([skill.name]);
    expect((await hrClient.post('/company/jd/parse', { jdText: `Requirements: ${alias}` })).body.skills.map((s) => s.skillId)).toContain(skill.id);
  });
  it('never touches or shows the skills of a company', async () => {
    const own = (await admin.post('/company/skills', { name: unique('Private Skill'), type: 'tool' })).body;
    expect((await po.get(`/platform/skills?q=${own.name}`)).body.total).toBe(0);
    expect((await po.patch(`/platform/skills/${own.id}`, { name: 'Mine now' })).status).toBe(404);
    // What the Platform Owner does must not leave another company's words in anyone's list.
    expect(JSON.stringify(await (await hrClient.post('/company/jd/parse', { jdText: `Requirements: ${own.name}` })).body.skills)).toContain(own.id);
    const outsider = await loggedIn(await createStaff(other, 'hr'));
    expect(JSON.stringify((await outsider.post('/company/jd/parse', { jdText: `Requirements: ${own.name}` })).body.skills)).not.toContain(own.id);
  });
  it('says which skills one skill proves', async () => {
    const [node, { body: skill }] = [await skillId('Node.js'), await add({})];
    const implies = async (relatedSkillId) => po.patch(`/platform/skills/${skill.id}`, { relations: [{ relatedSkillId, relation: 'implies' }] });
    expect((await implies(node)).body.implies).toEqual([{ id: node, name: 'Node.js' }]);
    expect((await implies(skill.id)).body.error.fields).toHaveProperty('relations');
    expect((await po.patch(`/platform/skills/${skill.id}`, { relations: [] })).body.implies).toEqual([]);
  });
  it('merges, and what companies had follows', async () => {
    const [{ body: from }, { body: into }] = [await add({}), await add({})];
    const mine = unique('company word');
    await owner('skill_aliases').insert({ company_id: company.id, skill_id: from.id, alias: mine, normalized_alias: mine });
    await publishedCampaign(hrClient, { skills: [{ skillId: from.id, importance: 'required' }] });
    expect((await po.get(`/platform/skills/${from.id}/usage`)).body).toEqual({ companies: 1, campaigns: 1 });
    expect((await po.post(`/platform/skills/${from.id}/merge`, { intoSkillId: into.id })).body.aliases).toHaveLength(1);
    expect((await owner('skill_aliases').where({ normalized_alias: mine }).first('skill_id')).skill_id).toBe(into.id);
    expect((await po.get(`/platform/skills/${into.id}/usage`)).body).toEqual({ companies: 1, campaigns: 1 });
    expect((await po.get(`/platform/skills?q=${from.name}`)).body.items.map((s) => s.id)).toEqual([into.id]);
  });
});

describe('AC-PO-03-2 words we did not know', () => {
  const met = async (term) => { await skills.recordUnknownTerms(company.id, [term]); await skills.recordUnknownTerms(other.id, [term]); return (await find(term)); };
  const find = async (term, status = 'new') => { for (let page = 1; ; page++) { const { items } = (await po.get(`/platform/unknown-terms?status=${status}&pageSize=100&page=${page}`)).body; const hit = items.find((t) => t.term === term); if (hit || !items.length) return hit; } };
  it('are one row for all companies, and become a skill, an alias or nothing', async () => {
    const [one, two, three] = [unique('zork'), unique('blip'), unique('fnord')];
    const zork = await met(one);
    expect(zork).toMatchObject({ companies: 2, status: 'new' });
    const added = await po.post(`/platform/unknown-terms/${zork.id}/resolve`, { action: 'add_skill', type: 'tool', name: `Tool ${one}` });
    expect(added.body).toMatchObject({ status: 'added', skill: { name: `Tool ${one}`, scope: 'shared', aliases: [one] } });
    expect(await find(one)).toBeUndefined();
    expect((await po.post(`/platform/unknown-terms/${zork.id}/resolve`, { action: 'ignore' })).body.error.code).toBe('ALREADY_HANDLED');
    expect((await po.post(`/platform/unknown-terms/${(await met(two)).id}/resolve`, { action: 'add_alias', skillId: added.body.skill.id })).body.skill.aliases).toEqual(expect.arrayContaining([one, two]));
    expect((await po.post(`/platform/unknown-terms/${(await met(three)).id}/resolve`, { action: 'ignore' })).body).toMatchObject({ status: 'ignored', skill: null });
    expect((await owner('unknown_terms').whereIn('term', [one, two, three]).where({ status: 'new' }))).toEqual([]);
  });
});

it('AC-PO-04-1 the audit log covers every company', async () => {
  const all = (await po.get('/platform/audit-logs?action=po.application_viewed')).body;
  expect(all.items[0]).toMatchObject({ company: { id: company.id, name: company.name }, actor: { name: 'Owner' } });
  const ids = (await po.get(`/platform/audit-logs?companyId=${company.id}&from=${day(0)}`)).body.items.map((l) => l.company.id);
  expect(new Set(ids)).toEqual(new Set([company.id]));
  expect((await po.get(`/platform/audit-logs?to=${day(-1)}&companyId=${company.id}`)).body.total).toBe(0);
});
