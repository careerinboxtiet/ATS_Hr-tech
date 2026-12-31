// Demo campaigns with applicants, made through the running API and worker (npm run dev), so every rule of the real thing applies.
// Needs `npm run seed` first. Development only; the resumes are the made-up ones the tests use.
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { config } from '#src/config/index.js';

if (config.NODE_ENV !== 'development') throw new Error('Demo data is for development only.');
const PASSWORD = 'password-for-dev';
const golden = (path) => readFileSync(new URL(`../tests/golden/${path}`, import.meta.url));
const day = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + offset * 86_400_000));

const CAMPAIGNS = [
  { jd: 'nodejs-developer', extra: { department: 'Engineering', location: 'Pune', openings: 2, endDate: day(18) },
    resumes: ['01-rahul-right.pdf', '36-divya-right.pdf', '03-farah-right.pdf', '04-arjun-right.pdf', '16-ananya-canva.pdf', '06-tenzin-right.pdf', '34-kavita-right.pdf', '55-rahul-docx.docx'] },
  { jd: 'sales-executive', extra: { department: 'Sales', location: 'Mumbai', openings: 4, endDate: day(40) }, resumes: ['02-meena-right.pdf', '07-pooja-right.pdf', '33-sneha-right.pdf'] },
  { jd: 'fresher-java-trainee', extra: { location: 'Bengaluru', openings: 10, endDate: day(6), visibility: 'link_only' }, resumes: [] },
];

/** One browser: its own address (the limits count per address), cookie and CSRF token. */
async function logIn(email) {
  const headers = { Origin: config.APP_URL, 'X-Forwarded-For': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` };
  async function send(method, path, body) {
    const isForm = body instanceof FormData;
    const res = await fetch(`http://localhost:${config.API_PORT}/api/v1${path}`, { method, headers: { ...headers, ...(body && !isForm && { 'Content-Type': 'application/json' }) }, body: isForm ? body : body && JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(`${method} ${path}: ${JSON.stringify(data?.error ?? res.status)}`), { code: data?.error?.code });
    if (res.headers.getSetCookie()[0]) headers.Cookie = res.headers.getSetCookie()[0].split(';')[0];
    if (data?.csrfToken) headers['X-CSRF-Token'] = data.csrfToken;
    return data;
  }
  await send('POST', '/auth/login', { email, password: PASSWORD });
  return send;
}

async function makeCampaign(asha, { jd, extra }) {
  const jdText = golden(`jds/${jd}.txt`).toString();
  const { skills, titleMatch, problem, ...rules } = await asha('POST', '/company/jd/parse', { jdText });
  const { items } = await asha('GET', `/company/campaigns?q=${encodeURIComponent(rules.title)}`);
  const campaign = items.find((c) => c.title === rules.title && c.status === 'active') ?? await asha('POST', '/company/campaigns', {
    ...rules, ...extra, jdText, skills: skills.map(({ skillId, importance, needsReview }) => ({ skillId, importance, needsReview })), noticePeriodMode: 'required' })
    .then((c) => asha('POST', `/company/campaigns/${c.id}/publish`));
  return campaign.applyUrl.split('/').at(-1);
}

async function apply(slug, noticeVersion, file, i) {
  const name = file.split('-')[1];
  const me = await logIn(`${name}${file.endsWith('docx') ? '.docx' : ''}@example.com`);
  let resume = await me('GET', '/candidate/resume');
  if (!resume.current) {
    const form = new FormData();
    form.append('file', new Blob([golden(`resumes/${file}`)]), file);
    await me('POST', '/candidate/resume', form);
    for (let tries = 0; !resume.current && tries < 60; tries++) { await new Promise((r) => setTimeout(r, 500)); resume = await me('GET', '/candidate/resume'); }
  }
  await me('POST', '/candidate/resume/confirm');
  await me('POST', '/candidate/applications', { campaignSlug: slug, consent: true, noticeVersion, noticePeriodDays: [30, 60, 0, 90, 15][i % 5], currentCtc: 400_000 + i * 90_000, expectedCtc: 600_000 + i * 110_000 })
    .catch((err) => { if (err.code !== 'ALREADY_APPLIED') throw err; });
}

const asha = await logIn('asha@acme.test');
for (const campaign of CAMPAIGNS) {
  const slug = await makeCampaign(asha, campaign);
  const { noticeVersion } = await asha('GET', `/public/campaigns/${slug}`);
  await Promise.all(campaign.resumes.map((file, i) => apply(slug, noticeVersion, file, i)));
  console.log(`${campaign.jd}: ${campaign.resumes.length} applicants, ${config.APP_URL}/jobs/${slug}`);
}
