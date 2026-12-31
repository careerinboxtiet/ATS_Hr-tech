import { execFileSync } from 'node:child_process';
import { apply, as, callApi, expect, logIn, newCandidate, newTitle, publish, test } from './helpers.js';

const theme = (page) => page.locator('html').getAttribute('data-theme');
/** Records the theme at the moment the browser first paints. */
const watchFirstPaint = (page) => page.addInitScript(() => {
  new PerformanceObserver(() => { window.themeAtFirstPaint ??= document.documentElement.dataset.theme; }).observe({ type: 'paint', buffered: true });
});
const boxes = (page) => page.locator('body *:visible').evaluateAll((all) => all.map((el) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return [el.tagName, x, y, width, height].join();
}));

test('AC-ALL-02-1, 2, 4: the theme changes by keyboard, moves nothing, keeps typing, and is there on first paint after a reload', async ({ page }) => {
  await watchFirstPaint(page);
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Rahul Verma');
  await page.getByLabel('Password', { exact: true }).fill('half-typed');
  const select = page.getByLabel('Theme');
  await select.focus();
  await page.waitForTimeout(700); // the entrance has ended
  const before = await boxes(page);
  await page.keyboard.press('d');
  await expect.poll(() => theme(page)).toBe('glass-dark');
  expect(await boxes(page)).toEqual(before);
  await expect(page.getByLabel('Full name')).toHaveValue('Rahul Verma');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('half-typed');

  await page.reload();
  await expect.poll(() => page.evaluate(() => window.themeAtFirstPaint)).toBe('glass-dark');
  await expect(select).toHaveValue('glass-dark');
});

test('AC-ALL-02-3: a saved theme follows the user to another browser', async ({ page }) => {
  await logIn(page, 'divya@beta.test');
  await expect(page).toHaveURL('/app');
  expect(await callApi(page, 'PATCH', '/me', { theme: 'glass-dark' })).toBe(200);
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await logIn(page, 'divya@beta.test');
  await expect(page).toHaveURL('/app');
  expect(await theme(page)).toBe('glass-dark');
  await watchFirstPaint(page);
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.themeAtFirstPaint)).toBe('glass-dark');
});

/** What a screen reader would trip over, from the browser's own accessibility tree. Contrast is checked by scripts/check-contrast.js. */
async function readingProblems(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const NAMED = ['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'spinbutton', 'image', 'img', 'dialog', 'navigation', 'DateTime', 'Date'];
  const unnamed = nodes.filter((n) => !n.ignored && NAMED.includes(n.role?.value) && !n.name?.value?.trim()).map((n) => `no name: ${n.role.value}`);
  return [...unnamed, ...await page.evaluate(() => {
    const found = [];
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) found.push(`id used twice: ${id}`);
    const levels = [...document.querySelectorAll('h1, h2, h3, h4')].filter((h) => h.checkVisibility()).map((h) => Number(h.tagName[1]));
    if (levels.filter((l) => l === 1).length !== 1) found.push('not exactly one h1');
    levels.forEach((l, i) => { if (i && l > levels[i - 1] + 1) found.push(`h${levels[i - 1]} is followed by h${l}`); });
    if (!document.title || !document.documentElement.lang || document.querySelectorAll('main').length !== 1) found.push('title, language or main is missing');
    return found;
  })];
}

/** Opens every page at five widths: nothing scrolls sideways, and on a phone everything to press is 44 px high. 320 px is also what 400% zoom gives a laptop. */
async function checkWidths(browser, paths, storageState) {
  for (const width of [320, 360, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: true, isMobile: width === 360, reducedMotion: 'reduce', storageState });
    for (const path of paths) {
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).waitFor();
      if (path !== '/dev/components') await expect(page.locator('.skeleton')).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect.soft(overflow, `${path} at ${width}`).toBeLessThanOrEqual(0);
      if (width === 1440 && path !== '/dev/components') expect.soft(await readingProblems(page), `${path} for a screen reader`).toEqual([]);
      if (width !== 360) continue;
      // A tick box counts with its label, because the whole label can be pressed. A file input is hidden behind its label, which looks like a button.
      const small = await page.locator('button:visible, input:visible, select:visible, textarea:visible').evaluateAll((list) =>
        list.filter((el) => ((['checkbox', 'file'].includes(el.type) && el.labels[0]) || el).getBoundingClientRect().height < 44).map((el) => el.outerHTML.slice(0, 120)));
      expect.soft(small, `${path} touch targets`).toEqual([]);
    }
    await page.close();
  }
}

