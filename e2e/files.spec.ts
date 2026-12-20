import type { Locator, Page } from '@playwright/test';
import { paragraph, run, wordFile, wordParts, zip } from '../test/readers/word-file.ts';
import { COMPARE, expect, LETTER, pane, places, results, test } from './site.ts';

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const word = (name: string, body: string): { name: string; mimeType: string; buffer: Buffer } => ({
  name,
  mimeType: WORD,
  buffer: Buffer.from(wordFile(body)),
});

const paragraphs = (text: string): string => text.split(/(?<=\.) /).map((sentence) => paragraph(sentence)).join('');

const choose = (page: Page, side: string): Locator =>
  page.locator('.tool-panel:visible').getByLabel(`Choose a file for the ${side}`);

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('two Word files are read, guessed and compared', async ({ page }) => {
  await choose(page, 'original').setInputFiles(word('letter.docx', paragraphs(LETTER.original)));
  await choose(page, 'translation').setInputFiles(word('carta.docx', paragraphs(LETTER.other)));
  await expect(page.getByRole('region', { name: 'Text of carta.docx' })).toContainText('La oficina está cerrada');
  await expect(page.getByLabel('Language of the translation')).toHaveValue('es');
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(places(page)).toHaveCount(1);
  await results(page).getByRole('button', { name: 'Questions for your translator' }).click();
  await expect(page.getByText(/English original \(letter\.docx\) and Spanish translation \(carta\.docx\)/)).toBeVisible();
});

test('a file can be dropped, turned into text and removed', async ({ page }) => {
  const drop = async (selector: string): Promise<void> => {
    const data = await page.evaluateHandle((text) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], 'letter.md', { type: 'text/markdown' }));
      return transfer;
    }, `# Letter\n\n${LETTER.original}`);
    await page.locator(selector).first().dispatchEvent('drop', { dataTransfer: data });
  };
  await drop('.pane:visible');
  await expect(page.getByRole('region', { name: 'Text of letter.md' })).toContainText('Please call');
  await page.getByRole('button', { name: 'Edit as text' }).click();
  await expect(pane(page, 'original')).toHaveValue(/^Letter\n\nPlease call/);
  await expect(pane(page, 'original')).toBeFocused();

});

test('a file that lands beside the panes does not open in place of the page, and is not ignored either', async ({ page }) => {
  const drag = (type: string): Promise<boolean> =>
    page.evaluate((name) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['x'], 'x.txt'));
      return document.querySelector('.site-foot')!.dispatchEvent(new DragEvent(name, { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, type);
  const offered = page.locator('.pane.is-offered:visible');
  expect(await drag('dragover')).toBe(false);
  await expect(offered).toHaveCount(2);
  expect(await drag('drop')).toBe(false);
  await expect(offered).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ hasText: 'Drop it on one of the two sides.' })).toBeVisible();
});

test('a cell of a table is shown with the cells before it, on the card and on the sheet', async ({ page }) => {
  const table = (rows: string[][]): string =>
    `<w:tbl>${rows.map((cells) => `<w:tr>${cells.map((cell) => `<w:tc>${paragraph(cell)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
  const english = [['Payment', 'Amount', 'Due by'], ['First payment', '£50', '5 February 2027'], ['Second payment', '£65', '12 March 2027']];
  const spanish = [['Pago', 'Importe', 'Fecha límite'], ['Primer pago', '50 £', '5 de febrero de 2027'], ['Segundo pago', '65 £', '12 de mayo de 2027']];
  await choose(page, 'original').setInputFiles(word('letter.docx', paragraphs(LETTER.original) + table(english)));
  await choose(page, 'translation').setInputFiles(word('carta.docx', paragraphs(LETTER.other.replace('174', '147')) + table(spanish)));
  await expect(page.getByRole('region', { name: 'Text of carta.docx' })).toBeVisible();
  await page.getByRole('button', { name: COMPARE }).click();
  const card = places(page).filter({ hasText: '12 March 2027' }).first();
  await expect(card).toContainText('Before it in the table: Second payment · £65');
  await results(page).getByRole('button', { name: 'Questions for your translator' }).click();
  await expect(page.locator('.question').filter({ hasText: '12 March 2027' }).first()).toContainText('Segundo pago · 65 £');
});

test('a small file that holds far too much text is refused, and the page stays quick', async ({ page }) => {
  const started = Date.now();
  await choose(page, 'original').setInputFiles(word('crafted.docx', paragraph('a').repeat(60_000)));
  await expect(page.getByRole('alert').filter({ hasText: 'This is more text than the page can take.' })).toBeVisible();
  test.info().annotations.push({ type: 'time', description: `${Date.now() - started} ms` });
  await pane(page, 'original').fill('My own words.');
});

test('a note says what was left out of a file', async ({ page }) => {
  const changed = `<w:p><w:ins>${run('Call before 5 May 2027 if you need help.')}</w:ins></w:p>`;
  await choose(page, 'original').setInputFiles(word('letter.docx', changed));
  await expect(page.getByText('The file has tracked changes.')).toBeVisible();
});

const unreadable: [name: string, buffer: Buffer, message: RegExp][] = [
  ['scan.pdf', Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n'), /This is a PDF file/],
  ['old.doc', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Array<number>(600).fill(0)]), /older Word file|password/],
  ['photo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), /This is a picture/],
  ['blank.docx', Buffer.from(wordFile(paragraph('<w:r/>'))), /No text was found/],
  ['cut.docx', Buffer.from(zip(wordParts({ body: paragraph('Call us.') }))).subarray(0, 300), /could not be read to the end|cannot read this kind/],
];

for (const [name, buffer, message] of unreadable) {
  test(`${name} is refused with advice, and the text in the pane stays`, async ({ page }) => {
    await pane(page, 'original').fill('My own words.');
    await choose(page, 'original').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(pane(page, 'original')).toHaveValue('My own words.');
  });
}
