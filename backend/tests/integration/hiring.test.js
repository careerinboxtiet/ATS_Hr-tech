import { beforeAll, describe, expect, it } from 'vitest';
import { applyBody, applyTo, audits, candidateWithResume, createCandidate, createCompany, createStaff, day, golden, loggedIn, owner, publishedCampaign, runJobs, skillId, wants } from '../helpers/api.js';
import { decrypt, emailHash, encrypt } from '#src/lib/crypto.js';

let acme, asha, ashaUser, ravi, raviUser, meera, sanjay;
beforeAll(async () => {
  acme = await createCompany('Acme');
  ashaUser = await createStaff(acme, 'hr', { full_name: 'Asha Rao' });
  raviUser = await createStaff(acme, 'hr', { full_name: 'Ravi Kumar' });
  [asha, ravi, meera, sanjay] = await Promise.all([ashaUser, raviUser, await createStaff(acme, 'head_hr'), await createStaff(acme, 'superadmin')].map(loggedIn));
});
const share = (campaign, user) => owner('campaign_members').insert({ company_id: acme.id, campaign_id: campaign.id, user_id: user.id, added_by: ashaUser.id });
const notificationsOf = (user) => owner('notifications').where({ user_id: user.id }).orderBy('created_at');

describe('CA-05 apply', () => {
  it('AC-CA-05-1 creates everything a company needs, and nothing the candidate can change later', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const { status, body } = await rahul.client.post('/candidate/applications', applyBody(c, { currentCtc: 600_000 }));
    expect(status).toBe(201);
    const application = await owner('applications').where({ id: body.applicationId }).first();
    expect(application).toMatchObject({ stage: 'applied', source: 'link', company_id: acme.id, notice_period_days: 30 });
    expect(decrypt(application.expected_ctc, 'applications.expected_ctc')).toBe('900000');

    const copy = await owner('resumes').where({ id: application.resume_id }).first();
    expect(copy).toMatchObject({ company_id: acme.id, owner_user_id: null, copied_from_id: rahul.resumeId });
    const original = await owner('resumes').where({ id: rahul.resumeId }).first();
    expect(copy.storage_key).not.toBe(original.storage_key);
    for (const table of ['parsed_fields', 'resume_experiences', 'resume_educations', 'resume_skills']) {
      const count = async (parse) => Number((await owner(table).where({ parse_id: parse }).count({ n: '*' }).first()).n);
      expect(await count((await owner('resume_parses').where({ resume_id: copy.id }).first()).id), table).toBe(await count(rahul.parseId));
    }
    expect(await owner('consents').where({ application_id: application.id }).first()).toMatchObject({ purpose: 'application', notice_version: '2026-12-v1', user_id: rahul.id });
    expect(await owner('stage_history').where({ application_id: application.id })).toMatchObject([{ from_stage: null, to_stage: 'applied', moved_by: null }]);
    expect(await audits({ entity_id: application.id })).toMatchObject([{ action: 'application.created', actor_id: rahul.id, actor_role: 'candidate' }]);
    // No company email settings yet, so the email is recorded and not sent.
    expect(await owner('email_logs').where({ application_id: application.id })).toMatchObject([{ template_key: 'application_received', status: 'skipped', body: null }]);
    expect((await notificationsOf(ashaUser)).at(-1)).toMatchObject({ type: 'application.new', link: `/app/applications/${application.id}` });
  });

  it('refuses what is missing: a confirmed email, checked details, consent, answers', async () => {
    const c = await publishedCampaign(asha, { noticePeriodMode: 'required', ctcMode: 'hidden' });
    const send = (client, fields) => client.post('/candidate/applications', { ...applyBody(c), ...fields });
    const unchecked = await candidateWithResume(undefined, { confirmed: false });
    expect((await send(unchecked.client)).body.error.code).toBe('RESUME_NOT_CONFIRMED');
    const unverified = await loggedIn(await createCandidate({ email_verified_at: null }));
    expect((await send(unverified)).body.error.code).toBe('EMAIL_NOT_VERIFIED');
    const rahul = await candidateWithResume();
    expect((await send(rahul.client, { consent: false })).body.error.fields).toHaveProperty('consent');
    expect((await send(rahul.client, { noticeVersion: 'old' })).body.error.fields).toHaveProperty('consent');
    expect((await send(rahul.client, { noticePeriodDays: undefined })).body.error.fields).toEqual({ noticePeriodDays: 'Choose your notice period.' });
    const { body } = await send(rahul.client, { noticePeriodDays: 0 });
    // "Available immediately" is 0, and a hidden question stores nothing even when someone sends an answer.
    expect(await owner('applications').where({ id: body.applicationId }).first()).toMatchObject({ notice_period_days: 0, expected_ctc: null });
  });

  it('AC-CA-05-4 the second try is refused, also when both arrive together', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const both = await Promise.all([1, 2].map(() => rahul.client.post('/candidate/applications', applyBody(c))));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const refused = both.find((r) => r.status === 409).body.error;
    expect(refused).toMatchObject({ code: 'ALREADY_APPLIED', details: { applicationId: both.find((r) => r.status === 201).body.applicationId } });
    expect(await owner('applications').where({ campaign_id: c.id })).toHaveLength(1);
    expect(await owner('resumes').where({ copied_from_id: rahul.resumeId })).toHaveLength(1);
  });

  it('AC-CA-05-5 links the record the company already has', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const [{ id }] = await owner('company_candidates').insert({ company_id: acme.id, full_name: 'R Verma', email: encrypt(rahul.email, 'company_candidates.email'), email_hash: emailHash(rahul.email) }).returning('id');
    await applyTo(c, rahul, {}, { score: false });
    expect(await owner('company_candidates').where({ user_id: rahul.id })).toMatchObject([{ id, full_name: 'Rahul Verma' }]);
  });

  it('AC-CA-05-6 leaves nothing behind when it fails half way', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    await owner.raw(`create function pg_temp_fail() returns trigger language plpgsql as $$ begin if new.user_id = '${rahul.id}' then raise exception 'broken'; end if; return new; end $$;
      create trigger fail_consent before insert on consents for each row execute function pg_temp_fail()`);
    try {
      expect((await rahul.client.post('/candidate/applications', applyBody(c))).status).toBe(500);
    } finally {
      await owner.raw('drop trigger fail_consent on consents; drop function pg_temp_fail()');
    }
    expect(await owner('applications').where({ campaign_id: c.id })).toEqual([]);
    expect(await owner('company_candidates').where({ user_id: rahul.id })).toEqual([]);
    expect(await owner('resumes').where({ copied_from_id: rahul.resumeId })).toEqual([]);
  });
});

