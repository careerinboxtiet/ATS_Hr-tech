import { execFileSync } from 'node:child_process';
import { apply, as, expect, logIn, newCandidate, newTitle, pageHeading, publish, test } from './helpers.js';

/** A ZIP of 20 made-up resumes: 15 good, one with the email of another, one twice, a scan, one without email, one that is no PDF. */
function newZip(info) {
  const file = info.outputPath('resumes.zip');
  execFileSync('node', ['../backend/scripts/make-corpus.js', file]);
  return file;
}
/** By file name or by result: of two files that are the same person, either can be read first. */
const row = (page, text) => page.getByRole('row').filter({ hasText: text });

test('AC-HR-08-1, 2, 5, 6: a ZIP is read, sorted into results, and every open file gets a decision', async ({ page }, info) => {
  test.setTimeout(150_000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
  const hr = page;
  await logIn(hr, 'asha@acme.test');
  await hr.waitForURL('/app');
  const { list } = await publish(hr, newTitle());
  await hr.goto(list);
  await hr.getByRole('link', { name: 'Upload resumes' }).first().click();

  // The source comes first: no file can be chosen before it.
  await expect(hr.getByLabel('Choose resumes')).toBeDisabled();
  await hr.getByLabel('Where did these resumes come from?').fill('Job fair in Pune');
  await hr.getByLabel('Choose resumes').setInputFiles(newZip(info));
  await hr.getByRole('button', { name: 'Start upload' }).click();
  await expect(pageHeading(hr, 'Uploaded resumes')).toBeFocused();
  await expect(hr.getByText('20 files read. 15 added.')).toBeVisible({ timeout: 90_000 });
  const tally = (label) => hr.locator('.tally > div', { hasText: label }).locator('dd');
  for (const [label, n] of [['Added', '15'], ['Duplicates', '2'], ['Need attention', '2'], ['Failed', '1']]) await expect(tally(label)).toHaveText(n);

  // One that cannot be used is left out, one without an email gets one.
  await row(hr, 'fake-0.pdf').getByRole('button', { name: /^Leave out/ }).click();
  await expect(row(hr, 'fake-0.pdf').getByRole('button')).toHaveCount(0);
  await row(hr, 'no-email-0.docx').getByRole('button', { name: 'Add' }).click();
  await expect(row(hr, 'no-email-0.docx').getByRole('alert')).toBeVisible();
  await row(hr, 'no-email-0.docx').getByRole('textbox').fill(`found-${crypto.randomUUID().slice(0, 8)}@example.com`);
  await row(hr, 'no-email-0.docx').getByRole('button', { name: 'Add' }).click();
  await expect(row(hr, 'no-email-0.docx').getByRole('link', { name: 'Open candidate' })).toBeVisible();

  // The rest is on the campaign's own list, with both resumes beside each other.
  await hr.goto(list.replace('/candidates', '/needs-attention'));
  await expect(hr.getByRole('link', { name: 'Needs attention 3' })).toBeVisible();
  await row(hr, 'Same email address as').getByRole('button', { name: /^Compare/ }).click();
  const dialog = hr.getByRole('dialog');
  await expect(dialog.getByRole('region', { name: 'Existing resume' })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'New resume' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Use new' }).click();
  await expect(hr.getByText('We now use the new resume.', { exact: false })).toBeVisible();
  await expect(row(hr, 'Same email address as')).toHaveCount(0);
  await row(hr, 'The same file as').getByRole('button', { name: /^Compare/ }).click();
  await hr.getByRole('dialog').getByRole('button', { name: 'Keep existing' }).click();
  await expect(hr.getByRole('link', { name: 'Needs attention 1' })).toBeVisible();

  // They are in the same ranked list as everyone else.
  await hr.getByRole('link', { name: /^Candidates/ }).click();
  await expect(hr.getByText('1–16 of 16')).toBeVisible();
  expect(errors).toEqual([]);
});

test('HR-05.5: staff correct what was read from an uploaded resume, but not what a candidate confirmed', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const hr = await as(browser, 'asha@acme.test');
  const { list, apply: path } = await publish(hr, newTitle());
  await hr.goto(list.replace('/candidates', '/uploads/new'));
  await hr.getByLabel('Where did these resumes come from?').fill('Referral');
  await hr.getByLabel('Choose resumes').setInputFiles(newZip(info));
  await hr.getByRole('button', { name: 'Start upload' }).click();
  await row(hr, 'resume-3.pdf').getByRole('link', { name: 'Open candidate' }).click({ timeout: 90_000 });
  await hr.getByRole('link', { name: 'Details', exact: true }).click();
  await expect(hr.getByText('Referral')).toBeVisible();
  await hr.getByRole('button', { name: 'Correct details' }).click();
  await hr.getByLabel('Name', { exact: true }).fill('Kiran D. Rao');
  await hr.getByRole('button', { name: /^Save/ }).click();
  await expect(pageHeading(hr, 'Kiran D. Rao')).toBeVisible();
  await expect(hr.getByText('Edited by HR').first()).toBeVisible();

  const person = await as(browser, null);
  await newCandidate(person);
  await apply(person, path);
  await hr.goto(`${list}?q=Rahul`);
  await hr.getByRole('link', { name: 'Rahul Verma' }).click({ timeout: 30_000 });
  await hr.getByRole('link', { name: 'Details', exact: true }).click();
  await expect(hr.getByRole('button', { name: 'Correct details' })).toHaveCount(0);
});
