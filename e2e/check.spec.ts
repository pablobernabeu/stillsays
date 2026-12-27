import { readFileSync } from 'node:fs';
import { COMPARE, compare, expect, FAITHFUL, fill, FIXTURE, heading, hints, LETTER, openExample, pane, places, POLISH, results, test } from './site.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('the tool is in view on a laptop without scrolling', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compare a text with its translation');
  await expect(pane(page, 'original')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: COMPARE })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const side of ['original', 'translation'] as const) {
    const file = { name: `${side}.txt`, mimeType: 'text/plain', buffer: Buffer.from(side === 'original' ? LETTER.original : LETTER.other) };
    await page.locator(`#translation-${side === 'original' ? 'original' : 'other'}-file`).setInputFiles(file);
    await expect(page.getByRole('region', { name: `Text of ${side}.txt` })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: COMPARE })).toBeInViewport({ ratio: 1 });
});

test('the first page does not wait for the engine or the translator', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.reload();
  await expect(pane(page, 'original')).toBeVisible();
  // The engine is fetched last, once the page has nothing else to do.
  await expect.poll(() => asked.filter((path) => path.endsWith('.js')).at(-1)).toBe('/stillsays/background.js');
  expect(asked.filter((path) => path.includes('translat'))).toEqual([]);
});

test('pasted texts give one place, with both passages, a thread and a question', async ({ page }) => {
  await compare(page, LETTER);
  await expect(page.getByLabel('Language of the translation')).toHaveValue('es');
  await expect(heading(page)).toHaveText('1 place to look at');
  const card = places(page).first();
  await expect(card).toContainText('The English says ‘01632 960 147’ and the Spanish says ‘01632 960 174’.');
  await expect(card.locator('mark')).toContainText(['01632 960 147', '5 May', '01632 960 174', '5 de mayo']);
  await expect(card.locator('svg path').first()).toBeAttached();
  await expect(card).toContainText('Should the Spanish say ‘01632 960 147’ here, as the English does?');
});

test('a pair without findings gets the agreed sentence and still the limits', async ({ page }) => {
  await compare(page, FAITHFUL);
  await expect(heading(page)).toHaveText('Nothing found by these checks. This does not mean that the translation is right.');
  await expect(results(page)).toContainText('something left out, the checks pointed to only about 1 in 4.');
  await expect(page.getByRole('heading', { name: 'Errors that these checks miss' })).toBeVisible();
  await expect(results(page)).toContainText('checked by a qualified translator who did not make it');
  await expect(results(page)).not.toContainText('times smaller than in the English');
  await expect(results(page)).toContainText('A figure such as ‘5.000’ or ‘5,000’ in Spanish beside ‘5’ in the English');
  await expect(results(page)).toContainText('Headers and footers of Word files');
  await expect(results(page)).toContainText('Decimals written with a raised dot');
});