/** Puts made-up scores on applications, so an order can be tested exactly. */
async function setScore(applicationId, { total, quality = 50, missing = [], hard = 10, months = 30, parseRate = 80, submitted }) {
  await owner('scores').where({ application_id: applicationId, type: 'jd_match' }).update({ total, hard_skill_points: hard, experience_months: months, missing_required: JSON.stringify(missing) });
  await owner('scores').where({ application_id: applicationId, type: 'quality' }).update({ total: quality });
  const { resume_id } = await owner('applications').where({ id: applicationId }).first();
  await owner('resume_parses').where({ resume_id }).update({ parse_rate: parseRate });
  if (submitted) await owner('applications').where({ id: applicationId }).update({ submitted_at: submitted });
}

describe('HR-04 the ranked list', () => {
  let c, ids, get;
  beforeAll(async () => {
    c = await publishedCampaign(asha);
    const git = { skillId: await skillId('Git'), name: 'Git' };
    const node = { skillId: await skillId('Node.js'), name: 'Node.js' };
    ids = {};
    for (const [name, ctc, notice] of [['best', 1_200_000, 90], ['fewer', 800_000, 30], ['harder', 700_000, 0], ['earlier', 900_000, 60], ['later', undefined, 15]]) ids[name] = await applyTo(c, await candidateWithResume(), { expectedCtc: ctc, noticePeriodDays: notice }, { score: false });
    ids.waiting = await applyTo(c, await candidateWithResume(), {}, { score: false });
    await owner.raw(`delete from pgboss.job where singleton_key = ?`, [ids.waiting]);
    await runJobs('application.score');
    await setScore(ids.best, { total: 82, quality: 60, missing: [node, git], months: 50 });
    await setScore(ids.fewer, { total: 68, quality: 70, missing: [], months: 12 });
    await setScore(ids.harder, { total: 68, missing: [git], hard: 30, parseRate: 95 });
    await setScore(ids.earlier, { total: 68, missing: [git], hard: 20, submitted: '2026-12-01T00:00:00Z' });
    await setScore(ids.later, { total: 68, missing: [git], hard: 20, submitted: '2026-12-02T00:00:00Z' });
    get = async (query = '') => {
      const res = await asha.get(`/company/campaigns/${c.id}/applications${query}`);
      expect(res.status, res.text).toBe(200);
      return { ...res.body, names: res.body.items.map((i) => Object.keys(ids).find((k) => ids[k] === i.id)) };
    };
  });

  it('AC-HR-04-1, 04-2 and 04-6 orders by score, missing skills, hard skills, then time, and leaves the unscored out', async () => {
    const list = await get();
    expect(list.names).toEqual(['best', 'fewer', 'harder', 'earlier', 'later']);
    expect(list).toMatchObject({ total: 5, page: 1, pageSize: 50, unscoredCount: 1, olderRulesCount: 0 });
    expect(list.items[0]).toEqual({ id: ids.best, name: 'Rahul Verma', jdMatch: 82, quality: 60, parseRate: 80, missingRequired: [expect.objectContaining({ name: 'Node.js' }), expect.objectContaining({ name: 'Git' })], experienceMonths: 50,
      noticePeriodDays: 90, stage: 'applied', stageChangedAt: expect.any(String), consentWithdrawn: false, source: 'link', submittedAt: expect.any(String), olderRules: false, scored: true });
    const all = await get('?stage=applied');
    expect(all.names.at(-1)).toBe('waiting');
    expect(all.items.at(-1)).toMatchObject({ jdMatch: null, quality: null, scored: false });
  });

  it.each([
    ['jd=70-100', ['best']], ['jd=-70&q_score=70-', ['fewer']], ['parse=90-', ['harder']], ['exp=40-', ['best']], ['notice=0-15', ['harder', 'later']], ['ctc=0-800000', ['fewer', 'harder']],
    ['missing=none', ['fewer']], ['source=bulk', []], ['name=verma&jd=80-', ['best']], ['name=%25', []], ['sort=quality_desc&jd=-81&parse=80', undefined], ['sort=applied_desc&notice=15-60', ['fewer', 'later', 'earlier']], ['pageSize=2&page=2', ['harder', 'earlier']],
  ])('filters and sorts by %s', async (query, expected) => {
    if (!expected) { expect((await asha.get(`/company/campaigns/${c.id}/applications?${query}`)).status).toBe(400); return; }
    const list = await get(`?${query}`);
    expect(list.names).toEqual(expected);
  });

  it('AC-HR-04-3 filters by one missing skill and by a skill they have', async () => {
    expect((await get(`?missing=${await skillId('Node.js')}`)).names).toEqual(['best']);
    expect((await get(`?skill=${await skillId('Node.js')}`)).total).toBe(5);
    expect((await get(`?skill=${await skillId('Kubernetes')}`)).total).toBe(0);
  });

  it('AC-HR-04-7 hides withdrawn applications unless asked for', async () => {
    const campaign = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const id = await applyTo(campaign, rahul);
    await rahul.client.post(`/candidate/applications/${id}/withdraw`, { confirm: true });
    expect((await asha.get(`/company/campaigns/${campaign.id}/applications`)).body.total).toBe(0);
    expect((await asha.get(`/company/campaigns/${campaign.id}/applications?stage=withdrawn`)).body.items).toMatchObject([{ id, stage: 'withdrawn' }]);
  });
});

