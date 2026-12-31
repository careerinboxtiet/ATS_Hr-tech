import { apply, as, expect, newCandidate, newTitle, pageHeading, publish, resumeFile, test } from './helpers.js';

/** Presses Tab until the element has the focus. A control the keyboard can't reach fails the test. */
async function tabTo(page, locator) {
  await locator.waitFor();
  for (let i = 0; i < 80; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reaches ${locator}`);
}
const press = async (page, locator, key = 'Enter') => { await tabTo(page, locator); await page.keyboard.press(key); };

test('AC-X-7: a candidate applies and HR decides with the keyboard only', async ({ page: person, browser }) => {
  test.setTimeout(180_000);
  const hr = await as(browser, 'asha@acme.test');
  const { list, apply: path } = await publish(hr, newTitle());
  await newCandidate(person);
  await person.goto(path);
  await person.keyboard.press('Tab');
  await expect(person.getByRole('link', { name: 'Skip to the content' })).toBeFocused();
  await press(person, person.getByRole('link', { name: 'Apply', exact: true }));
  await tabTo(person, person.getByLabel('Choose a file'));
  await person.getByLabel('Choose a file').setInputFiles(resumeFile('01-rahul-right.pdf')); // the picker itself belongs to the browser
  await expect(person.getByRole('button', { name: 'Next', exact: true })).toBeEnabled({ timeout: 20_000 });
  await press(person, person.getByRole('button', { name: 'Next', exact: true }));
  await press(person, person.getByRole('button', { name: 'These details are right' }));
  await tabTo(person, person.getByLabel('Notice period'));
  await person.keyboard.press('ArrowDown');
  await press(person, person.getByRole('button', { name: 'Next', exact: true }));
  await press(person, person.getByLabel(/^I agree/), 'Space');
  await press(person, person.getByRole('button', { name: 'Send application' }));
  await expect(pageHeading(person, 'Application sent')).toBeFocused();

  await hr.goto(list);
  await press(hr, hr.getByRole('link', { name: 'Rahul Verma' }));
  await expect(pageHeading(hr, 'Rahul Verma')).toBeFocused();
  const move = hr.getByRole('button', { name: 'Move Rahul Verma to another stage' });
  await press(hr, move);
  await press(hr, hr.getByRole('button', { name: 'Shortlisted', exact: true }));
  await expect(hr.locator('.review__who .chip')).toHaveText('Shortlisted');
  // A dialog keeps the focus inside and gives it back.
  const email = hr.getByRole('button', { name: 'Email', exact: true });
  await press(hr, email);
  const dialog = hr.getByRole('dialog', { name: 'Email Rahul Verma' });
  await dialog.waitFor();
  for (let i = 0; i < 20; i++) {
    await hr.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  }
  await hr.keyboard.press('Escape');
  await expect(email).toBeFocused();
});