test('hints that the tests rule out in a language are left out, and the results say so', async ({ page, context }) => {
  const leftOut = 'Some findings are not shown, because in tests findings of their kind were false too often in this language.';
  const line = 'Numbers that the check is less sure of, such as those missing or added with no other in their place, and amounts that may have been put into other units. In tests, such hints were false too often in Spanish, so they are left out.';
  const lost = { ...FAITHFUL, other: FAITHFUL.other.replace('al 01632 960 147 ', '') };
  await compare(page, lost);
  await expect(heading(page)).toHaveText('1 weaker hint to look at');
  await expect(results(page)).not.toContainText(leftOut);
  await expect(results(page)).not.toContainText(line);

  const evidence = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  evidence.languages.find(({ lang }: { lang: string }) => lang === 'es').weakDisplay.number.rules = 'off';
  await context.route('**/evidence.json', (route) => route.fulfill({ json: evidence }));
  await page.reload();
  await compare(page, lost);
  await expect(heading(page)).toHaveText('These checks found nothing certain enough to show. This does not mean that the translation is right.');
  await expect(places(page)).toHaveCount(0);
  await expect(results(page).locator('.results-detail')).toContainText(leftOut);
  await expect(results(page).locator('.limits')).toContainText(line);

  // The sheet of questions gets filed or forwarded, so it says so too.
  await compare(page, { ...lost, original: `${lost.original} Reply within 28 days.`, other: `${lost.other} Responda en un plazo de 18 días.` });
  await expect(heading(page)).toHaveText('1 place to look at');
  await results(page).getByRole('button', { name: 'Questions for your translator' }).click();
  await expect(page.locator('.questions-limits')).toContainText(leftOut);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy as text' }).click();
  await expect(page.getByText('The questions were copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(leftOut);
  await page.getByRole('button', { name: 'Back to the results' }).click();

  // Where nothing was left out, only the list of what is not checked names the hints.
  await compare(page, FAITHFUL);
  await expect(heading(page)).toHaveText('Nothing found by these checks. This does not mean that the translation is right.');
  await expect(results(page)).not.toContainText(leftOut);
  await expect(results(page).locator('.limits')).toContainText(line);
});

test('a possible lost ‘not’ is announced and in view, also where it is only a hint', async ({ page }) => {
  await compare(page, POLISH);
  await expect(heading(page)).toHaveText('1 place to look at');
  await expect(results(page)).toContainText('1 weaker hint follows them, about a possible lost or added ‘not’.');
  const hint = hints(page).locator('.place');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('You do not have to pay for the trip.');
  await expect(hints(page)).toContainText('a lost ‘not’ turns a sentence into its opposite');
  // The steps reach it as well.
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(hint.getByRole('heading')).toBeFocused();
});

test('the limits carry the measured figures for the language, and their link leaves the texts alone', async ({ page, context }) => {
  await compare(page, LETTER);
  const limits = results(page).locator('.limits');
  await expect(limits).toContainText(/missed about\s1\sin\s\d+ lost negatives in Spanish \(420 tested\)/);
  await expect(limits).toContainText(/raised \d\.\d false flags on average, .* among the main findings/);
  const [opened] = await Promise.all([
    context.waitForEvent('page'),
    limits.getByRole('link', { name: 'All the test figures for Spanish' }).click(),
  ]);
  await expect(opened).toHaveURL(/evidence\.html#es$/);
  await expect(opened.getByRole('table', { name: 'Planted errors in Spanish' })).toBeVisible();
  await opened.close();
  await expect(places(page)).toHaveCount(1);
});

test('a language without tests says so, and gives hints only', async ({ page }) => {
  await fill(page, { ...LETTER, other: 'Bitte rufen Sie vor dem 5. Mai an: 01632 960 174. Das Büro ist am Montag geschlossen.' });
  const language = page.getByLabel('Language of the translation');
  await expect(language).toHaveValue('de');
  await expect(language.locator('optgroup[label="Not tested yet"] option').filter({ hasText: 'German' })).toHaveCount(1);
  await expect(page.getByText('The checks have not been tested in German, so everything that they find is shown as a hint.')).toBeVisible();
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(heading(page)).toHaveText(/^\d+ weaker hints? to look at$/);
  await expect(hints(page).locator('.place')).not.toHaveCount(0);
  await expect(places(page).filter({ hasText: '01632 960 174' }).first()).toBeVisible();
  await expect(results(page).getByRole('link', { name: /test figures/ })).toHaveCount(0);
  await expect(results(page)).toContainText('Words such as ‘thousand’ and ‘million’ in German, which the page cannot read.');
});

test('the examples list planted errors and say what the checks never find', async ({ page }) => {
  await openExample(page, /Appointment letter/);
  const note = results(page).locator('.results-example');
  await expect(note).toContainText(/has \w+ planted errors, and the checks list \w+ of them as main findings\./);
  await expect(note).toContainText('The checks never find');
  await expect(places(page).first()).toBeVisible();
});

test('an example promises a later finding only where the translation is on offer', async ({ page }) => {
  // The models are fetched before a build, and a copy of the site may lack some of them.
  for (const example of [/Appointment letter/, /Holiday club/]) {
    await openExample(page, example);
    await expect(results(page).locator('.translation')).toContainText(/Also translate it back|has no translation model/);
    const offers = await results(page).getByRole('button', { name: /Also translate it back/ }).count();
    const note = (await results(page).locator('.results-example').textContent()) ?? '';
    expect(note.includes('after the translation into English')).toBe(offers > 0);
  }
});

test('the Urdu example reads from right to left, and the English around it does not', async ({ page }) => {
  await openExample(page, /Holiday club/);
  await expect(pane(page, 'translation')).toHaveAttribute('dir', 'rtl');
  const card = places(page).filter({ hasText: '16 July' }).first();
  await expect(card.getByRole('heading')).toContainText('۲۶ جولائی');
  const urdu = card.locator('.column-other [lang="ur"]').first();
  await expect(urdu).toHaveAttribute('dir', 'rtl');
  expect(await urdu.evaluate((node) => getComputedStyle(node).textAlign)).toMatch(/right|start/);
  await expect(card.locator('mark', { hasText: '۲۶ جولائی' })).toBeVisible();
});

test('two English versions are compared under Rewrite', async ({ page }) => {
  await page.getByRole('tab', { name: 'Rewrite' }).click();
  const original = 'Residents must register by 19 March 2027 in order to keep the service.';
  await compare(page, { original, other: 'You should register by 19 March 2027 if you want to keep the service.' }, 'rewrite');
  await expect(places(page).first()).toContainText('The original says ‘must’ and the rewrite says ‘should’.');
  await expect(places(page).first()).toContainText('Ask the author');
  await expect(results(page).getByRole('button', { name: /Also translate/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Rewrite' })).toHaveAttribute('aria-selected', 'true');
});

test('texts under the wrong tab can be moved, and what was there can be brought back', async ({ page }) => {
  await page.getByRole('tab', { name: 'Rewrite' }).click();
  await fill(page, { original: 'My earlier original.', other: 'My earlier rewrite.' }, 'rewrite');
  await page.getByRole('tab', { name: 'Translation' }).click();
  const english = 'You must reply by 5 May 2027, and you must bring your letter with you to the office.';
  await fill(page, { original: english, other: english.replaceAll('must', 'should') });
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'belong under Rewrite' })).toBeVisible();
  await page.getByRole('button', { name: 'Move both texts to Rewrite' }).click();
  await expect(page.getByRole('tab', { name: 'Rewrite' })).toHaveAttribute('aria-selected', 'true');
  await expect(places(page).first()).toContainText('‘must’');
  await page.getByRole('button', { name: 'Put them back' }).click();
  await expect(pane(page, 'rewrite')).toHaveValue('My earlier rewrite.');
});

test('an empty side and an unknown language are explained where they are', async ({ page }) => {
  await pane(page, 'original').fill(LETTER.original);
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(page.getByText('Add the translation first.')).toBeVisible();
  await expect(pane(page, 'translation')).toBeFocused();

  await pane(page, 'translation').fill('01632 960 147');
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(page.getByText('Choose the language of the translation.')).toBeVisible();
  const language = page.getByLabel('Language of the translation');
  await expect(language).toBeFocused();
  await language.selectOption({ label: 'Another language' });
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(results(page)).toBeVisible();
});

test('a short original keeps English, unless the other side is English', async ({ page }) => {
  const language = page.getByLabel('Language of the original');
  await pane(page, 'original').fill('Please call 01632 960 147.');
  await page.waitForTimeout(400);
  await expect(language).toHaveValue('en');
  await pane(page, 'translation').fill(LETTER.other);
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(results(page)).toBeVisible();

  await fill(page, { original: 'Llame: 01632 960 147.', other: LETTER.original });
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(page.getByText('Choose the language of the original.')).toBeVisible();
});

test('a short Spanish notice is not taken for Romanian', async ({ page }) => {
  await compare(page, {
    original: 'The meeting for parents of the third year is on Thursday 4 March at 5pm in the music room of the school. You do not have to book. The door in Mayor Street opens at 4.45pm.',
    other: 'La reunión de padres de la clase de tercero es el jueves 4 de marzo a las 17:00 en la sala de música de la escuela. No hace falta reservar. La puerta de la calle Mayor abre a las 16:45.',
  });
  await expect(page.getByLabel('Language of the translation')).toHaveValue('es');
  await expect(heading(page)).toHaveText('Nothing found by these checks. This does not mean that the translation is right.');
});

test('a language that the user chose is not undone by a guess', async ({ page }) => {
  await pane(page, 'translation').fill(LETTER.other);
  const language = page.getByLabel('Language of the translation');
  await expect(language).toHaveValue('es');
  await language.selectOption('pt');
  await pane(page, 'translation').press('End');
  await pane(page, 'translation').pressSequentially(' Gracias.');
  await page.waitForTimeout(400);
  await expect(language).toHaveValue('pt');
});

test.describe('a text in another language than the one chosen by hand', () => {
  const original = 'You do not have to pay on the day. The school will send a letter to your family before the trip.';
  // The Portuguese has lost the 'not', and its 'no' ('on the') would count as a negative in Spanish.
  const other = 'Tem de pagar no próprio dia. A escola vai enviar uma carta para a sua família antes da visita.';
  const message = 'The translation looks like Portuguese, but Spanish is chosen.';

  test('is pointed out, and the choice stays until the button is pressed', async ({ page }) => {
    const language = page.getByLabel('Language of the translation');
    const mismatch = page.getByRole('status').filter({ hasText: 'looks like' });
    await fill(page, LETTER);
    await language.selectOption('es');
    await pane(page, 'translation').fill(other);
    await expect(mismatch).toContainText(message);
    await expect(language).toHaveValue('es');

    // It is not read out again while the text is corrected.
    const line = await page.getByText(message).elementHandle();
    await pane(page, 'translation').press('End');
    await pane(page, 'translation').pressSequentially(' Obrigado.');
    await page.waitForTimeout(400);
    expect(await line!.evaluate((node) => node.isConnected)).toBe(true);

    await pane(page, 'original').fill(original);
    await language.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Change to Portuguese' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(language).toBeFocused();
    await expect(language).toHaveValue('pt');
    await expect(mismatch).toHaveCount(0);
    await page.getByRole('button', { name: COMPARE }).click();
    await expect(places(page).first()).toContainText('The English says ‘not’, and the checks found no negative word in the Portuguese.');
  });

  test('is pointed out in a file as well', async ({ page }) => {
    await page.getByLabel('Language of the translation').selectOption('es');
    await page.locator('#translation-other-file').setInputFiles({ name: 'carta.txt', mimeType: 'text/plain', buffer: Buffer.from(other) });
    await expect(page.getByText(message)).toBeVisible();
    await page.getByRole('button', { name: 'Change to Portuguese' }).click();
    await expect(page.getByLabel('Language of the translation')).toHaveValue('pt');
    await expect(page.getByText(message)).toHaveCount(0);
  });

  test('is left alone where the page cannot know the language', async ({ page }) => {
    const language = page.getByLabel('Language of the translation');
    // Short Czech sentences that share their frequent words with Polish.
    const czech = 'Nejezte 6 hodin před vyšetřením. Vodu můžete pít do 7:30. Od ledna do března je oddělení otevřené i o víkendu.';
    await pane(page, 'translation').fill(czech);
    await expect(language).toHaveValue('pl');
    for (const [chosen, text] of [
      ['cs', czech],
      ['und', czech],
      // A few words of Russian without the letters that Bulgarian does not have.
      ['ru', 'Оплатите счет до 5 мая.'],
    ] as const) {
      await pane(page, 'translation').fill('');
      await language.selectOption(chosen);
      await pane(page, 'translation').fill(text);
      await page.waitForTimeout(400);
      await expect(page.getByText('looks like')).toHaveCount(0);
    }
  });

  test('is not pointed out where the user saw the text and set the guess aside, also after the text comes back', async ({ page }) => {
    const language = page.getByLabel('Language of the translation');
    await fill(page, { original, other });
    await expect(language).toHaveValue('pt');
    // As with the arrow keys, which choose each language on the way.
    for (const chosen of ['pl', 'ro', 'es']) await language.selectOption(chosen);
    await page.waitForTimeout(400);
    await expect(page.getByText('looks like')).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear both' }).click();
    await page.getByRole('button', { name: 'Put them back' }).click();
    await expect(pane(page, 'translation')).toHaveValue(other);
    await expect(language).toHaveValue('es');
    await page.waitForTimeout(400);
    await expect(page.getByText('looks like')).toHaveCount(0);
    // The same text after a small change, and then two new ones, the first in the language that was guessed before.
    await pane(page, 'translation').fill(`${other} Obrigado.`);
    await page.waitForTimeout(400);
    await expect(page.getByText('looks like')).toHaveCount(0);
    await pane(page, 'translation').fill('O dentista atende às segundas-feiras. Leve o cartão de saúde e não coma nada antes.');
    await expect(page.getByText(message)).toBeVisible();
    await pane(page, 'translation').fill(POLISH.other);
    await expect(page.getByText('The translation looks like Polish, but Spanish is chosen.')).toBeVisible();
  });

  // In Windows-1253, a Greek letter stands 0x2D0 below its place in Unicode. Without a language, the file reads as Cyrillic.
  const greek = 'Το ραντεβο σας ειναι στις 14 Απριλιου στις 9.30. Μην φατε τιποτα για 6 ωρες πριν απο την εξεταση και φερτε αυτη την επιστολη.';
  const bytes = Buffer.from([...greek].map((letter) => (letter > '\u0370' ? letter.charCodeAt(0) - 0x2d0 : letter.charCodeAt(0))));

  test('is not pointed out in an old file that was read again in the language chosen', async ({ page }) => {
    await page.locator('#translation-other-file').setInputFiles({ name: 'epistoli.txt', mimeType: 'text/plain', buffer: bytes });
    const text = page.getByRole('region', { name: 'Text of epistoli.txt' });
    await expect(text).toBeVisible();
    await expect(text).not.toContainText('ραντεβο');
    await page.getByLabel('Language of the translation').selectOption('el');
    await expect(text).toContainText('Το ραντεβο σας ειναι στις 14 Απριλιου');
    await page.waitForTimeout(400);
    await expect(page.getByText('looks like')).toHaveCount(0);
  });

  test('decides about the letters of an old file, even when it is chosen before the file is read', async ({ page }) => {
    const text = page.getByRole('region', { name: 'Text of epistoli.txt' });
    const list = await page.getByLabel('Language of the translation').elementHandle();
    // Both events come in one go, before the worker can answer.
    await page.locator('#translation-other-file').evaluate(
      (input: HTMLInputElement, [select, codes]) => {
        const files = new DataTransfer();
        files.items.add(new File([new Uint8Array(codes)], 'epistoli.txt', { type: 'text/plain' }));
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        (select as HTMLSelectElement).value = 'el';
        select!.dispatchEvent(new Event('change', { bubbles: true }));
      },
      [list, [...bytes]] as const,
    );
    await expect(text).toContainText('Το ραντεβο σας ειναι στις 14 Απριλιου');
    await expect(page.getByText('looks like')).toHaveCount(0);
  });

  test('decides about the letters of an old file by the last of two quick choices', async ({ page }) => {
    await page.locator('#translation-other-file').setInputFiles({ name: 'epistoli.txt', mimeType: 'text/plain', buffer: bytes });
    const text = page.getByRole('region', { name: 'Text of epistoli.txt' });
    await expect(text).toBeVisible();
    await page.getByLabel('Language of the translation').evaluate((select: HTMLSelectElement) => {
      for (const lang of ['de', 'el']) {
        select.value = lang;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await expect(text).toContainText('Το ραντεβο σας ειναι στις 14 Απριλιου');
  });
});

test('replaced texts can be brought back', async ({ page }) => {
  await fill(page, LETTER);
  await page.getByRole('button', { name: /Appointment letter/ }).click();
  await page.getByRole('button', { name: 'Put them back' }).click();
  await expect(pane(page, 'original')).toHaveValue(LETTER.original);
  await page.getByRole('button', { name: 'Clear both' }).click();
  await expect(pane(page, 'translation')).toHaveValue('');
  await page.getByRole('button', { name: 'Put them back' }).click();
  await expect(pane(page, 'translation')).toHaveValue(LETTER.other);
});

test('nothing about the texts is stored', async ({ page }) => {
  await compare(page, LETTER);
  await places(page).getByRole('button', { name: 'Fine as it is' }).click();
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.getByRole('button', { name: 'Questions for your translator' }).click();
  const stored = await page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: await indexedDB.databases(),
    cookies: document.cookie,
    caches: await caches.keys(),
    history: history.state as unknown,
    address: location.hash + location.search,
  }));
  // The theme was chosen, so it is kept, but only until the tab is closed.
  expect(stored).toEqual({
    local: {}, session: { 'stillsays-theme': 'dark' }, databases: [], cookies: '', caches: [], history: { sheet: true }, address: '',
  });
});

test('every field for the user’s words asks the browser not to keep them', async ({ page }) => {
  await compare(page, LETTER);
  await places(page).getByRole('button', { name: 'Add a note' }).click();
  await expect(page.getByRole('textbox', { name: /note/i })).toBeFocused();
  const fields = page.locator('textarea, input:not([type="file"])');
  // Two texts under each tab, and the note.
  await expect(fields).toHaveCount(5);
  const asked = await fields.evaluateAll((all) =>
    (all as HTMLTextAreaElement[]).map((field) => [field.getAttribute('autocomplete'), field.form?.getAttribute('autocomplete')]),
  );
  // In Edge, the value of the field alone is not enough. See `unsaved` in src/app/dom.ts.
  expect(asked).toEqual(Array(5).fill(['off', 'off']));
});

test('300 sentences are compared without freezing the page', async ({ page }) => {
  const line = (n: number): Record<'en' | 'es', string> => ({
    en: `Room ${n} opens at 9.30am on ${(n % 28) + 1} May and holds ${n + 40} people with their bags.`,
    es: `La sala ${n} abre a las 9:30 el ${(n % 28) + 1} de mayo y tiene sitio para ${n + (n % 10 === 0 ? 41 : 40)} personas con sus bolsas.`,
  });
  const lines = Array.from({ length: 300 }, (_, index) => line(index + 100));
  await fill(page, { original: lines.map(({ en }) => en).join('\n'), other: lines.map(({ es }) => es).join('\n') });
  await page.evaluate(() => {
    const tasks: number[] = [];
    new PerformanceObserver((list) => tasks.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: 'longtask' });
    Object.assign(globalThis, { tasks });
  });
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(heading(page)).toHaveText('30 places to look at', { timeout: 20_000 });
  const longest = await page.evaluate(() => Math.max(0, ...(globalThis as unknown as { tasks: number[] }).tasks));
  test.info().annotations.push({ type: 'longest task', description: `${Math.round(longest)} ms` });
  expect(longest).toBeLessThan(1000);
});

test('a text that is too long to compare is refused with advice', async ({ page }) => {
  await pane(page, 'translation').fill('Otra línea de la lista, que es muy larga y no termina nunca.');
  // Typing so many lines takes the browser of the tests a minute, and pasting them none.
  await pane(page, 'original').evaluate((field: HTMLTextAreaElement) => {
    field.value = 'Another line of the list.\n\n'.repeat(3001);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'One of the texts has 3,001 sentences' })).toContainText('Compare them in parts');
  await expect(pane(page, 'original')).not.toHaveValue('');
});

test.describe('two texts that make no useful pair', () => {
  const paragraphs = (texts: string[]): string => texts.join('\n\n');
  const ENGLISH = [
    'Your child will spend three days at the centre.', 'The coach leaves the school at 8.15am on Wednesday.',
    'The trip costs £180 for each child.', 'Please pay the first part by 5 February.',
    'Each child needs warm clothes and a raincoat.', 'Please do not pack any medicines in the bag.',
    'We will call you if your child is ill.', 'Please return the form by 29 January.',
    'You can reach the school office on 01632 960 148.', 'We look forward to a good trip with your children.',
  ];
  const SPANISH = [
    'Su hijo pasará tres días en el centro.', 'El autocar sale del colegio a las 8:15 el miércoles.',
    'El viaje cuesta 180 £ por cada niño.', 'Por favor, pague la primera parte antes del 5 de febrero.',
    'Cada niño necesita ropa de abrigo y un impermeable.', 'Por favor, no ponga medicamentos en la bolsa.',
    'Le llamaremos si su hijo está enfermo.', 'Por favor, devuelva el formulario antes del 29 de enero.',
    'Puede llamar a la oficina del colegio al 01632 960 148.', 'Esperamos hacer un buen viaje con sus hijos.',
  ];

  test('the same text twice is said to be the same', async ({ page }) => {
    await page.getByRole('tab', { name: 'Rewrite' }).click();
    await compare(page, { original: paragraphs(ENGLISH), other: paragraphs(ENGLISH) }, 'rewrite');
    await expect(heading(page)).toHaveText('The two versions are exactly the same');
    await expect(results(page)).toContainText('check that you chose the right files');
  });

  test('a text that stops early is named, with its last words', async ({ page }) => {
    await compare(page, { original: paragraphs(ENGLISH), other: paragraphs(SPANISH.slice(0, 4)) });
    const warning = results(page).locator('.results-warnings');
    await expect(warning).toContainText(/^The Spanish seems to stop early, after ‘Por favor, pague la primera parte antes del 5 de febrero’\. Nothing in it corresponds to the last [56] passages of the English\./);
  });

  test('two texts about different things are called in question', async ({ page }) => {
    const cats = [
      'Los gatos duermen casi todo el día y cazan de noche.', 'Los trenes de vapor fueron sustituidos por los eléctricos.',
      'La receta lleva 400 gramos de harina y dos huevos.', 'El museo abrió sus puertas en 1897.',
      'La lluvia cayó sin parar sobre la ciudad vieja.', 'El pintor vivió en una casa pequeña junto al mar.',
      'Los peces de colores necesitan agua limpia.', 'La orquesta tocó hasta las 23:45.',
      'El puente mide 312 metros y tiene nueve arcos.', 'Las abejas hacen miel con el polen de las flores.',
    ];
    await compare(page, { original: paragraphs(ENGLISH), other: paragraphs(cats) });
    await expect(heading(page)).toHaveText('These two texts may not belong together');
  });
});