describe('HR-05 one candidate', () => {
  it('shows the evidence, the original file and where the text is', async () => {
    const c = await publishedCampaign(asha);
    const id = await applyTo(c, await candidateWithResume(), { currentCtc: 600_000 });
    const { body } = await asha.get(`/company/applications/${id}`);
    expect(body).toMatchObject({ application: { id, stage: 'applied', currentCtc: 600_000, expectedCtc: 900_000, consentWithdrawn: false }, candidate: { name: 'Rahul Verma', phone: expect.stringContaining('+91') }, campaign: { id: c.id }, olderRules: false });
    const hard = body.scores.jdMatch.parts.find((p) => p.key === 'hard_skills');
    const node = hard.evidence.find((e) => e.name === 'Node.js');
    expect(body.resume.text.slice(node.locations[0].start, node.locations[0].end)).toMatch(/node/i);
    expect(body.fit.map((f) => f.name).sort()).toEqual(['Docker', 'Git', 'Node.js', 'PostgreSQL']);
    expect(body.resume.summary).toMatchObject({ totalMonths: expect.any(Number), relatedMonths: expect.any(Number) });

    const file = await asha.get(`/company/applications/${id}/resume`);
    expect(file.headers).toMatchObject({ 'content-type': 'application/pdf', 'x-content-type-options': 'nosniff' });
    expect(file.headers['content-disposition']).toBe('attachment; filename=01-rahul-right.pdf');
    expect(Buffer.compare(file.body, golden('01-rahul-right.pdf').bytes)).toBe(0);
    expect((await audits({ entity_id: id, action: 'resume.downloaded' }))[0]).toMatchObject({ actor_id: ashaUser.id });
    const { body: { ranges } } = await asha.get(`/company/applications/${id}/resume/positions`);
    expect(ranges.some((r) => r.start <= node.locations[0].start && r.end >= node.locations[0].end && r.page === 1 && r.box.length === 4)).toBe(true);
  });

  it('AC-HR-05-6 says who corrected a detail and what the resume said', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const { body: { current } } = await rahul.client.get('/candidate/resume');
    await rahul.client.patch('/candidate/resume/fields', { experiences: [{ id: current.experiences[0].id, title: 'Lead Developer' }] });
    const { body } = await asha.get(`/company/applications/${await applyTo(c, rahul)}`);
    expect(body.resume.experiences[0]).toMatchObject({ title: 'Lead Developer', edited: { by: 'candidate', original: { title: current.experiences[0].title } } });
  });
});

