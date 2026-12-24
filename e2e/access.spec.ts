import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { COMPARE, compare, expect, hints, NOT_FOUND, openExample, openNotFoundPage, pane, places, POLISH, results, test } from './site.ts';

test.use({ expectedErrors: [NOT_FOUND] });

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function expectNoViolations(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`), where).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in the ${colorScheme} theme`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const name of ['evidence.html', 'about.html']) {
      test(`axe finds nothing on ${name}`, async ({ page }) => {
        await page.goto(`./${name}`);
        await page.waitForLoadState('networkidle');
        // The buttons that keep a copy of the site appear once the page knows whether there is one.
        if (name === 'about.html') await expect(page.getByRole('button', { name: 'Keep a copy on this computer' })).toBeVisible();
        await expectNoViolations(page, name);
      });
    }

    test('axe finds nothing on the page for wrong addresses', async ({ page }) => {
      await openNotFoundPage(page);
      await expectNoViolations(page, '404.html');
    });

    test('axe finds nothing in any state of the first page', async ({ page }) => {
      await page.goto('./');
      await expectNoViolations(page, 'opening');
      await pane(page, 'original').fill('01632 960 147');
      await page.getByRole('button', { name: COMPARE }).click();
      await expectNoViolations(page, 'an empty side');
      await pane(page, 'translation').fill(POLISH.other);
      await page.getByLabel('Language of the translation').selectOption('uk');
      await expect(page.getByRole('button', { name: 'Change to Polish' })).toBeVisible();
      await expectNoViolations(page, 'a text in another language than the one chosen');
      await page.getByRole('button', { name: 'Change to Polish' }).click();
      await compare(page, POLISH);
      await expect(hints(page)).toHaveAttribute('open');
      await places(page).first().getByRole('button', { name: 'Needs a change' }).click();
      await places(page).first().getByRole('button', { name: 'Add a note' }).click();
      await places(page).first().getByRole('textbox').fill('Ask by telephone');
      await expectNoViolations(page, 'results');
      await compare(page, { original: 'This is another letter, about the school garden.', other: 'To jest inny list, który jest o ogrodzie przy szkole.' });
      await expect(page.getByRole('heading', { name: 'Notes without a place' })).toBeVisible();
      await expectNoViolations(page, 'a note without a place');
      await openExample(page, /Appointment letter/);
      await page.getByRole('tab', { name: 'Whole document' }).click();
      await expectNoViolations(page, 'whole document');
      await page.getByRole('button', { name: 'Questions for your translator' }).click();
      await expectNoViolations(page, 'questions');
      await page.getByRole('button', { name: 'Back to the results' }).click();
      await openExample(page, /Holiday club/);
      await expectNoViolations(page, 'Urdu');
    });
  });
}

test.describe('with a copy of the site kept', () => {
  test.use({ serviceWorkers: 'allow' });

  test('axe finds nothing in the controls of the About page', async ({ page }) => {
    await page.goto('./about.html');
    await page.getByRole('button', { name: 'Keep a copy on this computer' }).click();
    await expect(page.getByRole('button', { name: 'Remove the copy' })).toBeFocused();
    await expectNoViolations(page, 'a copy kept');
  });
});

/** The narrowest window that WCAG asks for, which is also 1280 pixels at 400%. */
test('no page scrolls sideways at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const overflow = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await openNotFoundPage(page);
  expect(await overflow(), '404.html').toBeLessThanOrEqual(0);
  for (const address of ['./evidence.html', './about.html', './']) {
    await page.goto(address);
    await page.waitForLoadState('networkidle');
    expect(await overflow(), address).toBeLessThanOrEqual(0);
  }
  await openExample(page, /Holiday club/);
  expect(await overflow(), 'results').toBeLessThanOrEqual(0);
  await page.getByRole('tab', { name: 'Whole document' }).click();
  expect(await overflow(), 'whole document').toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Questions for your translator' }).click();
  expect(await overflow(), 'questions').toBeLessThanOrEqual(0);
});

test('controls are large enough to press', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await openExample(page, /Appointment letter/);
  const small = await page.locator('button:visible, select:visible, summary:visible, label.button:visible').evaluateAll((controls) =>
    controls.map((control) => ({ text: control.textContent, ...control.getBoundingClientRect().toJSON() as DOMRect }))
      .filter(({ width, height }) => width < 24 || height < 24)
      .map(({ text, width, height }) => `${text}: ${width} x ${height}`),
  );
  expect(small).toEqual([]);
});

test('texts with larger spacing stay whole', async ({ page }) => {
  // Text spacing as WCAG 1.4.12 describes it, set from outside the page.
  await page.goto('./');
  await openExample(page, /Appointment letter/);
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }');
    document.adoptedStyleSheets.push(sheet);
  });
  const cut = await page.locator('button:visible, h3:visible, .place p:visible').evaluateAll((nodes) =>
    nodes.filter((node) => getComputedStyle(node).overflow !== 'visible' && node.scrollWidth > node.clientWidth + 1).map(({ textContent }) => textContent),
  );
  expect(cut).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`with a ${colorScheme} contrast theme, the marked words can be read and stand out`, async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    await page.goto('./');
    await openExample(page, /Appointment letter/);
    const styles = await results(page).locator('.place mark').first().evaluate((mark) => {
      const { color, backgroundColor, borderBottomStyle } = getComputedStyle(mark);
      return { color, backgroundColor, borderBottomStyle, words: getComputedStyle(mark.parentElement!).color };
    });
    expect(styles.color).toBe(styles.words);
    expect(styles.color).not.toBe(styles.backgroundColor);
    expect(styles.borderBottomStyle).toBe('dashed');
    const tabs = await results(page).getByRole('tab').evaluateAll((all) => all.map((tab) => getComputedStyle(tab)).map(({ color, backgroundColor }) => [color, backgroundColor]));
    expect(tabs[0], 'the chosen tab stands out').not.toEqual(tabs[1]);
    const highlight = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.cssText = 'forced-color-adjust: none; color: HighlightText; background: Highlight';
      const { color, backgroundColor } = getComputedStyle(probe);
      return [color, backgroundColor];
    });
    expect(tabs[0]).toEqual(highlight);
  });
}
