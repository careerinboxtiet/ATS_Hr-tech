import { expect, it } from 'vitest';
import { createCompany, createStaff, loggedIn, publishedCampaign, runJobs, unique } from '../helpers/api.js';
import { CORPUS_500, corpus } from '../helpers/files.js';
import { zip } from '../golden/make.js';

// Several minutes long, so not part of every run: npm run test:bulk
it('500 mixed files all end with a result (12 §8.3)', { timeout: 1_800_000 }, async () => {
  const asha = await loggedIn(await createStaff(await createCompany('Acme'), 'hr'));
  const c = await publishedCampaign(asha);
  const { body } = await asha.upload(`/company/campaigns/${c.id}/bulk-uploads`, { field: 'zip', name: 'all.zip', bytes: zip(corpus(CORPUS_500, unique('b'))) }, { sourceNote: 'Job fair in Pune' });
  const start = Date.now();
  await runJobs('bulk.expand');
  await runJobs('bulk.item', { atOnce: 4 });
  const read = Date.now();
  await runJobs('application.score', { atOnce: 4 });
  console.log(`500 files: read in ${Math.round((read - start) / 1000)} s, scored in ${Math.round((Date.now() - read) / 1000)} s`);
  expect((await asha.get(`/company/bulk-uploads/${body.id}`)).body).toMatchObject({ status: 'finished', total: 500, counts: { done: 420, duplicate: 30, needsAttention: 30, failed: 20 } });
  expect((await asha.get(`/company/campaigns/${c.id}/applications`)).body.total).toBe(420);
});
