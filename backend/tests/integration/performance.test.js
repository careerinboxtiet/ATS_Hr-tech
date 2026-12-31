import { expect, it } from 'vitest';
import { applyTo, candidateWithResume, createCompany, createStaff, loggedIn, multiply, owner, publishedCampaign, skillId } from '../helpers/api.js';

it('AC-HR-04-9 a list of 500 answers in under a second, for HR and for admins', { timeout: 60_000 }, async () => {
  const company = await createCompany('Big');
  const hrUser = await createStaff(company, 'hr');
  const [hr, admin] = [await loggedIn(hrUser), await loggedIn(await createStaff(company, 'superadmin'))];
  const c = await publishedCampaign(hr);
  await multiply(await applyTo(c, await candidateWithResume()), 499);
  const slowest = {};
  for (const [who, client] of Object.entries({ hr, admin })) {
    for (const query of ['', `?skill=${await skillId('Node.js')}&ctc=0-900000`, '?jd=50-&name=person&sort=name_asc&page=2', '/campaigns']) {
      const times = [];
      for (let i = 0; i < 4; i++) {
        const start = performance.now();
        const res = query.startsWith('/') ? await client.get('/company/campaigns') : await client.get(`/company/campaigns/${c.id}/applications${query}`);
        times.push(performance.now() - start);
        expect(res.status).toBe(200);
        if (query === '') expect(res.body).toMatchObject({ total: 500 });
      }
      slowest[`${who} ${query}`] = Math.round(times.sort((a, b) => a - b).at(-1));
    }
  }
  expect(Object.entries(slowest).filter(([, ms]) => ms >= 1000)).toEqual([]);
});
