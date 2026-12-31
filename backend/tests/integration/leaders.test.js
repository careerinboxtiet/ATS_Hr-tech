import { beforeAll, describe, expect, it } from 'vitest';
import { applyTo, audits, browser, candidateWithResume, createCompany, createStaff, day, emailsTo, loggedIn, owner, publishedCampaign, skillId, unique } from '../helpers/api.js';
import { readZip } from '../helpers/files.js';

let company, asha, ravi, meera, sanjay, people, node, sales, java, ids;
beforeAll(async () => {
  company = await createCompany('Lead');
  [asha, ravi, meera, sanjay] = [await createStaff(company, 'hr', { full_name: 'Asha Rao' }), await createStaff(company, 'hr', { full_name: 'Ravi Kumar' }), await createStaff(company, 'head_hr', { full_name: 'Meera Shah' }), await createStaff(company, 'superadmin', { full_name: 'Sanjay Gupta' })];
  people = { asha: await loggedIn(asha), ravi: await loggedIn(ravi), meera: await loggedIn(meera), sanjay: await loggedIn(sanjay) };
  node = await publishedCampaign(people.asha);
  java = await publishedCampaign(people.asha, { title: 'Java Developer' });
  sales = await publishedCampaign(people.ravi, { title: 'Sales Executive' });
  await people.ravi.post('/company/campaigns', { title: 'A draft' });
  const [one, two, three] = [await candidateWithResume(), await candidateWithResume('36-divya-right.pdf'), await candidateWithResume('03-farah-right.pdf')];
  ids = [await applyTo(node, one), await applyTo(node, two), await applyTo(java, three), await applyTo(sales, one)];
  await people.asha.post(`/company/applications/${ids[1]}/stage`, { to: 'shortlisted', expectedStage: 'applied' });
  await one.client.post(`/candidate/applications/${ids[3]}/withdraw`, { confirm: true });
  // Applied and created long before the range used below.
  await owner('applications').where({ id: ids[2] }).update({ submitted_at: '2026-01-10T06:00:00Z' });
  await owner('campaigns').where({ id: java.id }).update({ created_at: '2026-01-05T06:00:00Z' });
});
const totalOf = async (path) => (await people.sanjay.get(path)).body.total;

