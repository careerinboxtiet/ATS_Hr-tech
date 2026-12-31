import { expect, jdText, newCandidate, pageHeading, resumeFile, test } from './helpers.js';

const choose = (page, file) => page.getByLabel('Choose a file').setInputFiles(file);
const read = (page, name) => expect(page.getByText(name, { exact: true })).toBeVisible({ timeout: 20_000 });

test('AC-CA-04-1, 2, 3: a check without and with a job description shows scores, tips, the ATS view and the skills', async ({ page }) => {
  test.setTimeout(90_000);
  await newCandidate(page);
  await page.getByRole('link', { name: 'Resume checker' }).click();
  await expect(page.getByRole('button', { name: 'Check my resume' })).toBeHidden();
  await choose(page, resumeFile('01-rahul-right.pdf'));
  await expect(page.getByText(/^Reading/)).toBeVisible();
  await read(page, '01-rahul-right.pdf');
  await expect(page.getByText('10 of 10 checks left today')).toBeVisible();

  await page.getByRole('button', { name: 'Check my resume' }).click();
  await expect(pageHeading(page, 'Your resume check')).toBeFocused({ timeout: 20_000 });
  await expect(page.getByRole('img', { name: /^Resume Quality, \d+ out of 100$/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^JD Match/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'What an ATS sees' }).click();
  await expect(page).toHaveURL(/tab=ats-view/);
  await expect(page.locator('.resume-text').first()).toContainText('Rahul Verma');

  await page.getByRole('link', { name: 'Check again' }).click();
  await expect(page.getByText('9 of 10 checks left today')).toBeVisible();
  await page.getByLabel('Job description').fill(jdText('nodejs-developer'));
  await page.getByRole('button', { name: 'Check my resume' }).click();
  await expect(page.getByRole('img', { name: /^JD Match, \d+ out of 100$/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.tips > li')).toHaveCount(5);
  await page.locator('.tips ~ button', { hasText: 'Show all' }).click();
  expect(await page.locator('.tips > li').count()).toBeGreaterThan(5);
  // Evidence opens with the resume's own words highlighted.
  const match = page.getByRole('region', { name: 'JD Match' });
  await match.getByText('Hard skills').click();
  await expect(match.locator('mark').first()).toBeVisible();
  await page.getByRole('link', { name: 'Skills', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The job asks for' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The job asks for' })).toBeVisible();
});

test('AC-CA-04-2: a job description without a known skill explains why there is no JD Match', async ({ page }) => {
  await newCandidate(page);
  await page.goto('/me/checker');
  await choose(page, resumeFile('02-meena-right.pdf'));
  await read(page, '02-meena-right.pdf');
  await page.getByLabel('Job description').fill('We are a friendly place and we want a nice person who comes on time every day.');
  await page.getByRole('button', { name: 'Check my resume' }).click();
  await expect(page.getByText('We found no skills we know in this job description')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('img', { name: /^JD Match/ })).toHaveCount(0);
});

test('AC-CA-02-1, 3: each unreadable file gets its own message and the old resume stays', async ({ page }) => {
  test.setTimeout(90_000);
  await newCandidate(page);
  await page.goto('/me/profile?section=resume');
  await choose(page, resumeFile('01-rahul-right.pdf'));
  await read(page, '01-rahul-right.pdf');
  await page.getByRole('button', { name: 'Replace resume' }).click();
  await choose(page, resumeFile('63-rahul-scan.pdf'));
  const alert = page.getByRole('alert');
  await expect(alert).toContainText("We can't read this file. It looks like a scan or photo. Upload a PDF or DOCX with text you can select.", { timeout: 20_000 });
  await expect(alert).toContainText('We still use 01-rahul-right.pdf.');

  await choose(page, { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(alert).toContainText('This file is too large. The limit is 5 MB.');
  await choose(page, { name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]) });
  await expect(alert).toContainText('Please save this file as PDF or DOCX first.');
  await choose(page, resumeFile('66-rahul-locked.pdf'));
  await expect(alert).toContainText('This file is locked. Remove the password and try again.', { timeout: 20_000 });
});

test('AC-CA-03-1, 2, 3: uncertain details are marked, corrections are kept with what we read, skills cannot be added', async ({ page }) => {
  await newCandidate(page, 'Divya Nair');
  await page.goto('/me/profile?section=resume');
  await choose(page, resumeFile('11-divya-sidebar.pdf'));
  await read(page, '11-divya-sidebar.pdf');
  const employer = page.getByLabel(/^Employer/).first();
  await expect(employer).toHaveAccessibleDescription('Please check');
  await expect(employer).toHaveClass(/input--check/);

  await page.getByLabel('Title', { exact: true }).first().fill('Senior HR Executive');
  await page.getByLabel('Phone').fill('12');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a valid phone number.');
  await page.getByRole('link', { name: 'Enter a valid phone number.' }).click();
  await expect(page.getByLabel('Phone')).toBeFocused();
  await page.getByLabel('Phone').fill('98765 43210');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Details saved.')).toBeVisible();
  await expect(page.getByText('We read: HR Executive')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Title', { exact: true }).first()).toHaveValue('Senior HR Executive');

  await expect(page.getByText('Skills come from your resume. To add one, update your resume and upload it again.')).toBeVisible();
  await expect(page.getByLabel(/skill/i)).toHaveCount(0);
});
