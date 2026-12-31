import { beforeAll, describe, expect, it } from 'vitest';
import * as tasks from '#src/modules/tasks/service.js';
import { createCompany, createStaff, loggedIn, owner, publishedCampaign } from '../helpers/api.js';

let company, asha, ravi, meera, sanjay, people;
const inHours = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
beforeAll(async () => {
  company = await createCompany('Tasks');
  [asha, ravi, meera, sanjay] = [await createStaff(company, 'hr'), await createStaff(company, 'hr'), await createStaff(company, 'head_hr'), await createStaff(company, 'superadmin')];
  people = { asha: await loggedIn(asha), ravi: await loggedIn(ravi), meera: await loggedIn(meera), sanjay: await loggedIn(sanjay) };
});
const titles = async (who, query = '') => (await people[who].get(`/company/tasks${query}`)).body.items.map((t) => t.title);

describe('tasks', () => {
  it('AC-HR-09-1 HR makes tasks for themselves only', async () => {
    const res = await people.asha.post('/company/tasks', { title: 'Call Rahul', dueAt: inHours(48) });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ assignee: { id: asha.id }, state: 'pending', canEdit: true, campaign: null });
    expect((await people.asha.post('/company/tasks', { title: 'x', dueAt: inHours(1), assigneeId: ravi.id })).body.error.code).toBe('NOT_ALLOWED');
    expect((await people.asha.patch(`/company/tasks/${res.body.id}`, { assigneeId: ravi.id })).body.error.code).toBe('NOT_ALLOWED');
    expect((await people.asha.post('/company/tasks', { title: ' ', dueAt: 'soon' })).body.error.fields).toMatchObject({ title: expect.any(String), dueAt: 'Choose a date and time.' });
  });

  it('AC-HR-09-2 Head HR gives a task to HR, who is told and can finish it but not rewrite it', async () => {
    const campaign = await publishedCampaign(people.meera, { title: 'Hidden from Ravi' });
    const { body } = await people.meera.post('/company/tasks', { title: 'Read the new resumes', dueAt: inHours(30), assigneeId: ravi.id, campaignId: campaign.id });
    expect(body).toMatchObject({ assignee: { id: ravi.id, name: ravi.full_name }, campaign: { title: 'Hidden from Ravi' } });
    expect((await people.ravi.get('/me/notifications')).body.items[0]).toMatchObject({ type: 'task.assigned', title: 'New task: Read the new resumes', link: '/app/tasks' });
    // Ravi cannot open the campaign, so the task does not name it.
    expect((await people.ravi.get('/company/tasks')).body.items[0]).toMatchObject({ title: 'Read the new resumes', campaign: null, canEdit: false });
    expect((await people.ravi.patch(`/company/tasks/${body.id}`, { title: 'Nothing' })).body.error.code).toBe('NOT_ALLOWED');
    expect((await people.ravi.patch(`/company/tasks/${body.id}`, { status: 'done' })).body).toMatchObject({ state: 'done', completedAt: expect.any(String) });
    expect((await people.ravi.patch(`/company/tasks/${body.id}`, { status: 'pending' })).body).toMatchObject({ state: 'pending', completedAt: null });
    expect((await people.meera.post('/company/tasks', { title: 'x', dueAt: inHours(1), assigneeId: sanjay.id })).body.error.fields.assigneeId).toBeTruthy();
    expect((await people.sanjay.post('/company/tasks', { title: 'Plan the month', dueAt: inHours(400), assigneeId: meera.id })).status).toBe(201);
    expect((await people.ravi.post('/company/tasks', { title: 'x', dueAt: inHours(1), campaignId: campaign.id })).status).toBe(404);
  });

  it('AC-HR-09-3 overdue is worked out, not stored', async () => {
    await people.asha.post('/company/tasks', { title: 'Yesterday', dueAt: inHours(-24) });
    expect(await titles('asha', '?tab=overdue')).toEqual(['Yesterday']);
    expect(await titles('asha', '?tab=pending')).toEqual(['Call Rahul']);
    expect(await titles('asha', '?due=week')).toEqual(['Yesterday', 'Call Rahul']);
    expect(await titles('asha', '?tab=done')).toEqual([]);
    expect(await titles('meera', `?assignee=${ravi.id}`)).toEqual(['Read the new resumes']);
    expect(await titles('ravi')).toEqual(['Read the new resumes']);
    const { rows } = await owner.raw(`select column_name from information_schema.columns where table_name = 'tasks' and column_name like '%overdue%'`);
    expect(rows).toEqual([]);
    expect((await owner.raw(`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'tasks_status_check'`)).rows[0].def).not.toContain('overdue');
  });

  it('AC-HR-09-4 reminds once a day of each kind, however often it runs', async () => {
    await people.asha.post('/company/tasks', { title: 'Tonight', dueAt: inHours(10) });
    const reminders = async () => (await owner('notifications').where({ user_id: asha.id }).whereLike('type', 'task.%').orderBy('title')).map((n) => n.title);
    await tasks.remind();
    expect(await reminders()).toEqual(['Due soon: Tonight', 'Overdue: Yesterday']);
    await tasks.remind();
    expect(await reminders()).toHaveLength(2);
    // The next day the overdue one is still overdue.
    await owner('notifications').where({ user_id: asha.id }).update({ dedupe_key: owner.raw(`dedupe_key || '-before'`) });
    await tasks.remind();
    expect(await reminders()).toHaveLength(4);
  });
});
