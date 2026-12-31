import { apply, as, expect, jdText, logIn, newCandidate, newTitle, pageHeading, publish, test } from './helpers.js';

test('AC-HR-01-1, 4: the form suggests skills and years from the job description, and weights must total 100', async ({ page }) => {
  await logIn(page, 'asha@acme.test');
  await page.getByRole('link', { name: 'Campaigns' }).click();
  await page.getByRole('link', { name: 'New campaign' }).first().click();
  await page.getByLabel('Job description').fill(jdText('nodejs-developer'));
  await page.getByLabel('Job title').fill(newTitle());
  await page.getByRole('button', { name: 'Continue' }).click();

  const group = (name) => page.locator('.skill-group', { has: page.getByRole('heading', { name }) });
  for (const skill of ['Node.js', 'Express', 'PostgreSQL', 'Git']) await expect(group('Required skills').getByText(skill, { exact: true })).toBeVisible();
  for (const skill of ['Docker', 'React']) await expect(group('Preferred skills').getByText(skill, { exact: true })).toBeVisible();
  await expect(page.getByLabel('At least, in years')).toHaveValue('3');
  await page.getByLabel('Add a skill').fill('kuber');
  await page.getByRole('button', { name: 'Kubernetes', exact: true }).click();
  await expect(group('Required skills').getByText('Kubernetes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await page.getByLabel('Hard skills').fill('35');
  await expect(page.getByText('95 of 100, 5 left to give')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByLabel('Closes at the end of')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish campaign' })).toBeDisabled();
  await expect(page.getByText('Weights must total 100.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByLabel('Hard skills').fill('40');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('button', { name: 'Publish campaign' }).click();
  await expect(page.getByText('Campaign published.')).toBeVisible();
  await expect(page.getByRole('link', { name: /\/jobs\// })).toBeVisible();
});

test('A job is filled: find, apply, rank, evidence, stages, conflict, withdraw', async ({ page: hr, browser }) => {
  test.setTimeout(150_000);
  const title = newTitle();
  await logIn(hr, 'asha@acme.test');
  await hr.waitForURL('/app');
  const { list, apply: path } = await publish(hr, title);

  const person = await as(browser, null);
  await person.goto('/jobs');
  await person.getByLabel('Job title or skill').fill(title);
  await person.getByRole('link', { name: title }).click();
  await expect(pageHeading(person, title)).toBeVisible();
  await newCandidate(person);
  await apply(person, path);
  // AC-CA-05-4: one application per job.
  await person.goto(path);
  await expect(person.getByText(/^You applied for this job on/)).toBeVisible();
  await person.getByRole('link', { name: 'View application' }).click();
  await expect(person.getByRole('img', { name: /^JD Match, \d+ out of 100$/ })).toBeVisible({ timeout: 20_000 });
  await expect(person.getByText('This score helps the hiring team. It does not decide the result.')).toBeVisible();

  // AC-HR-05-1: the evidence is the exact words of the resume.
  await hr.goto(list);
  await hr.getByRole('link', { name: 'Rahul Verma' }).click();
  await hr.getByText('Hard skills').click();
  await hr.getByRole('button', { name: /^Node\.js/ }).click();
  await expect(hr.locator('mark.mark--found')).toHaveText('Node.js');
  await expect(hr.locator('mark.mark--found')).toBeInViewport();

  // AC-HR-06-6: Meera moves the same person after Asha opened the page.
  const head = await as(browser, 'meera@acme.test');
  await head.goto(hr.url());
  const move = async (page, to) => { await page.getByRole('button', { name: 'Move Rahul Verma to another stage' }).click(); await page.getByRole('button', { name: to, exact: true }).click(); };
  const stage = (page) => page.locator('.review__who .chip');
  await move(head, 'Shortlisted');
  await expect(stage(head)).toHaveText('Shortlisted');
  await move(hr, 'Screened');
  await expect(hr.getByRole('alert')).toContainText("Meera Iyer moved this candidate to Shortlisted");
  await expect(stage(hr)).toHaveText('Shortlisted');

  // AC-CA-06-3: nothing changes for the candidate until the dialog is confirmed.
  await move(hr, 'Selected');
  await expect(hr.getByRole('dialog', { name: 'Select Rahul Verma?' })).toBeVisible();
  await hr.getByRole('button', { name: 'Cancel' }).click();
  await expect(stage(hr)).toHaveText('Shortlisted');

  await hr.getByRole('link', { name: 'Notes' }).click();
  await hr.getByLabel('New note').fill('Strong on payments.');
  await hr.getByRole('button', { name: 'Add note' }).click();
  await expect(hr.getByText(/^You, .*private$/)).toBeVisible();
  await hr.getByRole('link', { name: 'History' }).click();
  await expect(hr.getByText('Meera Iyer moved them from Applied to Shortlisted')).toBeVisible();

  // AC-CA-08-1
  await person.reload();
  await expect(person.locator('.timeline')).toContainText('Shortlisted');
  await expect(person.getByText('Strong on payments.')).toHaveCount(0);
  await person.getByRole('button', { name: 'Withdraw' }).click();
  await person.getByRole('dialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect(person.getByText('Application withdrawn.')).toBeVisible();
  await expect(person.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
  await hr.reload();
  await expect(stage(hr)).toHaveText('Withdrawn');
  await expect(hr.getByRole('button', { name: /^Move Rahul/ })).toHaveCount(0);
  // AC-HR-04-7
  await hr.goto(list);
  await expect(hr.getByRole('link', { name: 'Rahul Verma' })).toHaveCount(0);
});

test('AC-HR-04-1, 4, AC-HR-05-9, AC-HR-06-2, AC-HR-03-3: ranking, Back, J and K, the board and older rules', async ({ page: hr, browser }) => {
  test.setTimeout(150_000);
  await logIn(hr, 'asha@acme.test');
  await hr.waitForURL('/app');
  const { list, apply: path } = await publish(hr, newTitle());
  for (const [name, file] of [['Rahul Verma', '01-rahul-right.pdf'], ['Meena Joshi', '02-meena-right.pdf']]) {
    const person = await as(browser, null);
    await newCandidate(person, name);
    await apply(person, path, { file });
    await person.context().close();
  }
  await hr.goto(list);
  const rows = hr.locator('tbody tr');
  await expect(async () => { await hr.reload(); await expect(rows).toHaveCount(2, { timeout: 2000 }); }).toPass({ timeout: 30_000 });
  await expect(rows.first().getByRole('rowheader')).toHaveText('Rahul Verma');

  // Back brings the same filters, and the list goes on with J and K.
  await hr.getByLabel('Sort').selectOption({ label: 'Newest first' });
  await hr.getByLabel('Search name').fill('a');
  await expect(hr).toHaveURL(/name=a/);
  await expect(hr.getByRole('list', { name: 'Filters in use' })).toBeVisible();
  const url = hr.url();
  await rows.first().getByRole('link').click();
  const first = await hr.getByRole('heading', { level: 1 }).textContent();
  await expect(hr.getByText('1 of 2')).toBeVisible();
  await hr.keyboard.press('j');
  await expect(hr.getByText('2 of 2')).toBeVisible();
  await expect(hr.getByRole('heading', { level: 1 })).not.toHaveText(first);
  await hr.keyboard.press('j');
  await expect(hr.getByText('2 of 2')).toBeVisible();
  await hr.goBack();
  await expect(hr).toHaveURL(url);
  await expect(hr.getByLabel('Search name')).toHaveValue('a');
  await hr.getByRole('button', { name: 'Clear all' }).click();
  await expect(hr).not.toHaveURL(/name=/);

  // The board, with the keyboard only.
  await hr.getByRole('link', { name: 'Board', exact: true }).click();
  await hr.getByRole('button', { name: 'Move Rahul Verma to another stage' }).press('Enter');
  await hr.getByRole('button', { name: 'Screened', exact: true }).press('Enter');
  await expect(hr.getByText('Rahul Verma moved to Screened.')).toBeVisible();

  // A new rule leaves the old scores in place until someone asks.
  await hr.getByRole('link', { name: 'Edit' }).click();
  await hr.getByRole('link', { name: 'Skills and rules' }).click();
  await hr.getByLabel('Add a skill').fill('Kubernetes');
  await hr.getByRole('button', { name: 'Kubernetes', exact: true }).click();
  await hr.getByRole('button', { name: 'Save changes' }).click();
  await expect(hr.getByRole('dialog', { name: 'Scores may change. Re-score everyone now?' })).toBeVisible();
  await hr.getByRole('button', { name: 'Later' }).click();
  await hr.goto(list);
  await expect(hr.getByText('Older rules', { exact: true })).toHaveCount(2);
  await hr.getByRole('button', { name: 'Re-score all' }).click();
  await expect(hr.getByText('Older rules', { exact: true })).toHaveCount(0, { timeout: 30_000 });
});

test('AC-CA-01-1, 2, AC-HR-02-2: public jobs on a phone, and a link-only job stays out of the list', async ({ page: hr, browser }) => {
  await logIn(hr, 'asha@acme.test');
  await hr.waitForURL('/app');
  const [open, hidden] = [newTitle(), newTitle()];
  const { apply: openPath } = await publish(hr, open);
  const { apply: hiddenPath } = await publish(hr, hidden, { visibility: 'link_only' });
  const phone = await as(browser, null, { viewport: { width: 360, height: 740 } });
  await phone.goto('/jobs');
  const search = phone.getByLabel('Job title or skill');
  await search.fill(hidden);
  await expect(phone.getByRole('link', { name: hidden })).toHaveCount(0);
  await search.fill(open);
  await expect(phone.getByRole('link', { name: open })).toBeVisible();
  await phone.goto(openPath);
  const action = phone.getByRole('link', { name: 'Apply', exact: true });
  await expect(action).toBeInViewport();
  await phone.mouse.wheel(0, 2000);
  await expect(action).toBeInViewport();
  await expect(phone.locator('meta[name=robots]')).toHaveCount(0);
  await phone.goto(hiddenPath);
  await expect(pageHeading(phone, hidden)).toBeVisible();
  await expect(phone.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
});
