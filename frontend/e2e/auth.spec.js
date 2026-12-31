import { callApi, expect, linkFor, logIn, logOut, newEmail, pageHeading, PASSWORD, test } from './helpers.js';

test('AC-ALL-01-1, 4: a candidate signs up, confirms by email and lands on My applications; the link works once', async ({ page }) => {
  const email = newEmail('rahul');
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Rahul Verma');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(pageHeading(page, 'Check your email')).toBeFocused();
  await expect(page.getByText(email)).toBeVisible();

  const link = await linkFor(email, '/verify-email');
  const confirm = async (password) => {
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Confirm email' }).click();
  };
  await page.goto(link);
  // Someone who got a link for an account they did not make gets no further.
  await confirm('not this one');
  await expect(page.getByRole('link', { name: 'This is not the password this account was made with.' })).toBeVisible();
  await confirm(PASSWORD);
  await expect(page).toHaveURL('/me/applications');
  await expect(page.getByText('Rahul Verma')).toBeVisible();
  await expect(page.getByText('Confirm your email')).toBeHidden();

  // Still logged in: the token call must work before the page has loaded its CSRF token.
  await page.goto(link);
  await confirm(PASSWORD);
  await expect(page.getByText('This link has already been used.')).toBeVisible();
});

test('AC-ALL-01-6, phase 1 exit: a new company\'s SuperAdmin joins, invites HR, and each lands on their home', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const [admin, hr] = [newEmail('sanjay'), newEmail('ravi')];
  const slug = `acme-${crypto.randomUUID().slice(0, 8)}`;
  await logIn(page, 'pooja@platform.test');
  await expect(page).toHaveURL('/platform');
  expect(await callApi(page, 'POST', '/platform/companies', { name: `Acme ${slug}`, slug, superAdmin: { email: admin, fullName: 'Sanjay Rao' } })).toBe(201);
  await logOut(page, 'Pooja Menon');

  const join = async (on, email, role) => {
    await on.goto(await linkFor(email, '/accept-invite'));
    await expect(pageHeading(on, `Join Acme ${slug}`)).toBeVisible();
    await expect(on.getByText(`Your role will be ${role}`)).toBeVisible();
    await on.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await on.getByRole('button', { name: 'Join company' }).click();
    await expect(on).toHaveURL('/app');
    await expect(on.getByText(`${role}, Acme ${slug}`, { exact: true })).toBeVisible();
  };
  await join(page, admin, 'SuperAdmin');
  expect(await callApi(page, 'POST', '/company/users', { email: hr, fullName: 'Ravi Kumar', role: 'hr' })).toBe(201);
  const second = await browser.newPage();
  await join(second, hr, 'HR');
  await second.close();
});

test('AC-ALL-01-8: a forgotten password is replaced through the emailed link', async ({ page }) => {
  const email = newEmail('priya');
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Priya Nair');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(pageHeading(page, 'Check your email')).toBeVisible();
  await logIn(page, email);
  await expect(page.getByText('Confirm your email before you apply')).toBeVisible();
  await logOut(page, 'Priya Nair');

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByText('is on its way')).toBeVisible();

  await page.goto(await linkFor(email, '/reset-password'));
  await page.getByLabel('New password').fill('another-password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('Password saved.')).toBeVisible();
  await logIn(page, email, 'another-password');
  await expect(page).toHaveURL('/me/applications');
  // Using the emailed link proves the address, so it counts as confirmed.
  await expect(page.getByText('Confirm your email before you apply')).toBeHidden();
});

test('login errors: by keyboard, the summary takes focus and its links lead to the fields', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').focus();
  await page.keyboard.type('rahul@');
  await page.keyboard.press('Enter');
  const summary = page.getByRole('alert');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter a valid email, like name@example.com.');

  await logIn(page, newEmail('nobody'), 'wrong-password');
  await expect(summary).toHaveText('Email or password is incorrect.');
});

test('guards: logged out goes to login and back, a wrong role is refused in place, other sites are ignored', async ({ page }) => {
  await page.goto('/app');
  await expect(page).toHaveURL('/login?next=%2Fapp');
  await page.getByLabel('Email').fill('asha@acme.test');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/app');

  for (const path of ['/platform', '/me/applications', '/no-such-page']) {
    await page.goto(path);
    await expect(pageHeading(page, "We can't find this page, or you don't have access to it.")).toBeVisible();
    await expect(page).toHaveURL(path);
  }
  for (const next of ['https://example.org/x', '//example.org/x', '/\\example.org/x']) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await expect(page).toHaveURL('/app');
  }
});

test('AC-ALL-04-1, 3: a slow answer shows placeholders, a failed one shows a code and a way to retry', async ({ page }) => {
  let broken = true;
  await page.route('**/api/v1/me', async (route) => {
    if (!broken) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 800));
    return route.fulfill({ status: 502, headers: { 'x-request-id': 'req-123' }, contentType: 'text/html', body: '<pre>upstream stack trace</pre>' });
  });
  await page.goto('/app');
  await expect(page.locator('.skeleton')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('share this code: req-123', { timeout: 15_000 });
  await expect(page.getByText('stack trace')).toHaveCount(0);
  broken = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL('/login?next=%2Fapp');
});
