import { readFileSync } from 'node:fs';
import { expect, FIXTURE, NOT_FOUND, openNotFoundPage, test } from './site.ts';

const evidence = (): { rows: object[]; chatbotComparison: object } =>
  JSON.parse(readFileSync(FIXTURE, 'utf8')) as { rows: object[]; chatbotComparison: object };

test('the evidence page opens with the languages compared, and shows one of them when asked', async ({ page }) => {
  await page.goto('./evidence.html');
  await expect(page.getByRole('table', { name: 'Negative removed, without translation' }).getByRole('row')).not.toHaveCount(1);
  await expect(page.getByLabel('Figures for')).toHaveValue('');
  await page.getByLabel('Figures for').selectOption({ label: 'Urdu' });
  const table = page.getByRole('table', { name: 'Planted errors in Urdu' });
  const row = table.getByRole('row', { name: /^Negative removed/ }).first();
  await expect(row).toContainText('420');
  await expect(row).toContainText(/\d+%/);
  await expect(row).toContainText(/\d+ to \d+/);
  await expect(row.locator('svg circle')).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText([
    'Planted error', 'Caught', '95% interval', 'As a main finding', 'Missed', 'Tested', 'False flags in 40 sentences', 'Among main findings', 'Shown as',
  ]);
  // A short sentence is read out, and not the whole table.
  await expect(page.locator('#figures-status')).toHaveText('Figures shown: Urdu.');
  await expect(page.locator('[aria-live]')).toHaveCount(0);
  await expect(page.locator('#hints-counted')).toContainText(/\d+% of the lost negatives in translations \(\d+% as main findings\)/);
});

test('an address that names a language without figures leaves the menu and the text in agreement', async ({ page }) => {
  await page.goto('./evidence.html#pl');
  await expect(page.getByRole('table', { name: 'Planted errors in Polish' })).toBeVisible();
  await expect(page.getByLabel('Figures for')).toHaveValue('pl');
  await page.evaluate(() => (location.hash = 'de'));
  await expect(page.getByText('There are no figures for German')).toBeVisible();
  await expect(page.getByLabel('Figures for')).toHaveValue('');
});

test('on a phone each row of figures carries its labels, and nothing is out of view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./evidence.html#es');
  const row = page.getByRole('table', { name: 'Planted errors in Spanish' }).getByRole('row', { name: /^One digit changed/ }).first();
  await expect(row.getByRole('cell')).toHaveCount(8);
  const labels = await row.locator('td').evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell, '::before').content));
  expect(labels.slice(0, 3)).toEqual(['"Caught"', '"95% interval"', '"As a main finding"']);
  const beyond = await row.locator('td').evaluateAll((cells) => cells.filter((cell) => cell.getBoundingClientRect().right > innerWidth).length);
  expect(beyond).toBe(0);
});

test('the test beside a chatbot is told plainly, and left out when it was not published', async ({ page, context }) => {
  await page.goto('./about.html');
  await page.getByRole('link', { name: 'small test' }).click();
  const section = page.locator('#beside-chatbot');
  await expect(section.getByRole('heading')).toBeInViewport();
  await expect(section).toContainText('On 16 December 2026, the same 60 pairs of texts were given to StillSays and to a general chatbot.');
  await expect(section.getByRole('row', { name: /^Claude Sonnet 5\.5 40 14 70$/ })).toBeVisible();
  await expect(section).toContainText('using both is better than using either');
  const { chatbotComparison: _, ...without } = evidence();
  await context.route('**/evidence.json', (route) => route.fulfill({ json: without }));
  await page.reload();
  await expect(page.getByLabel('Figures for')).toBeVisible();
  await expect(section).toBeHidden();
});

test.describe('without the results file', () => {
  test.use({ expectedErrors: [NOT_FOUND] });

  test('both pages say that there are no figures', async ({ page, context }) => {
    await context.route('**/evidence.json', (route) => route.fulfill({ status: 404, body: '' }));
    await page.goto('./evidence.html');
    await expect(page.getByText('please treat the checks as untested')).toBeVisible();
    await expect(page.getByLabel('Figures for')).toBeHidden();
    await page.goto('./');
    await page.getByRole('button', { name: /Appointment letter/ }).click();
    await expect(page.locator('.limits:visible')).toContainText('The test results could not be loaded');
  });
});

test('a damaged results file is shown as far as it can be read', async ({ page, context }) => {
  const damaged = evidence();
  damaged.rows.splice(0, 2, { lang: 'es' }, { planted: 'many' });
  await context.route('**/evidence.json', (route) => route.fulfill({ json: damaged }));
  await page.goto('./evidence.html');
  await expect(page.getByText('2 rows of the results file could not be read and are left out below.')).toBeVisible();
  await expect(page.getByRole('table').first()).toBeVisible();
});

test('the theme follows the system until the user chooses, and the choice lasts as long as the tab', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./about.html');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.goto('./');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual({
    local: {}, session: { 'stillsays-theme': 'dark' },
  });
  const another = await context.newPage();
  await another.goto('./');
  await expect(another.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('settings that the first version kept after the visit are removed, and those of other sites stay', async ({ page }) => {
  await page.goto('./about.html');
  await page.evaluate(() => {
    localStorage.setItem('stillsays-theme', 'dark');
    localStorage.setItem('stillsays-tab', 'rewrite');
    localStorage.setItem('other-site-theme', 'dark');
  });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('tab', { name: 'Translation' })).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ 'other-site-theme': 'dark' });
});

test('an empty store for models that the first version made is removed, and one that holds a model stays', async ({ page }) => {
  // Version 0.1.0 opened the store, and so made it, whenever the page offered a translation.
  const stores = (): Promise<string[]> => page.evaluate(async () => (await caches.keys()).sort());
  await page.goto('./about.html');
  await page.evaluate(async () => {
    await caches.open('stillsays-models-v1');
    await caches.open('other-site-v2');
  });
  await page.goto('./');
  await expect.poll(stores).toEqual(['other-site-v2']);
  await page.evaluate(async () => (await caches.open('stillsays-models-v1')).put('models/x', new Response('kept')));
  await page.goto('./evidence.html');
  await page.waitForLoadState('networkidle');
  expect(await stores()).toEqual(['other-site-v2', 'stillsays-models-v1']);
});

test('the thread draws itself once, and not at all for people who prefer less motion', async ({ page }) => {
  const moving = (): Promise<number> =>
    page.evaluate(() => document.getAnimations().filter(({ effect }) => Number(effect?.getComputedTiming().duration) > 0).length);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect.poll(moving).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.opening-example svg path').first()).toBeAttached();
  expect(await moving()).toBe(0);
});

test.describe('a wrong address', () => {
  test.use({ expectedErrors: [NOT_FOUND] });

  test('gets a page that finds its files from any depth', async ({ page }) => {
    await openNotFoundPage(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('There is no page at this address');
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Inter');
    await page.getByRole('main').getByRole('link').first().click();
    await expect(page).toHaveURL(/\/stillsays\/$/);
  });
});

test('every page names its author, the licence and the place to report a problem', async ({ page }) => {
  for (const address of ['./', './evidence.html', './about.html']) {
    await page.goto(address);
    const foot = page.getByRole('contentinfo');
    await expect(foot).toContainText('Developed by Pablo Bernabeu');
    await expect(foot).toContainText('MIT licence');
    await expect(foot.getByRole('link', { name: 'Pablo Bernabeu' })).toHaveAttribute('href', 'https://pablobernabeu.github.io');
    await expect(foot.getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', 'https://github.com/pablobernabeu/stillsays/issues');
  }
});
