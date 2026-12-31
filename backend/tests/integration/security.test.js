import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
import { API_ROUTES } from '#src/app.js';
import { config } from '#src/config/index.js';
import { withTenant } from '#src/db/tenant.js';
import { app, createCandidate, loggedIn, PASSWORD, unique } from '../helpers/api.js';

const changing = Object.entries(API_ROUTES).flatMap(([mount, router]) =>
  router.stack.filter((l) => l.route).flatMap((l) =>
    Object.keys(l.route.methods).filter((m) => m !== 'get').map((m) => [m, `/api/v1${mount}${l.route.path}`.replace(':id', 'x')])));

it('AC-X-5 every changing route refuses a missing or wrong CSRF token, and a foreign Origin', async () => {
  const { cookie } = await loggedIn(await createCandidate());
  expect(changing.length).toBeGreaterThanOrEqual(10);
  for (const [method, path] of changing) {
    const send = (headers) => request(app)[method](path).set(headers).send({});
    const answers = [
      await send({ Cookie: cookie, Origin: config.APP_URL }),
      await send({ Cookie: cookie, Origin: config.APP_URL, 'X-CSRF-Token': 'wrong' }),
      await send({ Origin: 'https://evil.example' }),
      await send({}),
    ];
    for (const res of answers) expect([path, res.status, res.body.error?.code]).toEqual([path, 403, 'CSRF_FAILED']);
  }
});

it('sets safe headers and cookie flags', async () => {
  const user = await createCandidate();
  const res = await request(app).post('/api/v1/auth/login').set('Origin', config.APP_URL).send({ email: user.email, password: PASSWORD });
  expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/);
  expect(res.headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(res.headers['x-powered-by']).toBeUndefined();
});

it('AC-ALL-04-3 answers bad requests and unknown pages in plain words', async () => {
  const badJson = await request(app).post('/api/v1/auth/login').set('Origin', config.APP_URL).type('json').send('{"email":');
  expect(badJson.body.error).toMatchObject({ code: 'VALIDATION_FAILED', message: "We couldn't read this request." });
  const missing = await request(app).get('/api/v1/nope');
  expect(missing.status).toBe(404);
  expect(missing.body.error.requestId).toBe(missing.headers['x-request-id']);
});

it('refuses the null character, which the database cannot store', async () => {
  const client = await loggedIn(await createCandidate());
  const res = await client.patch('/me', { fullName: 'Ra\0hul' });
  expect([res.status, res.body.error.code]).toEqual([400, 'VALIDATION_FAILED']);
});

it('a database error says nothing about the values', async () => {
  const error = await withTenant({}, (trx) => trx('users').insert({ id: randomUUID(), email: 'private@example.com', full_name: 'Private Person' })).catch((err) => err);
  expect(error.message).toContain('row-level security');
  expect(error.message).not.toContain('private@example.com');
});

it('the limits count the person, not the session', async () => {
  const user = await createCandidate();
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await (await loggedIn(user)).post('/candidate/deletion-request', { confirm: true, password: 'wrong' })).status);
  expect(tries).toEqual([400, 400, 400, 400, 400, 429]);
});

it('AC-X-6 real server logs hold no email, password or token', async () => {
  const port = '3199';
  const server = spawn(process.execPath, ['src/server.js'], { env: { ...process.env, LOG_LEVEL: 'trace', API_PORT: port } });
  let logs = '';
  server.stdout.on('data', (d) => { logs += d; });
  server.stderr.on('data', (d) => { logs += d; });
  try {
    await expect.poll(() => logs, { timeout: 45_000 }).toContain('api ready');
    const email = `${unique('private')}@example.com`;
    const post = (path, body) => fetch(`http://localhost:${port}/api/v1${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.APP_URL, Cookie: 'sid=cookie-secret' }, body: JSON.stringify(body),
    });
    await post('/auth/signup', { email, password: 'secret-password', fullName: 'Private Person' });
    await post('/auth/signup', { email, password: 'secret-password', fullName: 'Private Person' });
    await post('/auth/login', { email, password: 'secret-password' });
    await fetch(`http://localhost:${port}/api/v1/auth/invite?token=secret-token`);
    await expect.poll(() => logs).toContain('/auth/invite');
    for (const secret of [email, 'secret-password', 'Private Person', 'secret-token', 'cookie-secret']) expect(logs).not.toContain(secret);
  } finally {
    server.kill();
  }
}, 60_000);
