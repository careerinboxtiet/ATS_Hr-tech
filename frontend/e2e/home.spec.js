import { expect, logIn, test } from './helpers.js';

test('a visitor sees the home page: the sample shows what earned each point, and the checker is one click away', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('See how a resume fits the job, line by line');
  const lit = page.locator('mark[data-on=true]');
  await expect(lit.first()).toHaveText('Node.js');
  await page.getByRole('button', { name: 'Education 10 of 10' }).click();
  await expect(lit).toHaveText(['B.Tech in Computer Science']);
  await expect(page.getByText('Meets the degree asked for.')).toBeVisible();
  await page.getByRole('button', { name: 'Soft skills 0 of 10' }).click();
  await expect(lit).toHaveCount(0);
  await page.getByRole('link', { name: 'Check my resume' }).first().click();
  await expect(page).toHaveURL('/signup?next=/me/checker');
});

test('someone who is logged in goes from the home page to their own', async ({ page }) => {
  await logIn(page, 'asha@acme.test');
  await page.waitForURL('/app');
  await page.goto('/');
  await expect(page).toHaveURL('/app');
});