describe('dashboards', () => {
  it('AC-HR-13-1 counts only the campaigns this person can see', async () => {
    expect((await people.asha.get('/company/dashboard')).body.tiles).toEqual({ activeCampaigns: 2, applicants: 3, shortlisted: 1, selected: 0 });
    expect((await people.ravi.get('/company/dashboard')).body.tiles).toEqual({ activeCampaigns: 1, applicants: 0, shortlisted: 0, selected: 0 });
    expect((await people.meera.get('/company/dashboard')).body.tiles.activeCampaigns).toBe(3);
    const text = (await people.asha.get('/company/dashboard')).body.recentActivity.map((a) => a.text);
    expect(text).toHaveLength(4);
    expect(text[0]).toMatch(/^Asha Rao moved .+ to Shortlisted$/);
    expect(text.at(-1)).toMatch(/applied for Java Developer$/);
    expect((await people.ravi.get('/company/dashboard')).body.recentActivity[0].text).toMatch(/withdrew from Sales Executive$/);
    expect((await people.asha.get('/company/dashboard?view=company')).status).toBe(403);
  });

  it('AC-HR-13-2 a pin is personal and can be taken off', async () => {
    expect((await people.meera.put(`/company/campaigns/${node.id}/pin`)).status).toBe(204);
    expect((await people.meera.put(`/company/campaigns/${node.id}/pin`)).status).toBe(204);
    expect((await people.meera.get('/company/dashboard')).body.pinned.map((c) => c.id)).toEqual([node.id]);
    expect((await people.asha.get('/company/dashboard')).body.pinned).toEqual([]);
    await people.meera.send('delete', `/company/campaigns/${node.id}/pin`, {});
    expect((await people.meera.get('/company/dashboard')).body.pinned).toEqual([]);
  });

  it('AC-SA-01-1, AC-SA-01-2 every number equals the list it opens, for all time and for a range', async () => {
    for (const range of ['', `&from=${day(-5)}&to=${day(0)}`, '&from=2026-01-01&to=2026-01-31', '&to=2026-01-09']) {
      const { totals, byCampaign, byHr } = (await people.sanjay.get(`/company/dashboard?view=company${range}`)).body;
      expect(totals.campaigns, range).toBe(await totalOf(`/company/campaigns?pageSize=1${range}`));
      for (const status of ['active', 'closed']) expect(totals[status]).toBe(await totalOf(`/company/campaigns?status=${status}${range}`));
      expect(totals.applicants).toBe(await totalOf(`/company/candidates?pageSize=1${range}`));
      const counts = { unreviewed: 'applied', shortlisted: 'shortlisted', selected: 'selected', rejected: 'rejected' };
      for (const [key, stage] of Object.entries(counts)) expect(totals[key]).toBe(await totalOf(`/company/candidates?stage=${stage}${range}`));
      for (const c of byCampaign) expect(c.applicants, c.title).toBe(await totalOf(`/company/candidates?campaign=${c.id}${range}`));
      for (const h of byHr) {
        expect(h.applicants).toBe(await totalOf(`/company/candidates?owner=${h.user.id}${range}`));
        expect(h.campaigns).toBe(await totalOf(`/company/campaigns?owner=${h.user.id}${range}`));
      }
    }
    const all = (await people.sanjay.get('/company/dashboard?view=company')).body;
    expect(all.totals).toEqual({ campaigns: 4, active: 3, closed: 0, applicants: 3, unreviewed: 2, shortlisted: 1, selected: 0, rejected: 0 });
    expect(all.byHr.map((h) => [h.user.name, h.campaigns, h.applicants])).toEqual([['Asha Rao', 2, 3], ['Ravi Kumar', 2, 0]]);
    expect((await people.sanjay.get('/company/dashboard?view=company&from=2026-01-01&to=2026-01-31')).body.totals).toMatchObject({ campaigns: 1, applicants: 1 });
  });
});

describe('candidates of the whole company', () => {
  it('AC-SA-02-1, AC-SA-02-2 names the job beside each score and who moved the person last', async () => {
    const all = (await people.sanjay.get('/company/candidates')).body.items;
    expect(all).toHaveLength(3);
    expect(all.find((a) => a.id === ids[1])).toMatchObject({ jobTitle: 'Node.js Developer', campaignId: node.id, lastMovedBy: 'Asha Rao', stage: 'shortlisted' });
    expect(all.find((a) => a.id === ids[0]).lastMovedBy).toBeNull();
    const top = (await people.sanjay.get('/company/top-candidates?limit=2')).body;
    expect(top).toHaveLength(2);
    expect(top[0].jdMatch).toBeGreaterThanOrEqual(top[1].jdMatch);
    for (const row of top) { expect(row.jobTitle).toBeTruthy(); expect(row).not.toHaveProperty('rank'); }
  });

  it('search finds campaigns and candidates the person can see', async () => {
    const { full_name: name } = await owner('company_candidates as cc').join('applications as a', 'a.company_candidate_id', 'cc.id').where('a.id', ids[1]).first('cc.full_name');
    const found = (await people.asha.get(`/company/search?q=${encodeURIComponent(name.slice(0, 5))}`)).body;
    expect(found.candidates).toContainEqual({ applicationId: ids[1], name, jobTitle: 'Node.js Developer' });
    expect((await people.ravi.get(`/company/search?q=${encodeURIComponent(name.slice(0, 5))}`)).body.candidates).toEqual([]);
    expect((await people.asha.get('/company/search?q=develop')).body.campaigns.map((c) => c.title)).toEqual(['Java Developer', 'Node.js Developer']);
    expect((await people.asha.get('/company/search?q=%25%25')).body).toEqual({ campaigns: [], candidates: [] });
    expect((await people.asha.get('/company/search?q=a')).status).toBe(400);
  });
});

