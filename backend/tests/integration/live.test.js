import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listen } from '#src/db/listen.js';
import { withTenant } from '#src/db/tenant.js';
import * as events from '#src/modules/events/service.js';
import { notify } from '#src/modules/notifications/service.js';
import { app, applyTo, candidateWithResume, createCompany, createStaff, loggedIn, owner, publishedCampaign } from '../helpers/api.js';

let server, stopListening, company, asha, ravi, rahul, campaign, ashaClient;
const open = [];
/** Opens the stream as a browser would. `next` waits for an event of this type and gives its data. */
async function connect(client) {
  const abort = new AbortController();
  open.push(abort);
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/events`, { headers: { Cookie: client.cookie }, signal: abort.signal });
  const seen = [];
  let ended = false;
  let wake = () => {};
  (async () => {
    let text = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      text += chunk;
      const blocks = text.split('\n\n');
      text = blocks.pop();
      for (const block of blocks) if (block.startsWith('event:')) seen.push({ type: block.match(/^event: (.*)$/m)[1], raw: block, data: JSON.parse(block.match(/^data: (.*)$/m)[1]) });
      wake();
    }
  })().catch(() => {}).finally(() => { ended = true; wake(); });
  const until = async (test) => {
    const limit = Date.now() + 5000;
    for (;;) {
      const found = test();
      if (found) return found;
      if (Date.now() > limit) throw new Error(`Not within 5 seconds. Seen: ${seen.map((e) => e.type)}`);
      await Promise.race([new Promise((r) => { wake = r; }), new Promise((r) => { setTimeout(r, 200); })]);
    }
  };
  return { res, seen, next: (type) => until(() => seen.find((e) => e.type === type)), ends: () => until(() => ended) };
}

beforeAll(async () => {
  server = await new Promise((done) => { const s = app.listen(0, '127.0.0.1', () => done(s)); });
  stopListening = await listen('app_events', events.dispatch, events.closeAll);
  company = await createCompany('Live');
  asha = await createStaff(company, 'hr');
  ravi = await createStaff(company, 'hr');
  ashaClient = await loggedIn(asha);
  campaign = await publishedCampaign(ashaClient);
  rahul = await candidateWithResume();
});
afterAll(async () => { open.forEach((a) => a.abort()); events.closeAll(); await stopListening(); await new Promise((done) => { server.close(done); server.closeAllConnections(); }); });

describe('live updates', () => {
  it('AC-ALL-03-1, AC-ALL-03-2 tells the campaign owner within 5 seconds, and only a type and an id travel', async () => {
    const stream = await connect(ashaClient);
    expect(stream.res.headers.get('content-type')).toContain('text/event-stream');
    const other = await connect(await loggedIn(ravi));
    const applicationId = await applyTo(campaign, rahul, {}, { score: true });

    await stream.next('notification.new');
    expect((await stream.next('application.new')).data).toEqual({ id: applicationId });
    expect((await stream.next('score.ready')).data).toEqual({ id: applicationId });
    for (const e of stream.seen) {
      expect(Object.keys(e.data)).toEqual(['id']);
      expect(e.raw.split('\n')).toHaveLength(2);
    }
    expect((await ashaClient.get('/me/notifications?unread=1')).body).toMatchObject({ total: 1, items: [{ type: 'application.new', title: 'New applicant for Node.js Developer', link: `/app/applications/${applicationId}`, readAt: null }] });
    // Not on this campaign, so nothing was sent to them.
    expect(other.seen).toEqual([]);

    const candidate = await connect(rahul.client);
    await ashaClient.post(`/company/applications/${applicationId}/stage`, { to: 'screened', expectedStage: 'applied' });
    expect((await candidate.next('application.stage')).data).toEqual({ id: applicationId });
    await candidate.next('notification.new');
  });

  it('a change that is rolled back tells nobody', async () => {
    const stream = await connect(ashaClient);
    await withTenant({}, async (trx) => { await events.publish(trx, [{ type: 'never', id: '1', userIds: [asha.id] }]); throw new Error('undo'); }).catch(() => {});
    await withTenant({}, (trx) => events.publish(trx, [{ type: 'after', id: '2', userIds: [...Array.from({ length: 400 }, () => crypto.randomUUID()), asha.id] }]));
    await stream.next('after');
    expect(stream.seen.map((e) => e.type)).not.toContain('never');
  });

  it('AC-SA-03-1 a deactivated person is logged out in the page they have open', async () => {
    const admin = await loggedIn(await createStaff(company, 'superadmin'));
    const leaver = await createStaff(company, 'hr');
    const stream = await connect(await loggedIn(leaver));
    await admin.patch(`/company/users/${leaver.id}`, { status: 'deactivated' });
    await stream.next('session.revoked');
    await stream.ends();
  });

  it('is only for people who are logged in, and one person cannot open streams without end', async () => {
    expect((await fetch(`http://127.0.0.1:${server.address().port}/api/v1/events`)).status).toBe(401);
    const client = await loggedIn(await createStaff(company, 'hr'));
    const all = [];
    for (let i = 0; i < 11; i++) all.push((await connect(client)).res.status);
    expect(all).toEqual([...Array(10).fill(200), 204]);
  });

  it('connects again after the database connection is lost, and the pages start over', async () => {
    const messages = [];
    let again;
    const back = new Promise((done) => { again = done; });
    const stop = await listen('reconnect_test', (m) => messages.push(m), again);
    await withTenant({}, (trx) => trx.raw(`select pg_terminate_backend(pid) from pg_stat_activity where query = 'listen "reconnect_test"'`));
    await back;
    await owner.raw(`select pg_notify('reconnect_test', 'hello')`);
    await expect.poll(() => messages).toEqual(['hello']);
    await stop();
  });
});

describe('notifications', () => {
  it('AC-ALL-03-4 marks one or all as read, for this person only and on every device', async () => {
    const meera = await createStaff(company, 'head_hr');
    const [client, phone] = [await loggedIn(meera), await loggedIn(meera)];
    const ctx = { companyId: company.id };
    for (const title of ['One', 'Two', 'Three']) await withTenant(ctx, (trx) => notify(trx, ctx, [meera.id, ravi.id], { type: 'test', title }));
    const { body } = await client.get('/me/notifications');
    expect(body.items.map((n) => n.title)).toEqual(['Three', 'Two', 'One']);
    expect((await phone.get('/me')).body.unreadNotifications).toBe(3);
    expect((await client.post('/me/notifications/read', { ids: [body.items[0].id] })).status).toBe(204);
    expect((await phone.get('/me/notifications?unread=1')).body.total).toBe(2);

    const stream = await connect(phone);
    await client.post('/me/notifications/read', { all: true });
    await stream.next('notification.read');
    expect((await phone.get('/me')).body.unreadNotifications).toBe(0);
    expect((await (await loggedIn(ravi)).get('/me')).body.unreadNotifications).toBe(3);
    // Someone else's cannot be marked.
    const theirs = (await (await loggedIn(ravi)).get('/me/notifications')).body.items[0].id;
    await client.post('/me/notifications/read', { ids: [theirs] });
    expect((await (await loggedIn(ravi)).get('/me')).body.unreadNotifications).toBe(3);
  });
});