test('public pages fit every width, with touch targets of 44 px', async ({ browser }) => {
  test.setTimeout(120_000);
  await checkWidths(browser, ['/', '/login', '/signup', '/forgot-password', '/reset-password?token=x', '/accept-invite?token=x', '/jobs', '/privacy', '/credits', '/dev/components']);
});

test('pages for leaders fit every width, with touch targets of 44 px', async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await as(browser, 'sanjay@acme.test');
  await checkWidths(browser, ['/app', '/app/candidates', '/app/candidates?tab=top', '/app/tasks', '/app/team', '/app/users', '/app/skills', '/app/audit-log', ...['weights', 'email', 'templates', 'privacy'].map((s) => `/app/settings/${s}`)], await admin.context().storageState());
});

test('pages for the Platform Owner fit every width, with touch targets of 44 px', async ({ browser }) => {
  test.setTimeout(180_000);
  const owner = await as(browser, 'pooja@platform.test');
  const title = newTitle();
  const { apply: path } = await publish(await as(browser, 'asha@acme.test'), title);
  const candidate = await as(browser, null);
  await newCandidate(candidate);
  await apply(candidate, path);
  await owner.goto('/platform/campaigns');
  await owner.getByRole('link', { name: title }).click();
  const [campaign, person] = [new URL(owner.url()).pathname, await owner.locator('tbody a').first().getAttribute('href', { timeout: 20_000 })];
  await checkWidths(browser, ['/platform', '/platform/companies', '/platform/campaigns', campaign, person, '/platform/skills', '/platform/unknown-terms', '/platform/audit-log'], await owner.context().storageState());
});

test('staff and candidate pages fit every width, with touch targets of 44 px', async ({ browser }, info) => {
  test.setTimeout(300_000);
  // Not Asha: this opens so many pages that together with the other tests she would reach her limit of requests.
  const hr = await as(browser, 'ravi@acme.test');
  const { list, apply: path } = await publish(hr, newTitle());
  const person = await as(browser, null);
  await newCandidate(person);
  await apply(person, path);
  await person.getByRole('link', { name: 'View my application' }).click();
  await person.waitForURL(/applications\/./);
  await hr.goto(list);
  await hr.getByRole('link', { name: 'Rahul Verma' }).click({ timeout: 30_000 });
  await hr.waitForURL(/applications\//);
  const candidate = hr.url();
  await hr.goto(list.replace('/candidates', '/uploads/new'));
  await hr.getByLabel('Where did these resumes come from?').fill('Job fair in Pune');
  const zip = info.outputPath('resumes.zip');
  execFileSync('node', ['../backend/scripts/make-corpus.js', zip]);
  await hr.getByLabel('Choose resumes').setInputFiles(zip);
  await hr.getByRole('button', { name: 'Start upload' }).click();
  await hr.getByText('20 files read.').waitFor({ timeout: 90_000 });
  const upload = hr.url();
  const at = (page) => { const { pathname, search } = new URL(page.url()); return pathname + search; };
  const campaign = new URL(list).pathname.replace('/candidates', '');
  await checkWidths(browser, [path, '/me/applications', at(person), '/me/checker', '/me/profile', '/me/profile?section=resume', '/me/profile?section=privacy'], await person.context().storageState());
  await checkWidths(browser, ['/app', '/app/tasks', '/app/campaigns', '/app/campaigns/new', new URL(candidate).pathname, new URL(upload).pathname, ...['candidates', 'board', 'needs-attention', 'uploads/new', 'details', 'edit?step=skills', 'edit?step=weights', 'edit?step=dates'].map((p) => `${campaign}/${p}`)], await hr.context().storageState());
});