describe('team', () => {
  it('AC-HH-01-1 shows workload, by name, without any ranking', async () => {
    await people.ravi.post('/company/tasks', { title: 'Late', dueAt: new Date(Date.now() - 1000).toISOString() });
    const { body } = await people.meera.get('/company/team');
    expect(body).toEqual([
      { user: { id: asha.id, name: 'Asha Rao', role: 'hr' }, activeCampaigns: 2, unreviewed: 2, pendingTasks: 0, overdueTasks: 0 },
      { user: { id: meera.id, name: 'Meera Shah', role: 'head_hr' }, activeCampaigns: 0, unreviewed: 0, pendingTasks: 0, overdueTasks: 0 },
      { user: { id: ravi.id, name: 'Ravi Kumar', role: 'hr' }, activeCampaigns: 1, unreviewed: 0, pendingTasks: 0, overdueTasks: 1 },
    ]);
    expect(await totalOf(`/company/candidates?owner=${asha.id}&stage=applied`)).toBe(2);
    expect((await people.asha.get('/company/team')).status).toBe(403);
  });

  it('AC-HH-02-1, AC-ALL-03-3 shares and hands over a campaign', async () => {
    expect((await people.ravi.get(`/company/campaigns/${java.id}`)).status).toBe(404);
    const shared = await people.meera.put(`/company/campaigns/${java.id}/members`, { userIds: [ravi.id, asha.id] });
    // Asha owns it already.
    expect(shared.body.members.map((m) => m.id)).toEqual([ravi.id]);
    expect((await people.ravi.get('/me/notifications')).body.items[0]).toMatchObject({ type: 'campaign.shared', link: `/app/campaigns/${java.id}` });
    expect((await people.ravi.get(`/company/campaigns/${java.id}`)).status).toBe(200);
    await people.meera.put(`/company/campaigns/${java.id}/members`, { userIds: [] });
    expect((await people.ravi.get(`/company/campaigns/${java.id}`)).status).toBe(404);

    expect((await people.meera.put(`/company/campaigns/${java.id}/owner`, { userId: ravi.id })).body.owner).toEqual({ id: ravi.id, name: 'Ravi Kumar' });
    expect((await people.ravi.get('/me/notifications')).body.items[0]).toMatchObject({ type: 'campaign.assigned', title: 'You now look after Java Developer' });
    expect((await audits({ entity_id: java.id, action: 'campaign.owner_changed' }))[0]).toMatchObject({ actor_id: meera.id, before: { ownerId: asha.id }, after: { ownerId: ravi.id } });
    expect((await people.asha.get(`/company/campaigns/${java.id}`)).status).toBe(404);
    for (const userId of [(await createStaff(company, 'hr', { status: 'deactivated' })).id, (await createStaff(await createCompany(), 'hr')).id]) {
      expect((await people.meera.put(`/company/campaigns/${java.id}/owner`, { userId })).status).toBe(400);
      expect((await people.meera.put(`/company/campaigns/${java.id}/members`, { userIds: [userId] })).status).toBe(400);
    }
    expect((await people.asha.put(`/company/campaigns/${node.id}/owner`, { userId: ravi.id })).status).toBe(403);
  });
});

describe('users', () => {
  it('sends a new invite, and the first link stops working', async () => {
    const { body } = await people.sanjay.post('/company/users', { email: `${unique('new')}@example.com`, fullName: 'New Person', role: 'hr' });
    expect((await people.sanjay.post(`/company/users/${body.id}/invite`)).status).toBe(202);
    const [first, second] = await emailsTo(body.email);
    expect((await browser().get(`/auth/invite?token=${first.token}`)).status).toBe(400);
    expect((await browser().get(`/auth/invite?token=${second.token}`)).status).toBe(200);
    expect((await people.sanjay.post(`/company/users/${asha.id}/invite`)).body.error.code).toBe('NOT_ALLOWED');
  });
});

