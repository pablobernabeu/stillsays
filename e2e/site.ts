/** What all browser tests share. */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');

/** Test results with invented figures, so that the tests do not depend on the latest benchmark. */
export const FIXTURE = resolve(root, 'test/app/fixtures/evidence.json');

export const hasModel = (lang: string): boolean => existsSync(resolve(root, 'public/models', lang));
export const noModel = (lang: string): string => `no model for ${lang}, run 'npm run models -- ${lang}'`;

/** Playwright's own remark in the tests that run without the offline copy. */
const BLOCKED = /Service Worker registration blocked by Playwright/;

interface Watched {
  /** Faults that a test expects, such as a file that it made unavailable. */
  expectedErrors: RegExp[];
  watch: void;
}

/** Every test also fails if the page asks another site for anything or reports a fault. */
export const test = base.extend<Watched>({
  expectedErrors: async ({}, use) => use([]),
  watch: [
    async ({ context, expectedErrors, baseURL }, use) => {
      const elsewhere: string[] = [];
      const faults: string[] = [];
      context.on('request', (request) => {
        const url = request.url();
        if (!url.startsWith(baseURL!) && !/^(?:blob|data):/.test(url)) elsewhere.push(url);
      });
      context.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') faults.push(message.text());
      });
      context.on('weberror', (error) => faults.push(error.error().message));
      await context.route('**/evidence.json', (route) => route.fulfill({ path: FIXTURE }));
      await use();
      expect(elsewhere, 'requests to other sites').toEqual([]);
      const expected = [BLOCKED, ...expectedErrors];
      expect(faults.filter((fault) => !expected.some((pattern) => pattern.test(fault))), 'faults on the page').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Chrome reports the status of the page itself. Tests that open a wrong address expect it. */
export const NOT_FOUND = /status of 404 \(Not Found\)/;

export async function openNotFoundPage(page: Page): Promise<void> {
  const response = await page.goto('./no/such/page');
  expect(response?.status()).toBe(404);
}

export const COMPARE = 'Compare the two versions';

export interface Texts {
  original: string;
  other: string;
}

/** A pair with a telephone number that changed, long enough for the language to be guessed. */
export const LETTER: Texts = {
  original: 'Please call 01632 960 147 before 5 May. The office is closed on Monday. Bring a letter with your name and your address.',
  other: 'Llame al 01632 960 174 antes del 5 de mayo. La oficina está cerrada los lunes. Traiga una carta con su nombre y su dirección.',
};

export const FAITHFUL: Texts = { ...LETTER, other: LETTER.other.replace('174', '147') };

/** Three errors that the checks find by rule: a telephone number, a lost 'not' and a number of days. */
export const THREE: Texts = {
  original: 'Please call 01632 960 147 before 5 May.\n\nYou do not have to pay for the visit.\n\nPlease reply to this letter within 28 days.\n\nThe office is closed on Monday, but you can write to us.',
  other: 'Llame al 01632 960 174 antes del 5 de mayo.\n\nUsted tiene que pagar por la visita.\n\nResponda a esta carta en un plazo de 18 días.\n\nLa oficina está cerrada los lunes, pero usted nos puede escribir.',
};

/** In Polish the word lists alone give hints only for a lost 'not'. The file with the test results says so. */
export const POLISH: Texts = {
  original: 'Please call 01632 960 147 before 5 May.\n\nYou do not have to pay for the trip.\n\nYour child must bring a raincoat and good shoes.',
  other: 'Prosimy o telefon pod numer 01632 960 174 przed 5 maja.\n\nMuszą Państwo zapłacić za wycieczkę.\n\nDziecko musi zabrać kurtkę przeciwdeszczową i dobre buty.',
};

export const pane = (page: Page, side: string): Locator => page.getByRole('textbox', { name: `Text of the ${side}` });

export async function fill(page: Page, { original, other }: Texts, otherSide = 'translation'): Promise<void> {
  await pane(page, 'original').fill(original);
  await pane(page, otherSide).fill(other);
}

export async function compare(page: Page, texts: Texts, otherSide?: string): Promise<void> {
  await fill(page, texts, otherSide);
  await page.getByRole('button', { name: COMPARE }).click();
  await expect(results(page)).toBeVisible();
}

export const results = (page: Page): Locator => page.locator('.results:visible');
export const places = (page: Page): Locator => results(page).locator('.place');
export const heading = (page: Page): Locator => results(page).getByRole('heading', { level: 2 }).first();

/** Groups of weaker hints, below the main findings. */
export const hints = (page: Page): Locator => results(page).locator('details.hints');

export async function openExample(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('button', { name }).click();
  await expect(places(page).first()).toBeVisible();
}
