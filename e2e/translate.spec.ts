import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { COMPARE, compare, expect, FIXTURE, hasModel, heading, hints, LETTER, noModel, places, POLISH, results, test, THREE, type Texts } from './site.ts';

const START = 'Also translate it back into English on this computer';

/** One sentence of the last paragraph is missing from the Spanish, which only the English can show. */
const SHORTENED: Texts = {
  original: `${THREE.original}\n\nThe visit takes about 45 minutes. We can arrange an interpreter for you.`,
  other: `${THREE.other}\n\nLa visita dura unos 45 minutos.`,
};

const translate = async (page: Page, language: string): Promise<void> => {
  await page.getByRole('button', { name: START }).click();
  await expect(page.locator('.translation-done')).toContainText(`The ${language} was translated back into English`, { timeout: 120_000 });
};

const mainPlaces = (page: Page) => results(page).locator('.place-list > .places > .place');

test.describe('with the Spanish model', () => {
  test.skip(!hasModel('es'), noModel('es'));
  // Loading the model takes a few seconds, and longer on a busy computer.
  test.setTimeout(150_000);

  test('the English stands under each passage, the list gains a place and the marks stay', async ({ page }) => {
    await page.goto('./');
    await compare(page, SHORTENED);
    await expect(results(page)).toContainText(/It downloads \d+\sMB once\. Your text is not sent anywhere\./);
    await places(page).nth(1).getByRole('button', { name: 'Needs a change' }).click();
    await places(page).nth(0).getByRole('button', { name: 'Fine as it is' }).click();
    await places(page).nth(0).getByRole('button', { name: 'Add a note' }).click();
    await places(page).nth(0).getByLabel('Your note on place 1').fill('Checked by telephone');

    await page.getByRole('button', { name: START }).click();
    await expect(page.getByRole('progressbar')).toBeVisible();
    await expect(page.locator('.translation-done')).toContainText('Your marks and notes were kept.', { timeout: 120_000 });

    const main = mainPlaces(page);
    await expect(main).toHaveCount(4);
    const place = (text: string) => main.filter({ has: page.getByRole('heading', { name: text }) });
    await expect(place('‘not’').getByRole('button', { name: 'Needs a change' })).toHaveAttribute('aria-pressed', 'true');
    await expect(place('01632 960 147').getByRole('button', { name: 'Fine as it is' })).toHaveAttribute('aria-pressed', 'true');
    await expect(place('01632 960 147').getByRole('textbox')).toHaveValue('Checked by telephone');
    await expect(main.filter({ hasText: 'We can arrange an interpreter' })).toHaveCount(1);
    await expect(place('‘28’')).toContainText('Rough English translation');
    await expect(place('‘28’').locator('.english-text')).toContainText(/18 days/);
    await expect(results(page)).toContainText('contain mistakes');
  });

  test('a second comparison of the same text keeps the English, the new places and their notes', async ({ page }) => {
    await page.goto('./');
    await compare(page, SHORTENED);
    await translate(page, 'Spanish');
    await expect(page.locator('.translation-done')).not.toContainText('Your marks');
    const missing = mainPlaces(page).filter({ hasText: 'We can arrange an interpreter' });
    await missing.getByRole('button', { name: 'Add a note' }).click();
    await missing.getByRole('textbox').fill('Was this left out?');
    await page.getByRole('button', { name: COMPARE }).click();
    await expect(results(page)).toContainText('its English versions from before were used again');
    await expect(missing.getByRole('textbox')).toHaveValue('Was this left out?');
    await expect(results(page).locator('.english').first()).toBeAttached();
  });

  test('a download can be cancelled, and the results stay', async ({ page, context }) => {
    // Holds the model back, so that there is time to cancel.
    await context.route('**/models/es/**', async (route) => {
      await new Promise((done) => setTimeout(done, 3000));
      await route.continue().catch(() => undefined);
    });
    await page.goto('./');
    await compare(page, LETTER);
    await page.getByRole('button', { name: START }).click();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('The translation was cancelled. Your results are as they were.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: START })).toBeFocused();
    await expect(places(page)).toHaveCount(1);
  });

  /** Stands in for the worker with an English version made for the test. */
  const translatesAs = async (page: Page, text: string): Promise<void> => {
    const body = `onmessage = ({ data }) => postMessage({ id: data.id, ok: true, text: ${JSON.stringify(text)}, memoryBytes: 0 });`;
    await page.context().route('**/translate-worker.js', (route) => route.fulfill({ contentType: 'text/javascript', body }));
  };

  test('the document stays in view when the English explains the last hint', async ({ page }) => {
    await translatesAs(page, 'The gate is not open on Sunday.');
    await page.goto('./');
    await page.getByLabel('Language of the translation').selectOption('es');
    await compare(page, { original: 'The gate is not open on Sunday.', other: 'La puerta está cerrada el domingo.' });
    await expect(heading(page)).toHaveText('1 weaker hint to look at');
    await translate(page, 'Spanish');
    await expect(heading(page)).toHaveText('Nothing found by these checks. This does not mean that the translation is right.');
    await expect(results(page).getByText('La puerta está cerrada el domingo.')).toBeVisible();
  });

  test('the list comes into view when the English brings the first place', async ({ page }) => {
    await translatesAs(page, 'The visit takes about 45 minutes.');
    await page.goto('./');
    await page.getByLabel('Language of the translation').selectOption('es');
    await compare(page, { original: 'The visit takes about 45 minutes. We can arrange an interpreter for you.', other: 'La visita dura unos 45 minutos.' });
    await expect(places(page)).toHaveCount(0);
    await translate(page, 'Spanish');
    await expect(heading(page)).toHaveText('1 place to look at');
    await expect(places(page).first()).toBeVisible();
    await expect(places(page).first()).toContainText('We can arrange an interpreter for you.');
  });

  test('what only a word list finds is named when the tests rule the list out', async ({ page }) => {
    const evidence = JSON.parse(readFileSync(FIXTURE, 'utf8'));
    evidence.languages.find(({ lang }: { lang: string }) => lang === 'es').display.negation.rules = 'off';
    await page.context().route('**/evidence.json', (route) => route.fulfill({ json: evidence }));
    const lost = { original: 'You do not have to pay for the visit.', other: 'Usted tiene que pagar por la visita.' };
    await translatesAs(page, lost.original);
    await page.goto('./');
    await page.getByLabel('Language of the translation').selectOption('es');
    await compare(page, lost);
    const certain = 'These checks found nothing certain enough to show. This does not mean that the translation is right.';
    await expect(heading(page)).toHaveText(certain);
    await expect(results(page).locator('.limits')).toContainText('this check raised too many false flags in Spanish');
    await translate(page, 'Spanish');
    await expect(heading(page)).toHaveText(certain);
    await expect(results(page).locator('.limits')).toContainText('Negatives that only the word list is sure of, and not the English version.');
  });

  const faults: [reason: string, code: string, message: string][] = [
    ['too little memory', 'no-memory', 'This computer does not have enough free memory for the translation.'],
    ['a fault of the engine', 'engine', 'The translation stopped because of a fault. Your results are as they were.'],
  ];
  for (const [reason, code, message] of faults) {
    test(`${reason} is explained, and can be tried again`, async ({ page, context }) => {
      // Stands in for the worker, since a real shortage cannot be made here.
      await context.route('**/translate-worker.js', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `onmessage = ({ data }) => postMessage({ id: data.id, ok: false, code: '${code}', detail: 'made for a test' });`,
        }),
      );
      await page.goto('./');
      await compare(page, LETTER);
      await page.getByRole('button', { name: START }).click();
      await expect(page.locator('.translation-problem')).toContainText(message, { timeout: 60_000 });
      await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
      await expect(places(page)).toHaveCount(1);
    });
  }
});