describe('skills', () => {
  const add = async (name, aliases) => (await people.sanjay.post('/company/skills', { name, type: 'tool', aliases })).body;

  it('AC-SA-04-1 merges two skills, and campaigns follow the one that is kept', async () => {
    const [react, reactjs, older] = [await add('Zeta', ['zeta framework']), await add('ZetaJS', ['zeta.js library']), await add('Old Zeta')];
    const job = await publishedCampaign(people.asha, { title: 'Zeta Developer', skills: [{ skillId: react.id, importance: 'preferred' }, { skillId: reactjs.id, importance: 'required' }] });
    expect((await people.sanjay.get(`/company/skills/${reactjs.id}/usage`)).body.campaigns).toEqual([{ id: job.id, title: 'Zeta Developer', status: 'active' }]);
    const version = async () => (await owner('companies').where({ id: company.id }).first('skill_version')).skill_version;
    const before = await version();
    await people.sanjay.post(`/company/skills/${older.id}/merge`, { intoSkillId: reactjs.id });
    expect((await people.sanjay.post(`/company/skills/${reactjs.id}/merge`, { intoSkillId: react.id })).body.aliases.toSorted()).toEqual(['Old Zeta', 'ZetaJS', 'zeta framework', 'zeta.js library']);
    expect(await version()).toBe(before + 2);
    expect(await owner('skills').whereIn('id', [older.id, reactjs.id]).select('status', 'merged_into_id')).toEqual(Array(2).fill({ status: 'merged', merged_into_id: react.id }));
    // Once, and as required because one of them was.
    expect((await people.asha.get(`/company/campaigns/${job.id}`)).body.currentVersion.skills).toMatchObject([{ skillId: react.id, name: 'Zeta', importance: 'required' }]);
    expect((await people.sanjay.get(`/company/skills/${react.id}/usage`)).body.campaigns).toHaveLength(1);
    expect((await people.sanjay.get(`/company/skills/${reactjs.id}/usage`)).status).toBe(404);
    expect((await people.sanjay.get('/company/skills?q=zetajs')).body.items.map((s) => s.id)).toEqual([react.id]);
    expect((await audits({ entity_id: reactjs.id, action: 'skill.merged' }))[0].after).toMatchObject({ intoSkillId: react.id });
  });

  it('a skill can be merged into a shared one, and its words then find that one', async () => {
    const mine = await add('Quux Database', ['quuxdb']);
    const shared = await skillId('PostgreSQL');
    expect((await people.sanjay.post(`/company/skills/${mine.id}/merge`, { intoSkillId: shared })).body).toMatchObject({ id: shared, scope: 'shared' });
    const parsed = await people.asha.post('/company/jd/parse', { jdText: 'Requirements: QuuxDB and Docker' });
    expect(parsed.body.skills.map((s) => s.skillId)).toContain(shared);
  });

  it('AC-SA-04-2 shared skills are read only, for Head HR all of them', async () => {
    const shared = await skillId('Docker');
    expect((await people.sanjay.patch(`/company/skills/${shared}`, { name: 'x' })).body.error.code).toBe('NOT_ALLOWED');
    expect((await people.sanjay.post(`/company/skills/${shared}/merge`, { intoSkillId: await skillId('Git') })).body.error.code).toBe('NOT_ALLOWED');
    const own = await add('Corge');
    expect((await people.meera.patch(`/company/skills/${own.id}`, { name: 'x' })).status).toBe(403);
    expect((await people.sanjay.post(`/company/skills/${own.id}/merge`, { intoSkillId: own.id })).status).toBe(400);
  });

  it('edits a skill, and a word belongs to one skill only', async () => {
    const [a, b] = [await add('Grault', ['grt']), await add('Garply', ['gpl'])];
    expect((await people.sanjay.patch(`/company/skills/${a.id}`, { name: 'Grault Pro', type: 'hard', aliases: ['grt', 'grault'] })).body).toMatchObject({ name: 'Grault Pro', type: 'hard', aliases: ['grault', 'grt'] });
    expect((await people.sanjay.patch(`/company/skills/${a.id}`, { aliases: [] })).body.aliases).toEqual([]);
    expect((await people.sanjay.patch(`/company/skills/${a.id}`, { aliases: ['GPL'] })).body.error.fields.aliases).toBe('This name is already used by another skill.');
    expect((await people.sanjay.patch(`/company/skills/${a.id}`, { name: 'Garply' })).body.error.fields.name).toBeTruthy();
    expect((await people.sanjay.get(`/company/skills?q=garply`)).body.items).toMatchObject([{ id: b.id, aliases: ['gpl'] }]);
  });

  it('AC-SA-04-3 a company\'s own alias wins over the shared one, for that company only', async () => {
    const own = await add('Our Node Tool', ['Node']);
    const other = await createCompany('Other');
    const reads = async (client) => (await client.post('/company/jd/parse', { jdText: 'Requirements: Node' })).body.skills.map((s) => s.skillId);
    expect(await reads(people.asha)).toEqual([own.id]);
    expect(await reads(await loggedIn(await createStaff(other, 'hr')))).toEqual([await skillId('Node.js')]);
  });
});

