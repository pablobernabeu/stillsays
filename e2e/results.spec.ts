import type { Page } from '@playwright/test';
import { COMPARE, compare, expect, fill, heading, hints, LETTER, openExample, pane, places, POLISH, results, test, THREE } from './site.ts';

const SHEET = { name: 'Questions for your translator' };

const note = async (page: Page, place: number, text: string): Promise<void> => {
  const card = places(page).nth(place - 1);
  await card.getByRole('button', { name: 'Add a note' }).click();
  await card.getByLabel(`Your note on place ${place}`).fill(text);
};
const compareAgain = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(heading(page)).toBeFocused();
};
const notes = (page: Page): Promise<string[]> =>
  results(page).locator('.note textarea').evaluateAll((fields) => fields.map((field) => (field as HTMLTextAreaElement).value).filter(Boolean));

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('places can be marked and given a note', async ({ page }) => {
  await compare(page, THREE);
  const card = places(page).first();
  const fine = card.getByRole('button', { name: 'Fine as it is' });
  await fine.click();
  await expect(fine).toHaveAttribute('aria-pressed', 'true');
  await expect(results(page)).toContainText('1 of 3 marked');
  await card.getByRole('button', { name: 'Needs a change' }).click();
  await expect(fine).toHaveAttribute('aria-pressed', 'false');
  await card.getByRole('button', { name: 'Needs a change' }).click();
  await expect(results(page)).toContainText('0 of 3 marked');
  await card.getByRole('button', { name: 'Add a note' }).click();
  await expect(card.getByLabel('Your note on place 1')).toBeFocused();
});

