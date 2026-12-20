/**
 * Runs the translation in a real browser, under the security policy of the
 * page: ten sentences for each language, with time and memory.
 *
 *   node scripts/check-translation.ts                     Spanish and Urdu in Chromium
 *   node scripts/check-translation.ts es --browser firefox
 *   node scripts/check-translation.ts --executable <path>
 *
 * The last form is for a computer whose browser is not the build that this
 * version of Playwright expects.
 *
 * Languages without a model in public/models are skipped.
 */

import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, firefox, webkit, type Page } from '@playwright/test';
import { build } from 'esbuild';
import type * as Client from '../src/translate/client.ts';
import { WORKER_FILE } from '../src/translate/client.ts';
import { ENGINE_FOLDER } from '../src/translate/models.ts';
import { languageList, megabytes, publicFolder, root } from './models.ts';
import { hasModel } from './node-translator.ts';
import { startServer } from './serve.ts';

/** The least that the translation needs. Nothing may go to another site. */
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
].join('; ');

const SENTENCES: Record<string, string[]> = {
  es: [
    'Venga a la clínica el lunes 12 de mayo a las 9:30.',
    'Traiga su pasaporte y dos cartas recientes.',
    'No coma nada durante las ocho horas antes de la operación.',
    'Este servicio es gratuito.',
    'Si no puede venir, llámenos al 0800 123 4567.',
    'Debe responder en un plazo de 14 días.',
    'No tendrá que devolver este dinero.',
    'No tome más de cuatro comprimidos al día.',
    'Encontrará más información en www.example.org.',
    'Díganos si necesita un intérprete.',
  ],
  ur: [
    'براہ کرم پیر 12 مئی کو صبح 9:30 بجے کلینک آئیں۔',
    'اپنا پاسپورٹ اور دو حالیہ خطوط ساتھ لائیں۔',
    'آپریشن سے پہلے آٹھ گھنٹے تک کچھ نہ کھائیں۔',
    'یہ خدمت مفت ہے۔',
    'اگر آپ نہیں آ سکتے تو ہمیں 0800 123 4567 پر فون کریں۔',
    'آپ کو 14 دن کے اندر جواب دینا ہوگا۔',
    'آپ کو یہ رقم واپس نہیں کرنی پڑے گی۔',
    'ایک دن میں چار سے زیادہ گولیاں نہ لیں۔',
    'مزید معلومات www.example.org پر موجود ہیں۔',
    'اگر آپ کو مترجم کی ضرورت ہے تو ہمیں بتائیں۔',
  ],
};

declare const stillsays: typeof Client;

interface Outcome {
  firstLoadMs: number;
  secondLoadMs: number;
  translateMs: number;
  memoryBytes: number;
  translations: string[];
}

/** A site with the engine and nothing else, in a temporary folder. */
async function makeSite(folder: string, languages: string[]): Promise<void> {
  const shared = { absWorkingDir: root, bundle: true, minify: true, format: 'iife', logLevel: 'warning' } as const;
  await build({
    ...shared,
    entryPoints: ['src/translate/client.ts'],
    globalName: 'stillsays',
    outfile: join(folder, 'client.js'),
  });
  await build({ ...shared, entryPoints: ['src/translate/worker.ts'], outfile: join(folder, WORKER_FILE) });
  await mkdir(join(folder, 'models'));
  await cp(resolve(root, 'vendor/bergamot'), join(folder, ENGINE_FOLDER), { recursive: true });
  for (const lang of languages) {
    await cp(resolve(publicFolder, 'models', lang), join(folder, 'models', lang), { recursive: true });
  }
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}">`;
  await writeFile(
    join(folder, 'index.html'),
    `<!doctype html><html lang="en"><head>${head}<title>Check</title><script src="client.js"></script></head><body></body></html>`,
  );
}