describe('audit log', () => {
  it('AC-SA-07-1 says who did what to whom, and can be filtered', async () => {
    const list = async (query) => (await people.sanjay.get(`/company/audit-logs?${query}`)).body;
    const [move] = (await list('action=application.stage_changed')).items;
    expect(move).toMatchObject({ actor: { id: asha.id, name: 'Asha Rao', role: 'hr' }, entityId: ids[1], entityName: expect.any(String), before: { stage: 'applied' }, after: { stage: 'shortlisted' } });
    expect((await list(`actor=${meera.id}`)).items.every((e) => e.actor.id === meera.id)).toBe(true);
    const ofNode = (await list(`campaign=${node.id}&pageSize=100`)).items.map((e) => e.action);
    expect(ofNode).toEqual(expect.arrayContaining(['campaign.created', 'campaign.published', 'application.created', 'application.scored', 'application.stage_changed']));
    expect((await list(`campaign=${sales.id}&action=application.stage_changed`)).total).toBe(0);
    expect((await list(`to=${day(-1)}`)).total).toBe(0);
    expect((await list(`from=${day(0)}`)).total).toBeGreaterThan(10);
  });
});

describe('Excel export', () => {
  it('AC-HR-11-1, AC-HR-11-2, AC-HR-11-3 holds the filtered list and nothing a spreadsheet would run', async () => {
    await owner('company_candidates').where({ id: (await owner('applications').where({ id: ids[1] }).first()).company_candidate_id }).update({ full_name: '=HYPERLINK("x")' });
    const res = await people.asha.download(`/company/campaigns/${node.id}/export?stage=shortlisted`);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/Node\.js Developer \d{4}-\d\d-\d\d\.xlsx/);
    expect((await audits({ entity_id: node.id, action: 'export.created' }))[0].after).toEqual({ rows: 1 });
    const sheet = readZip(res.body)['xl/worksheets/sheet1.xml'];
    const rows = [...sheet.matchAll(/<row .*?<\/row>/g)].map(([row]) => [...row.matchAll(/<c .*?<\/c>/g)].map(([c]) => c.replace(/<[^>]+>/g, '')));
    expect(rows).toHaveLength(4);
    expect(rows[1]).toEqual(['Scores support a decision. They do not make it.']);
    expect(rows[2]).toEqual(['Rank', 'Name', 'Email', 'Phone', 'JD Match', 'Resume Quality', 'Parse rate %', 'Missing required skills', 'Total experience (years)', 'Related experience (years)', 'Notice period (days)', 'Current CTC (₹ per year)', 'Expected CTC (₹ per year)', 'Stage', 'Source', 'Applied on']);
    expect(rows[3]).toEqual(expect.arrayContaining(['\'=HYPERLINK(&quot;x&quot;)', 'Shortlisted', 'Apply link', '900000']));
    expect(sheet).not.toContain('<f>');
  });
  it('AC-HR-11-4 is refused for a campaign of someone else', async () => {
    expect((await people.ravi.get(`/company/campaigns/${node.id}/export`)).status).toBe(404);
  });
});