test.describe('marks and notes stay', () => {
  test('when a paragraph is added, and the list says when it is out of date', async ({ page }) => {
    await compare(page, LETTER);
    await places(page).getByRole('button', { name: 'Needs a change' }).click();
    await pane(page, 'original').fill(`Dear tenant,\n\n${LETTER.original}`);
    await expect(page.getByText('was changed after this comparison')).toBeVisible();
    await pane(page, 'translation').fill(`Estimada inquilina:\n\n${LETTER.other}`);
    await compareAgain(page);
    await expect(page.getByText('was changed after this comparison')).toBeHidden();
    await expect(places(page).getByRole('button', { name: 'Needs a change' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('when a word of the same sentence is corrected', async ({ page }) => {
    await compare(page, THREE);
    await note(page, 1, 'Ask Anna about the number');
    await pane(page, 'translation').fill(THREE.other.replace('Llame al', 'Por favor, llame al'));
    await compareAgain(page);
    await expect(places(page).first().getByRole('textbox')).toHaveValue('Ask Anna about the number');
  });

  test('when an example was opened by mistake', async ({ page }) => {
    await compare(page, THREE);
    await note(page, 2, 'They do not pay');
    await page.getByRole('button', { name: /Appointment letter/ }).click();
    await expect(results(page).locator('.results-example')).toBeVisible();
    expect(await notes(page)).toEqual([]);
    await page.getByRole('button', { name: 'Put them back' }).click();
    await expect(heading(page)).toHaveText('3 places to look at');
    expect(await notes(page)).toEqual(['They do not pay']);
  });

  test('when the wrong language was chosen in between', async ({ page }) => {
    await compare(page, THREE);
    await note(page, 2, 'They do not pay');
    const language = page.getByLabel('Language of the translation');
    await language.selectOption('ti');
    await compareAgain(page);
    await language.selectOption('es');
    await compareAgain(page);
    expect(await notes(page)).toEqual(['They do not pay']);
    await expect(page.getByRole('heading', { name: 'Notes without a place' })).toHaveCount(0);
  });

  test('apart from the list when their passage is gone, until the user removes them', async ({ page }) => {
    await compare(page, THREE);
    await note(page, 1, 'Ask Anna about the number');
    await places(page).nth(1).getByRole('button', { name: 'Fine as it is' }).click();
    await fill(page, { original: 'The office is closed.\n\nPlease write to us.', other: 'La oficina está cerrada.\n\nEscríbanos una carta, por favor.' });
    await compareAgain(page);
    const loose = page.getByRole('region', { name: 'Notes without a place' });
    await expect(loose).toContainText('Ask Anna about the number');
    await expect(results(page)).toContainText('1 mark was left out');
    await loose.getByRole('button', { name: 'Remove these notes' }).click();
    await expect(loose).toHaveCount(0);
    await compareAgain(page);
    await expect(loose).toHaveCount(0);
  });
});

test('the position and the count of marks cover the places that are in view', async ({ page }) => {
  await compare(page, POLISH);
  const bar = results(page).locator('.results-bar');
  await expect(bar).toContainText('2 places');
  await expect(bar).toContainText('0 of 2 marked');
  await hints(page).getByRole('button', { name: 'Fine as it is' }).click();
  await expect(bar).toContainText('1 of 2 marked');
  await hints(page).locator('summary').click();
  await expect(bar).toContainText('1 place');
  await expect(bar).toContainText('0 of 1 marked');
  await page.getByRole('tab', { name: 'Whole document' }).click();
  await expect(bar).toContainText('1 of 2 marked');
});

test('the whole document leads to the list and back', async ({ page }) => {
  await compare(page, THREE);
  await places(page).nth(2).getByRole('button', { name: /Show in the document/ }).click();
  const whole = results(page).getByRole('tabpanel', { name: 'Whole document' });
  await expect(whole.locator('mark')).toContainText(['01632 960 147', '01632 960 174', 'not', '28', '18']);
  const third = whole.getByRole('button', { name: 'Place 3: number. Show it in the list' });
  await expect(third).toBeFocused();
  await expect(third).toBeInViewport();
  await third.click();
  await expect(places(page).nth(2).getByRole('heading')).toBeFocused();
});

test('the whole path works from the keyboard', async ({ page }) => {
  const { keyboard } = page;
  await keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toBeFocused();
  const translation = page.getByRole('tab', { name: 'Translation' });
  for (let presses = 0; presses < 12 && !(await translation.evaluate((tab) => tab === document.activeElement)); presses++) {
    await keyboard.press('Tab');
  }
  await expect(translation).toBeFocused();
  await keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Rewrite' })).toHaveAttribute('aria-selected', 'true');
  await keyboard.press('ArrowLeft');

  await fill(page, THREE);
  const button = page.getByRole('button', { name: COMPARE });
  for (let presses = 0; presses < 20 && !(await button.evaluate((node) => node === document.activeElement)); presses++) {
    await keyboard.press('Tab');
  }
  await keyboard.press('Enter');
  await expect(heading(page)).toBeFocused();

  for (const expected of [0, 1, 2, 0]) {
    await keyboard.press('Alt+ArrowDown');
    await expect(places(page).nth(expected).getByRole('heading')).toBeFocused();
  }
  await keyboard.press('Alt+ArrowUp');
  await expect(places(page).nth(2).getByRole('heading')).toBeFocused();
  await expect(results(page)).toContainText('3 of 3');
  await keyboard.press('Tab');
  await keyboard.press('Space');
  await expect(places(page).nth(2).getByRole('button', { name: 'Fine as it is' })).toHaveAttribute('aria-pressed', 'true');
});

test.describe('the sheet of questions', () => {
  test('holds what is open, with the limits on top and the numbers of the list', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await compare(page, THREE);
    await places(page).nth(0).getByRole('button', { name: 'Fine as it is' }).click();
    await places(page).nth(1).getByRole('button', { name: 'Needs a change' }).click();
    await note(page, 2, 'Nobody pays for this.');
    await results(page).getByRole('button', SHEET).click();

    await expect(page.getByRole('heading', { level: 1, ...SHEET })).toBeFocused();
    const sheet = page.locator('.questions');
    await expect(sheet).toContainText('It does not judge the translation as a whole, and a passage that is not listed may still be wrong.');
    await expect(sheet).toContainText('checked by a qualified translator who did not make it');
    await expect(sheet.locator('.question-number')).toHaveText(['2.', '3.']);
    await expect(sheet).toContainText('Left out: 1 place marked as fine.');
    await sheet.getByRole('button', { name: 'Copy as text' }).click();
    await expect(sheet.getByText('The questions were copied.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('3. Should the Spanish say ‘28’ here, as the English does?');
    expect(text).toContain('Note: Nobody pays for this.');
    expect(text.indexOf('may still be wrong')).toBeLessThan(text.indexOf('2. '));
    expect(text.indexOf('who did not make it')).toBeLessThan(text.indexOf('2. '));

    await sheet.getByRole('button', { name: 'Back to the results' }).click();
    await expect(results(page).getByRole('button', SHEET)).toBeFocused();
    await expect(places(page).nth(1).getByLabel('Your note on place 2')).toHaveValue('Nobody pays for this.');
  });

  test('has a second part for hints, so that none is left out unseen', async ({ page }) => {
    await compare(page, POLISH);
    await results(page).getByRole('button', SHEET).click();
    const sheet = page.locator('.questions');
    await expect(sheet.getByRole('heading', { name: 'Less certain' })).toBeVisible();
    const last = sheet.locator('.question-list').last();
    await expect(last).toContainText('You do not have to pay for the trip.');
    await sheet.getByRole('button', { name: 'Back to the results' }).click();
    await hints(page).getByRole('button', { name: 'Fine as it is' }).first().click();
    await results(page).getByRole('button', SHEET).click();
    await expect(sheet).not.toContainText('You do not have to pay for the trip.');
  });

  test('closes with the Back button and with Escape, and the texts stay', async ({ page }) => {
    await page.goto('./about.html');
    await page.goto('./');
    await compare(page, LETTER);
    const sheet = page.locator('.questions');
    const open = results(page).getByRole('button', SHEET);
    await open.click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).toHaveCount(0);
    await expect(open).toBeFocused();
    await page.goForward();
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(pane(page, 'original')).toHaveValue(LETTER.original);
  });

  test('prints without the page around it', async ({ page }) => {
    await page.evaluate(() => Object.assign(globalThis, { print: () => document.body.setAttribute('data-printed', '') }));
    await openExample(page, /Appointment letter/);
    await results(page).getByRole('button', SHEET).click();
    await page.getByRole('button', { name: 'Print', exact: true }).click();
    await expect(page.locator('body[data-printed]')).toBeAttached();
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    await expect(page.locator('.question').first()).toBeVisible();
    await expect(page.locator('.questions-limits')).toBeVisible();
    for (const hidden of ['.site-head', '.site-foot', '.questions-actions']) await expect(page.locator(hidden)).toBeHidden();
    const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)']).toContain(paper);
  });
});

test('on paper the results have no threads, and the marks stand in words', async ({ page }) => {
  await compare(page, THREE);
  await places(page).first().getByRole('button', { name: 'Needs a change' }).click();
  await expect(page.getByText('Marked as needing a change.')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(places(page).first().locator('.threads')).toBeHidden();
  await expect(page.getByText('Marked as needing a change.')).toBeVisible();
});

test('the page asks before it closes while it holds work of the user', async ({ page }) => {
  // The event stands in for closing the tab, because a real dialog can keep the browser of the tests open.
  const asks = (): Promise<boolean> => page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await asks()).toBe(false);
  await openExample(page, /Appointment letter/);
  expect(await asks(), 'an example is nobody’s work').toBe(false);
  await places(page).first().getByRole('button', { name: 'Fine as it is' }).click();
  expect(await asks(), 'a mark').toBe(true);
  await places(page).first().getByRole('button', { name: 'Fine as it is' }).click();
  await pane(page, 'original').fill(LETTER.original);
  expect(await asks(), 'a text').toBe(true);
});
