import { readFileSync } from 'node:fs';
import { apply, as, expect, logIn, newCandidate, newTitle, pageHeading, PASSWORD, publish, test } from './helpers.js';

const row = (page, name) => page.getByRole('row').filter({ hasText: name });

test('CA-07: someone downloads their data, takes back consent for one job and deletes the account, and the company stops seeing them', async ({ page: person, browser }) => {
  test.setTimeout(180_000);
  const hr = await as(browser, 'asha@acme.test');
  const [first, second] = [newTitle(), newTitle()];
  const jobs = [await publish(hr, first), await publish(hr, second)];
  const email = await newCandidate(person, 'Tara Iyer');
  await apply(person, jobs[0].apply);
  await apply(person, jobs[1].apply, { saved: true });
  await person.goto('/me/profile');
  await person.getByRole('link', { name: 'Privacy', exact: true }).click();

  const [download] = await Promise.all([person.waitForEvent('download'), person.getByRole('link', { name: 'Download my data' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  expect(readFileSync(await download.path()).subarray(0, 2).toString()).toBe('PK');

  await row(person, first).getByRole('button', { name: /^Take back/ }).click();
  await person.getByRole('dialog').getByRole('button', { name: 'Take back consent' }).click();
  await expect(row(person, first).getByRole('button')).toHaveCount(0);
  await hr.goto(`${jobs[0].list}?stage=withdrawn`);
  await expect(hr.getByText('Consent withdrawn').first()).toBeVisible();

  await person.getByRole('button', { name: 'Delete my account' }).click();
  const dialog = person.getByRole('dialog', { name: 'Delete your account?' });
  await dialog.getByLabel('Your password').fill('not-my-password');
  await dialog.getByRole('button', { name: 'Delete my account' }).click();
  await expect(dialog.getByLabel('Your password')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Your password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Delete my account' }).click();
  await expect(person).toHaveURL('/jobs');
  await expect(person.getByText(/^Your account is deleted/)).toBeVisible();
  await logIn(person, email);
  await expect(person.getByRole('alert')).toBeVisible();

  await hr.goto(`${jobs[1].list}?stage=withdrawn`);
  await expect(pageHeading(hr, second)).toBeVisible();
  await expect(hr.getByRole('row')).toHaveCount(2);
  await expect(hr.getByText('Tara Iyer')).toHaveCount(0);
});
