import { docx } from '../../backend/tests/golden/make.js';
import { people } from '../../backend/tests/golden/people.js';
import { apply, as, expect, jdText, linkFor, logIn, newCandidate, newEmail, newTitle, pageHeading, PASSWORD, publish, test } from './helpers.js';

const row = (page, name) => page.getByRole('row').filter({ hasText: name });
const menu = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
const REASON = 'The company asked why this score is so low';

test('PO-01, PO-02: a new company starts, a candidate is opened only with a reason the company can read, and suspending locks everyone out', async ({ page: owner, browser }) => {
  test.setTimeout(180_000);
  const tag = crypto.randomUUID().slice(0, 8);
  const [name, email] = [`Sahyadri Foods ${tag}`, newEmail('leela')];
  await logIn(owner, 'pooja@platform.test');
  await expect(pageHeading(owner, 'Activity')).toBeVisible();
  await menu(owner, 'Companies');
  await owner.getByRole('button', { name: 'New company' }).click();
  const dialog = owner.getByRole('dialog', { name: 'New company' });
  await dialog.getByLabel('Company name').fill(name);
  await dialog.getByLabel('Short name').fill('acme');
  await dialog.getByLabel('Full name').fill('Leela Nair');
  await dialog.getByLabel('Work email').fill(email);
  await dialog.getByRole('button', { name: 'Create and invite' }).click();
  await expect(dialog.getByLabel('Short name')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Short name').fill(`sahyadri-${tag}`);
  await dialog.getByRole('button', { name: 'Create and invite' }).click();
  await expect(row(owner, name)).toContainText('Active');

  const admin = await as(browser, null);
  await admin.goto(await linkFor(email, '/accept-invite'));
  await admin.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await admin.getByRole('button', { name: 'Join company' }).click();
  await admin.waitForURL('/app');
  const title = newTitle();
  const { apply: path } = await publish(admin, title);
  const person = await as(browser, null);
  await newCandidate(person);
  await apply(person, path);

  // AC-PO-02-1: the list has no names, and nothing about the person arrives before the reason.
  await row(owner, name).getByRole('link', { name }).click();
  await owner.getByRole('link', { name: title }).click();
  await expect(pageHeading(owner, title)).toBeVisible();
  await expect(owner.getByText('Rahul')).toHaveCount(0);
  await owner.getByRole('link', { name: 'Applicant 1' }).click();
  await owner.getByLabel('Reason').fill('Why?');
  await owner.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(owner.getByLabel('Reason')).toHaveAttribute('aria-invalid', 'true');
  await expect(owner.getByText('Rahul')).toHaveCount(0);
  await owner.getByLabel('Reason').fill(REASON);
  await owner.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(pageHeading(owner, 'Rahul Verma')).toBeFocused();
  await expect(owner.locator('.resume-text, .review canvas').first()).toBeVisible();
  for (const action of ['Move Rahul Verma to another stage', 'Email', 'Add note', 'Download']) await expect(owner.getByRole('button', { name: action, exact: true })).toHaveCount(0);
  await owner.reload();
  await expect(owner.getByLabel('Reason')).toBeVisible();

  await menu(admin, 'Audit log');
  const entry = row(admin, 'Opened a candidate for the platform');
  await expect(entry).toHaveCount(1);
  await entry.getByRole('button', { name: /^Details/ }).click();
  await expect(admin.getByRole('dialog')).toContainText(REASON);
  await admin.keyboard.press('Escape');

  // AC-PO-01-2
  await menu(owner, 'Companies');
  await owner.getByLabel('Search name').fill(name);
  await owner.getByRole('button', { name: `Change ${name}` }).click();
  await owner.getByRole('button', { name: 'Suspend' }).click();
  await owner.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click();
  await expect(row(owner, name)).toContainText('Suspended');
  await expect(admin).toHaveURL(/\/login/, { timeout: 10_000 });
  await logIn(admin, email);
  await expect(admin.getByRole('alert')).toBeVisible();
  await owner.getByRole('button', { name: `Change ${name}` }).click();
  await owner.getByRole('button', { name: 'Reactivate' }).click();
  await expect(row(owner, name)).toContainText('Active');
  await logIn(admin, email);
  await admin.waitForURL('/app');
});

test('PO-03: a word from a resume becomes a shared skill, and the next resume is read with it', async ({ page: owner, browser }) => {
  test.setTimeout(120_000);
  const word = `Zorb${crypto.randomUUID().replace(/\W|\d/g, '').slice(0, 6)}ql`;
  const file = (name) => ({ name: `${name}.docx`, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx({ ...people.rahul, title: name, skills: { Tools: ['Git', word] } }) });
  const person = await as(browser, null);
  await newCandidate(person);
  await person.goto('/me/profile?section=resume');
  const upload = async (name) => { await person.locator('input[type=file]').setInputFiles(file(name)); await expect(person.getByText(`${name}.docx`, { exact: true })).toBeVisible({ timeout: 20_000 }); };
  await upload('first');

  await logIn(owner, 'pooja@platform.test');
  await menu(owner, 'Unknown words');
  await owner.getByRole('button', { name: `New skill from ${word.toLowerCase()}` }).click({ timeout: 20_000 });
  const dialog = owner.getByRole('dialog');
  await dialog.getByLabel('Name').fill(word);
  await dialog.getByRole('button', { name: 'Add skill' }).click();
  await expect(owner.getByText(`${word} is in the shared list.`)).toBeVisible();
  await menu(owner, 'Shared skills');
  await owner.getByLabel('Search').fill(word);
  await expect(row(owner, word)).toHaveCount(1);

  await person.goto('/me/checker');
  await person.getByRole('button', { name: 'Replace resume' }).click();
  await person.getByLabel('Choose a file').setInputFiles(file('second'));
  await expect(person.getByText('second.docx', { exact: true })).toBeVisible({ timeout: 20_000 });
  await person.getByLabel('Job description').fill(`${jdText('nodejs-developer')}\nMust have: ${word}`);
  await person.getByRole('button', { name: 'Check my resume' }).click();
  await person.getByRole('link', { name: 'Skills', exact: true }).click({ timeout: 20_000 });
  await expect(person.getByRole('heading', { name: 'The job asks for' })).toBeVisible();
  await expect(person.getByRole('listitem').filter({ hasText: word })).toContainText('Listed only');
});
