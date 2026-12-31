import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';

export { expect };
export const PASSWORD = 'password-for-dev';
export const newEmail = (name) => `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`;

// Each test comes from its own address, so the per-address limits do not add up across a run.
const byte = () => Math.floor(Math.random() * 254) + 1;
export const freshAddress = () => ({ extraHTTPHeaders: { 'X-Forwarded-For': `10.${byte()}.${byte()}.${byte()}` } });
export const test = base.extend({ extraHTTPHeaders: async ({}, use) => use(freshAddress().extraHTTPHeaders) });

const mailpit = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** Waits for the newest email to this address and returns the path of the link in it. */
export async function linkFor(email, path) {
  let link;
  await expect.poll(async () => {
    const found = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    for (const { ID } of found.messages) {
      const { Text } = await (await fetch(`${mailpit}/api/v1/message/${ID}`)).json();
      link = Text.match(new RegExp(`${path}\\?token=[\\w-]+`))?.[0];
      if (link) return true;
    }
    return false;
  }, { message: `an email to ${email} with a ${path} link`, timeout: 20_000 }).toBe(true);
  return link;
}

export async function logIn(page, email, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

export async function logOut(page, name) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** Calls the API as the logged-in user, for steps whose screens come in later phases. */
export const callApi = (page, method, path, body) =>
  page.evaluate(async ({ method, path, body }) => {
    const { csrfToken } = await (await fetch('/api/v1/me')).json();
    const res = await fetch(`/api/v1${path}`, {
      method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify(body),
    });
    return res.status;
  }, { method, path, body });

export const pageHeading = (page, name) => page.getByRole('heading', { level: 1, name });

export async function confirmEmail(page, email) {
  await page.goto(await linkFor(email, '/verify-email'));
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Confirm email' }).click();
}

/** Signs up, confirms by email and leaves the page logged in. */
export async function newCandidate(page, fullName = 'Rahul Verma') {
  const email = newEmail(fullName.split(' ')[0].toLowerCase());
  await page.goto('/login');
  expect(await callApi(page, 'POST', '/auth/signup', { fullName, email, password: PASSWORD })).toBeLessThan(300);
  await confirmEmail(page, email);
  await expect(page).toHaveURL('/me/applications');
  return email;
}

const golden = '../backend/tests/golden';
export const resumeFile = (name) => `${golden}/resumes/${name}`;
export const jdText = (name) => readFileSync(`${golden}/jds/${name}.txt`, 'utf8');

export const newTitle = () => `Node.js Developer ${crypto.randomUUID().slice(0, 6)}`;

/** A page of another person, in a browser of their own. */
export async function as(browser, email, options) {
  const page = await (await browser.newContext({ ...freshAddress(), ...options })).newPage();
  if (email) { await logIn(page, email); await page.waitForURL(/\/(app|me|platform)/); }
  return page;
}

/** Fills the campaign form to the end and returns where the campaign is and its apply path. */
export async function publish(page, title, { visibility } = {}) {
  await page.goto('/app/campaigns/new');
  await page.getByLabel('Job description').fill(jdText('nodejs-developer'));
  await page.getByLabel('Job title').fill(title);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Required skills' })).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByLabel('Hard skills').waitFor();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  if (visibility) await page.getByLabel('Who can find it').selectOption(visibility);
  await page.getByRole('button', { name: 'Publish campaign' }).click();
  const link = page.getByRole('link', { name: /\/jobs\// });
  await expect(link).toBeVisible();
  return { list: page.url().replace('/details', '/candidates'), apply: new URL(await link.getAttribute('href')).pathname };
}

export async function apply(page, path, { file = '01-rahul-right.pdf', saved = false, notice = '30' } = {}) {
  await page.goto(path);
  await page.getByRole('link', { name: 'Apply', exact: true }).click();
  if (!saved) await page.getByLabel('Choose a file').setInputFiles(resumeFile(file));
  await page.getByRole('button', { name: 'Next', exact: true }).click({ timeout: 20_000 });
  await page.getByRole('button', { name: 'These details are right' }).click();
  await page.getByLabel('Notice period').selectOption(notice);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel(/^I agree/).check();
  await page.getByRole('button', { name: 'Send application' }).click();
  await expect(pageHeading(page, 'Application sent')).toBeFocused();
}
