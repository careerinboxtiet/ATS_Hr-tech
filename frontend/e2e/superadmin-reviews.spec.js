import { apply, as, expect, linkFor, logIn, newCandidate, newEmail, newTitle, pageHeading, PASSWORD, publish, test } from './helpers.js';

const mailpit = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const mailTo = async (email, text) => {
  const { messages } = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
  return messages.filter((m) => m.Subject.includes(text) || m.Snippet.includes(text)).length;
};
const row = (page, name) => page.getByRole('row').filter({ hasText: name });
const openTasks = (page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tasks' }).click();

// Both use Beta, whose people and email settings no other test needs.
test.describe.configure({ mode: 'serial' });

test('A SuperAdmin runs the company: invite, live bell, numbers that match, reassign, message, deactivate', async ({ page: admin, browser }) => {
  test.setTimeout(180_000);
  await logIn(admin, 'divya@beta.test');
  await admin.getByRole('link', { name: 'Users' }).click();
  const email = newEmail('kavya');
  await admin.getByRole('button', { name: 'Invite user' }).click();
  await admin.getByLabel('Full name').fill('Kavya Menon');
  await admin.getByLabel('Work email').fill(email);
  await admin.getByRole('button', { name: 'Send invite' }).click();
  await expect(row(admin, email)).toContainText('Invited');

  const hr = await as(browser, null);
  await hr.goto(await linkFor(email, '/accept-invite'));
  await hr.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await hr.getByRole('button', { name: 'Join company' }).click();
  await hr.waitForURL('/app');
  const title = newTitle();
  const { apply: path } = await publish(hr, title);
  await hr.getByRole('link', { name: 'Dashboard' }).click();
  await expect(hr.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  // AC-ALL-03-1: the bell rises without a reload, within five seconds.
  const person = await as(browser, null);
  await newCandidate(person);
  await apply(person, path);
  await expect(hr.getByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible({ timeout: 5000 });
  await expect(hr.getByRole('article').filter({ hasText: title })).toContainText('1 applicant');
  await hr.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await hr.getByRole('link', { name: `New applicant for ${title}` }).click();
  await expect(pageHeading(hr, 'Rahul Verma')).toBeVisible();
  await expect(hr.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  // AC-SA-01-1: every number opens a list of exactly that many.
  await admin.goto('/app');
  const count = admin.locator('.figures > div').filter({ hasText: 'Applicants' }).getByRole('link');
  const total = Number(await count.textContent());
  await count.click();
  await expect(pageHeading(admin, 'Candidates')).toBeVisible();
  await expect(admin.getByText(`of ${total}`)).toBeVisible();
  await admin.goBack();
  const showAll = admin.getByRole('button', { name: /^Show all/ });
  await admin.getByRole('heading', { name: 'By owner' }).waitFor();
  while (await showAll.count()) await showAll.first().click();
  await row(admin, title).getByRole('link', { name: '1', exact: true }).first().click();
  await expect(admin.getByRole('row')).toHaveCount(2);
  await expect(row(admin, 'Rahul Verma')).toContainText(title);

  await admin.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Team' }).click();
  await row(admin, 'Kavya Menon').last().getByRole('button', { name: /^Message/ }).click();
  await admin.getByLabel('Subject').fill('Welcome to the team');
  await admin.getByLabel('Message', { exact: true }).fill('Please read the new applicants today.');
  await admin.getByRole('button', { name: 'Send message' }).click();
  await expect(admin.getByText('Sent to 1 person.')).toBeVisible();

  // AC-SA-03-1: out at once, and nobody's campaigns are left behind.
  await admin.getByRole('link', { name: 'Users' }).click();
  await admin.getByRole('row').filter({ hasText: email }).getByRole('button', { name: 'Change Kavya Menon' }).click();
  await admin.getByRole('button', { name: 'Deactivate' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(hr).toHaveURL(/\/login/, { timeout: 10_000 });
  const panel = admin.getByRole('dialog', { name: 'Campaigns of Kavya Menon' });
  await expect(panel.getByLabel(title)).toBeChecked();
  await panel.getByLabel('New owner').selectOption({ label: 'Nikhil Shah' });
  await panel.getByRole('button', { name: 'Hand over' }).click();
  await expect(admin.getByText('1 campaign handed over.')).toBeVisible();
  await expect(row(admin, email)).toContainText('Deactivated');

  // AC-SA-07-1: the log has it, with what changed.
  await admin.getByRole('link', { name: 'Audit log' }).click();
  await admin.getByLabel('Action').selectOption({ label: 'Changed the owner' });
  await row(admin, title).getByRole('button', { name: /^Details/ }).click();
  await expect(admin.getByRole('dialog')).toContainText(/Before\s*Owner\s*Kavya Menon\s*After\s*Owner\s*Nikhil Shah/);
});

test('Company email: set up, tested, sent with a stage and from the candidate page, and My Applications changes live', async ({ page: admin, browser }) => {
  test.setTimeout(180_000);
  await logIn(admin, 'divya@beta.test');
  await admin.waitForURL('/app');
  await admin.goto('/app/settings/email');
  await admin.getByLabel('Emails come from').fill('jobs@beta.test');
  await admin.getByLabel('Server').fill('localhost');
  await admin.getByLabel('Port').selectOption('587');
  // Nothing listens on 587 here, so the test must fail and say so.
  await admin.getByRole('button', { name: 'Save email settings' }).click();
  const inbox = newEmail('inbox');
  await admin.getByLabel('To', { exact: true }).fill(inbox);
  await admin.getByRole('button', { name: 'Send test email' }).click();
  await expect(admin.getByText('We could not connect')).toBeVisible({ timeout: 20_000 });
  await admin.getByLabel('Port').selectOption('2525');
  await admin.getByRole('button', { name: 'Save email settings' }).click();
  await expect(admin.getByText('Email settings saved.').last()).toBeVisible();
  await admin.getByLabel('To', { exact: true }).fill(inbox);
  await admin.getByRole('button', { name: 'Send test email' }).click();
  await expect(admin.getByText('It went out.')).toBeVisible();
  expect(await mailTo(inbox, 'Test email from Beta')).toBe(1);

  await admin.getByRole('link', { name: 'Templates' }).click();
  await admin.getByRole('link', { name: 'Shortlisted' }).click();
  await admin.getByLabel('Email', { exact: true }).fill('Hello {{candidate_name}}, your salary is {{salary}}.');
  await admin.getByRole('button', { name: 'Save email' }).click();
  await expect(admin.getByText('There is no field called salary.').first()).toBeVisible();
  await admin.getByLabel('Email', { exact: true }).fill('Hello {{candidate_name}}, good news from {{company_name}}.');
  await admin.getByRole('button', { name: 'Save email' }).click();
  await expect(admin.getByRole('button', { name: 'Restore default' })).toBeVisible();

  const hr = await as(browser, 'nikhil@beta.test');
  const { list, apply: path } = await publish(hr, newTitle());
  const person = await as(browser, null);
  const email = await newCandidate(person);
  await apply(person, path);
  await person.goto('/me/applications');
  await hr.goto(list);
  await hr.getByRole('link', { name: 'Rahul Verma' }).click({ timeout: 30_000 });
  await hr.getByRole('button', { name: 'Move Rahul Verma to another stage' }).click();
  await hr.getByRole('button', { name: 'Shortlisted', exact: true }).click();
  await expect(hr.locator('.review__who .chip')).toHaveText('Shortlisted');
  // The candidate's page is open and nobody touches it.
  await expect(person.locator('.chip')).toHaveText('Shortlisted', { timeout: 5000 });
  await expect.poll(() => mailTo(email, 'good news from Beta'), { timeout: 15_000 }).toBe(1);

  // AC-HR-10-1
  await hr.getByRole('button', { name: 'Email', exact: true }).click();
  const dialog = hr.getByRole('dialog', { name: 'Email Rahul Verma' });
  await dialog.getByLabel('Date and time').fill('2027-01-15T10:30');
  await dialog.getByLabel('Place or link').fill('MG Road office');
  await dialog.getByLabel('Start from').focus();
  await expect(dialog.getByLabel('The email')).toContainText('15 Jan 2027, 10:30 am');
  await expect(dialog.getByLabel('The email')).toContainText('MG Road office');
  await dialog.getByRole('button', { name: 'Send email' }).click();
  await expect(hr.getByText('Email on its way.')).toBeVisible();
  await hr.getByRole('link', { name: 'History' }).click();
  await expect(hr.getByText('Interview invite')).toBeVisible();
  await expect.poll(() => mailTo(email, 'MG Road office'), { timeout: 15_000 }).toBe(1);

  await admin.getByRole('button', { name: 'Restore default' }).click();
  await expect(admin.getByRole('button', { name: 'Restore default' })).toHaveCount(0);
  await admin.getByRole('link', { name: 'Email', exact: true }).click();
  await admin.getByRole('button', { name: 'Remove email settings' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(admin.getByText('Email is not set up.')).toBeVisible();
});

test('A day of work: tasks, pins, search, a new skill and a merge', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await logIn(page, 'nikhil@beta.test');
  await page.waitForURL('/app');
  const title = newTitle();
  await publish(page, title);
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await page.getByRole('link', { name: 'Active', exact: true }).click();
  await page.getByRole('button', { name: `Pin ${title}` }).click();
  await page.getByRole('link', { name: 'Pinned' }).click();
  await expect(page.getByRole('article').filter({ hasText: title })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search campaigns and candidates' }).fill(title);
  await expect(page.getByRole('link', { name: `${title} Campaign` })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(pageHeading(page, title)).toBeVisible();

  // AC-HR-09-1: HR gives tasks only to themselves, so nobody is asked who.
  await openTasks(page);
  const task = `Call the candidate ${title.slice(-6)}`;
  await page.getByRole('button', { name: 'New task' }).click();
  await expect(page.getByLabel('Who does it')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('alert').getByText('Choose a date and time.')).toBeVisible();
  await page.getByLabel('What needs to be done').fill(task);
  await page.getByLabel('Due').fill('2026-01-05T10:00');
  await page.getByLabel(/^Campaign/).selectOption({ label: title });
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Task added.')).toBeVisible();
  await expect(row(page, task)).toHaveCount(0);
  await page.getByRole('link', { name: 'Overdue' }).click();
  await expect(row(page, task)).toContainText(title);
  await page.getByLabel(`Done: ${task}`).click();
  await expect(page.getByText('Task done.')).toBeVisible();
  await page.getByRole('link', { name: 'Done', exact: true }).click();
  await expect(row(page, task)).toBeVisible();

  const admin = await as(browser, 'divya@beta.test');
  await admin.getByRole('link', { name: 'Skills' }).click();
  const skill = `Zoho ${title.slice(-6)}`;
  for (const name of [skill, `${skill} Suite`]) {
    await admin.getByRole('button', { name: 'Add skill' }).click();
    await admin.getByLabel('Name', { exact: true }).fill(name);
    await admin.getByRole('button', { name: 'Save skill' }).click();
    await expect(admin.getByText(`${name} saved.`)).toBeVisible();
  }
  await admin.getByRole('searchbox', { name: 'Search', exact: true }).fill(skill);
  await admin.getByRole('button', { name: `Merge ${skill} Suite into another skill` }).click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByLabel('Skill to keep').fill(skill);
  await dialog.getByRole('button', { name: skill, exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Campaigns that use' })).toHaveCount(2);
  await dialog.getByRole('button', { name: `Merge into ${skill}` }).click();
  await expect(row(admin, `${skill} Suite`)).toHaveCount(1);
  await expect(row(admin, skill)).toHaveCount(1);
  // AC-SA-04-2: a shared skill has nothing to press.
  await admin.getByRole('searchbox', { name: 'Search', exact: true }).fill('PostgreSQL');
  await expect(row(admin, 'Shared list').first()).toBeVisible();
  await expect(row(admin, 'Shared list').getByRole('button')).toHaveCount(0);
});

test('AC-HH-02-2: what a role may not open is not in its menu, and the address gives nothing away', async ({ page }) => {
  await logIn(page, 'meera@acme.test');
  await expect(page.getByRole('link', { name: 'Team' })).toBeVisible();
  for (const name of ['Users', 'Settings', 'Audit log', 'Candidates', 'Skills']) await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
  await page.goto('/app/settings/email');
  await expect(pageHeading(page, "We can't find this page, or you don't have access to it.")).toBeVisible();
});