function translateInPage(page: Page, lang: string, sentences: string[]): Promise<Outcome> {
  return page.evaluate(
    async ([code, texts]) => {
      if (!stillsays.canTranslate()) throw new Error('this browser cannot run the engine');
      const translator = stillsays.createTranslator({ baseUrl: document.baseURI });
      const timed = async (work: () => Promise<unknown>): Promise<number> => {
        const start = performance.now();
        await work();
        return performance.now() - start;
      };
      const firstLoadMs = await timed(() => translator.load(code));
      translator.dispose();
      const secondLoadMs = await timed(() => translator.load(code));
      let translations: string[] = [];
      const translateMs = await timed(async () => {
        translations = await translator.translate(texts);
      });
      const { memoryBytes } = translator;
      translator.dispose();
      return { firstLoadMs, secondLoadMs, translateMs, memoryBytes, translations };
    },
    [lang, sentences] as const,
  );
}

/** True when a worker started like ours is kept from reaching another site. */
function workerIsConfined(page: Page, otherSite: string): Promise<boolean> {
  return page.evaluate(async (address) => {
    const source = `fetch(${JSON.stringify(address)}).then(() => postMessage(false), () => postMessage(true))`;
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
    const confined = await new Promise<boolean>((done) => {
      worker.onmessage = ({ data }) => done(data as boolean);
    });
    worker.terminate();
    return confined;
  }, otherSite);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { browser: { type: 'string', default: 'chromium' }, executable: { type: 'string' } },
});
const asked = languageList(positionals);
const languages = (asked.length > 0 ? asked : Object.keys(SENTENCES)).filter((lang) => {
  if (SENTENCES[lang] && hasModel(lang)) return true;
  console.log(`${lang}: skipped, because ${SENTENCES[lang] ? 'its model is not in public/models' : 'there are no test sentences'}`);
  return false;
});
const kind = { chromium, firefox, webkit }[values.browser];
if (!kind) throw new Error(`unknown browser '${values.browser}'`);

if (languages.length > 0) {
  const folder = await mkdtemp(join(tmpdir(), 'stillsays-check-'));
  const closing: (() => Promise<unknown>)[] = [() => rm(folder, { recursive: true, force: true })];
  try {
    await makeSite(folder, languages);
    const site = await startServer({ folder });
    closing.unshift(site.close);
    const other = await startServer({ folder, headers: { 'Access-Control-Allow-Origin': '*' } });
    closing.unshift(other.close);
    const browser = await kind.launch(values.executable ? { executablePath: values.executable } : {});
    closing.unshift(() => browser.close());
    console.log(`${values.browser} ${browser.version()}`);

    const page = await browser.newPage();
    const strangers: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(site.url) && !request.url().startsWith('blob:')) strangers.push(request.url());
    });
    page.on('console', (message) => message.type() === 'error' && !message.text().includes('favicon') && console.log(`  console: ${message.text()}`));
    await page.goto(site.url);
    for (const lang of languages) {
      const sentences = SENTENCES[lang] ?? [];
      const outcome = await translateInPage(page, lang, sentences);
      const { translations, firstLoadMs, secondLoadMs, translateMs, memoryBytes } = outcome;
      if (translations.length !== sentences.length || translations.some((text) => !text)) {
        throw new Error(`${lang}: not every sentence came back`);
      }
      console.log(
        `${lang}: first load ${Math.round(firstLoadMs)} ms, from storage ${Math.round(secondLoadMs)} ms, ` +
          `${Math.round(translateMs / sentences.length)} ms a sentence, engine memory ${megabytes(memoryBytes)}`,
      );
      translations.forEach((text, at) => console.log(`  ${sentences[at]}\n    ${text}`));
    }
    if (strangers.length > 0) throw new Error(`requests to other sites: ${strangers.join(', ')}`);
    if (!(await workerIsConfined(page, other.url))) throw new Error('the worker can reach other sites');
    console.log('No request left the site, and the worker cannot make one.');
  } finally {
    for (const close of closing) await close();
  }
}