describe('HR-06 stages', () => {
  const move = (client, id, body) => client.post(`/company/applications/${id}/stage`, body);

  it('AC-HR-06-1 writes the stage, history, audit, notification and email together', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const id = await applyTo(c, rahul);
    const { status, body } = await move(asha, id, { to: 'shortlisted', expectedStage: 'applied', reason: 'Strong projects' });
    expect(status, JSON.stringify(body)).toBe(200);
    expect(body.stage).toBe('shortlisted');
    expect((await owner('stage_history').where({ application_id: id }).orderBy('moved_at')).at(-1)).toMatchObject({ from_stage: 'applied', to_stage: 'shortlisted', moved_by: ashaUser.id, reason: 'Strong projects' });
    expect(await audits({ entity_id: id, action: 'application.stage_changed' })).toMatchObject([{ actor_id: ashaUser.id, before: { stage: 'applied' }, after: { stage: 'shortlisted' } }]);
    expect(await notificationsOf(rahul)).toMatchObject([{ type: 'application.stage', title: 'Your application for Node.js Developer: Shortlisted', link: `/me/applications/${id}` }]);
    expect(await owner('email_logs').where({ application_id: id, template_key: 'shortlisted' })).toHaveLength(1);

    // AC-HR-06-3 and 06-5
    expect((await move(asha, id, { to: 'rejected', expectedStage: 'shortlisted' })).body.error.fields).toHaveProperty('emailConfirmed');
    expect((await move(asha, id, { to: 'rejected', expectedStage: 'shortlisted', emailConfirmed: true })).status).toBe(200);
    expect((await move(asha, id, { to: 'screened', expectedStage: 'rejected' })).status).toBe(200);
    const { body: history } = await asha.get(`/company/applications/${id}/history`);
    expect(history.stages.map((s) => s.to)).toEqual(['applied', 'shortlisted', 'rejected', 'screened']);
    expect(history.stages[1]).toMatchObject({ movedBy: { name: 'Asha Rao' }, reason: 'Strong projects' });
    expect(history.emails.map((e) => e.templateKey)).toEqual(['stage_screened', 'rejected', 'shortlisted', 'application_received']);
  });

  it('AC-HR-06-6 stops a move based on an old page, also when both arrive together', async () => {
    const c = await publishedCampaign(asha);
    await share(c, raviUser);
    const id = await applyTo(c, await candidateWithResume());
    const results = await Promise.all([move(ravi, id, { to: 'interview', expectedStage: 'applied' }), move(asha, id, { to: 'screened', expectedStage: 'applied' })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results[0].status === 200 ? { currentStage: 'interview', movedBy: 'Ravi Kumar' } : { currentStage: 'screened', movedBy: 'Asha Rao' };
    expect(results.find((r) => r.status === 409).body.error).toMatchObject({ code: 'STAGE_CHANGED', details: winner });
    expect(await owner('stage_history').where({ application_id: id })).toHaveLength(2);
  });

  it('AC-HR-06-4 staff can neither set nor leave withdrawn', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const id = await applyTo(c, rahul);
    expect((await move(asha, id, { to: 'withdrawn', expectedStage: 'applied' })).status).toBe(400);
    await rahul.client.post(`/candidate/applications/${id}/withdraw`, { confirm: true });
    expect((await move(asha, id, { to: 'screened', expectedStage: 'withdrawn' })).body.error.code).toBe('NOT_ALLOWED');
    expect((await move(asha, id, { to: 'screened', expectedStage: 'applied' })).body.error).toMatchObject({ code: 'STAGE_CHANGED', message: 'This candidate has withdrawn.' });
  });

  it('AC-HR-06-7 moves many, and reports the ones that changed meanwhile', async () => {
    const c = await publishedCampaign(asha);
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push(await applyTo(c, await candidateWithResume(), {}, { score: false }));
    await move(asha, ids[2], { to: 'interview', expectedStage: 'applied' });
    const { body } = await asha.post(`/company/campaigns/${c.id}/bulk-stage`, { items: ids.map((applicationId) => ({ applicationId, expectedStage: 'applied' })), to: 'rejected', emailConfirmed: true });
    expect(body.moved.sort()).toEqual(ids.slice(0, 2).sort());
    expect(body.skipped).toEqual([{ id: ids[2], code: 'STAGE_CHANGED' }]);
    expect(await owner('stage_history').whereIn('application_id', ids).where({ to_stage: 'rejected' })).toHaveLength(2);
    expect(await owner('audit_logs').whereIn('entity_id', ids).where({ action: 'application.stage_changed' })).toHaveLength(3);
    await runJobs('application.score');
  });

  it('AC-HR-06-8 the worker cannot move anyone, not even in the database', async () => {
    const { withTenant } = await import('#src/db/tenant.js');
    const c = await publishedCampaign(asha);
    const id = await applyTo(c, await candidateWithResume());
    expect(await owner('stage_history').where({ application_id: id })).toHaveLength(1);
    const ctx = { role: 'system', companyId: acme.id };
    await expect(withTenant(ctx, (trx) => trx('stage_history').insert({ company_id: acme.id, application_id: id, from_stage: 'applied', to_stage: 'rejected' }))).rejects.toThrow();
    await expect(withTenant(ctx, (trx) => trx('stage_history').insert({ company_id: acme.id, application_id: id, from_stage: 'applied', to_stage: 'rejected', moved_by: ashaUser.id }))).rejects.toMatchObject({ code: '42501' });
  });

  it('the preview is the email: fields filled, unused lines left out, nothing run as HTML', async () => {
    const c = await publishedCampaign(asha, { title: 'Dev <b>Ops</b>' });
    const id = await applyTo(c, await candidateWithResume());
    const preview = (body) => asha.post(`/company/applications/${id}/email/preview`, { templateKey: 'interview_invite', ...body });
    const { body } = await preview({ interviewDate: '2027-01-15T10:30' });
    expect(body.text).toContain('Hello Rahul Verma,');
    expect(body.text).toMatch(/Date: 15 Jan 2027, 10:30 am/);
    expect(body.text).not.toMatch(/Place|\{\{/);
    expect(body.html).toContain('Dev &lt;b&gt;Ops&lt;/b&gt;');
    expect(body.willSend).toBe(false);
    expect((await preview({ body: 'Hi {{salary}}' })).body.error.fields.body).toMatch(/salary/);
  });
});

describe('HR-07 notes and HR-12 history', () => {
  it('AC-HR-07-1 to 07-5 private by default, shared on request, readable by admins, changed only by the author', async () => {
    const c = await publishedCampaign(asha);
    await share(c, raviUser);
    const id = await applyTo(c, await candidateWithResume());
    const path = `/company/applications/${id}/notes`;
    const { status, body: note } = await asha.post(path, { body: 'Call on Monday' });
    expect(status).toBe(201);
    expect(note).toMatchObject({ visibility: 'private', canEdit: true, author: { name: 'Asha Rao' } });
    expect((await ravi.get(path)).body).toEqual([]);
    for (const admin of [meera, sanjay]) expect((await admin.get(path)).body).toMatchObject([{ body: 'Call on Monday', canEdit: false }]);
    await asha.patch(`/company/notes/${note.id}`, { visibility: 'shared' });
    expect((await ravi.get(path)).body).toHaveLength(1);
    expect((await ravi.patch(`/company/notes/${note.id}`, { body: 'x' })).status).toBe(404);
    expect((await sanjay.patch(`/company/notes/${note.id}`, { body: 'x' })).status).toBe(404);
    await asha.patch(`/company/notes/${note.id}`, { visibility: 'private' });
    expect((await ravi.get(path)).body).toEqual([]);
  });

  it('AC-HR-12-1 and 12-2 shows earlier applications as facts, without notes', async () => {
    const priya = await candidateWithResume();
    const old = await publishedCampaign(ravi, { title: 'Backend Intern' });
    const oldId = await applyTo(old, priya);
    await ravi.post(`/company/applications/${oldId}/notes`, { body: 'Ravi only' });
    await ravi.post(`/company/applications/${oldId}/stage`, { to: 'rejected', expectedStage: 'applied', emailConfirmed: true });
    const id = await applyTo(await publishedCampaign(asha), priya);
    const res = await asha.get(`/company/applications/${id}/history`);
    expect(res.body.past).toEqual([{ applicationId: oldId, jobTitle: 'Backend Intern', submittedAt: expect.any(String), jdMatch: expect.any(Number), quality: expect.any(Number), finalStage: 'rejected', canOpen: false }]);
    expect(res.text).not.toContain('Ravi only');
    expect((await asha.get(`/company/applications/${oldId}`)).status).toBe(404);
  });
});

describe('CA-06 and CA-08 my applications', () => {
  it('shows the stage, the dates and the score, and lets the candidate withdraw once', async () => {
    const c = await publishedCampaign(asha);
    const rahul = await candidateWithResume();
    const id = await applyTo(c, rahul);
    await asha.post(`/company/applications/${id}/stage`, { to: 'interview', expectedStage: 'applied', reason: 'secret reason' });
    const list = await rahul.client.get('/candidate/applications');
    expect(list.body.items).toEqual([{ id, slug: c.slug, jobTitle: 'Node.js Developer', companyName: acme.name, submittedAt: expect.any(String), stage: 'interview', withdrawable: true }]);
    const detail = await rahul.client.get(`/candidate/applications/${id}`);
    expect(detail.body).toMatchObject({ stage: 'interview', timeline: [{ stage: 'applied' }, { stage: 'interview' }], scores: { jdMatch: { total: expect.any(Number) }, quality: { total: expect.any(Number) } }, resumeText: expect.stringContaining('Rahul Verma'), tipsLocked: true });
    for (const text of [list.text, detail.text]) expect(text).not.toMatch(/secret reason|Asha|"(rank|position|notes|applicantCount|movedBy)"/);

    expect((await rahul.client.post(`/candidate/applications/${id}/withdraw`, {})).status).toBe(400);
    expect((await rahul.client.post(`/candidate/applications/${id}/withdraw`, { confirm: true })).body).toEqual({ stage: 'withdrawn' });
    expect((await rahul.client.post(`/candidate/applications/${id}/withdraw`, { confirm: true })).body.error).toMatchObject({ code: 'CANNOT_WITHDRAW', details: { stage: 'withdrawn' } });
    expect((await rahul.client.post('/candidate/applications', applyBody(c))).body.error.code).toBe('ALREADY_APPLIED');
    expect((await notificationsOf(ashaUser)).at(-1)).toMatchObject({ type: 'application.withdrawn', title: 'Rahul Verma withdrew from Node.js Developer' });
    expect((await asha.get(`/company/applications/${id}/history`)).body.stages.at(-1)).toMatchObject({ to: 'withdrawn', movedBy: { name: 'Rahul Verma' } });
    expect(await audits({ entity_id: id, action: 'application.withdrawn' })).toHaveLength(1);
  });

  it('the same resume on the same day gives the same score', async () => {
    const totals = [];
    const c = await publishedCampaign(asha, { endDate: day(10), skills: await wants(['Node.js', 'Git']) });
    for (let i = 0; i < 2; i++) {
      const id = await applyTo(c, await candidateWithResume());
      totals.push(await owner('scores').where({ application_id: id }).orderBy('type').select('type', 'total', 'input_hash'));
    }
    expect(totals[0]).toEqual(totals[1]);
  });
});