test.describe('with the Polish model', () => {
  test.skip(!hasModel('pl'), noModel('pl'));
  test.setTimeout(150_000);

  test('a lost ‘not’ that was only a hint becomes a main finding when the English has none either', async ({ page }) => {
    await page.goto('./');
    await compare(page, POLISH);
    await expect(results(page)).toContainText('they can be surer of a lost ‘not’');
    await expect(hints(page).locator('.place')).toContainText(['You do not have to pay for the trip.']);
    await translate(page, 'Polish');
    await expect(heading(page)).toHaveText('2 places to look at');
    await expect(mainPlaces(page).filter({ hasText: 'You do not have to pay for the trip.' })).toHaveCount(1);
  });
});

test.describe('when the model cannot be had', () => {
  test.use({ expectedErrors: [/Failed to load resource/] });

  const start = async (page: Page): Promise<void> => {
    await page.goto('./');
    await compare(page, LETTER);
    await page.getByRole('button', { name: START }).click();
  };

  test('a lost connection is explained, and can be tried again', async ({ page, context }) => {
    await context.route(/\/(?:models|engine)\//, (route) => route.abort('internetdisconnected'));
    await start(page);
    await expect(page.getByText('Check the internet connection and try again.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
    await expect(places(page)).toHaveCount(1);
  });

  test('a model that is not on the site is explained', async ({ page, context }) => {
    await context.route(/\/(?:models|engine)\//, (route) => route.fulfill({ status: 404, body: 'Not found' }));
    await start(page);
    await expect(page.getByText('The model for Spanish is not on this site at the moment.').first()).toBeVisible();
  });

  test('a file that was changed on the way is not used', async ({ page, context }) => {
    await context.route(/\/(?:models|engine)\//, (route) => route.fulfill({ status: 200, body: 'Please sign in to this network' }));
    await start(page);
    await expect(page.getByText('The downloaded file was not the expected one, so it was not used.').first()).toBeVisible();
  });

  test('a site without the model for a language does not offer it', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Language of the translation').selectOption('ti');
    await compare(page, LETTER);
    await expect(page.getByText('This site has no translation model for Tigrinya')).toBeVisible();
    await expect(page.getByRole('button', { name: START })).toHaveCount(0);
  });

  test('a browser without WebAssembly is told so, and the checks still work', async ({ page }) => {
    await page.addInitScript(() => Reflect.deleteProperty(globalThis, 'WebAssembly'));
    await page.goto('./');
    await compare(page, LETTER);
    await expect(page.getByText('This browser cannot run the translation into English.')).toBeVisible();
    await expect(places(page)).toHaveCount(1);
  });
});
