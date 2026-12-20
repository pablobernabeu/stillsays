/**
 * Copies the counts of the tests beyond the final split into bench/data:
 * WMT24++, the split kept for confirmation (results-confirmation.json), the
 * invented letters (results-letters.json) and the heavier rewrites of the 30
 * test passages (results-heavier-rewrites.json). Results of other rules than
 * the present ones are left out with a warning.
 *
 *   node bench/more-report.ts
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LangCode } from '../src/engine/types.ts';
import { ENGINE_VERSION } from '../src/engine/index.ts';
import { root } from '../scripts/models.ts';
import { letterPath, LETTER_LANGUAGES, type LetterResult } from './letter-run.ts';
import { engineChecksum, LAYERS, savedResult, type LanguageResult } from './results.ts';
import { CONFIRMATION_VARIETIES } from './splits.ts';

const engine = engineChecksum();

function current<T extends { engine: string; lang: string; layer: string }>(results: (T | undefined)[], what: string): T[] {
  const found = results.filter((result): result is T => result !== undefined);
  const stale = found.filter((result) => result.engine !== engine);
  if (stale.length > 0) console.warn(`${what}: left out, made with other rules: ${stale.map(({ lang, layer }) => `${lang} ${layer}`).join(', ')}`);
  return found.filter((result) => result.engine === engine);
}

function save(file: string, about: string, results: unknown[]): void {
  if (results.length === 0) return;
  writeFileSync(resolve(root, 'bench/data', file), `${JSON.stringify({ about, version: ENGINE_VERSION, engine, results }, null, 1)}\n`);
  console.log(`bench/data/${file}: ${results.length} results`);
}

const confirmation = current(
  Object.keys(CONFIRMATION_VARIETIES).flatMap((lang) => LAYERS.map((layer) => savedResult('confirmation', lang as LangCode, layer))),
  'WMT24++',
);
save(
  'results-confirmation.json',
  `WMT24++ (google/wmt24pp), read once with the rules of version ${ENGINE_VERSION}; no rule was written or changed with it in view. ` +
    `Varieties: ${Object.entries(CONFIRMATION_VARIETIES).map(([lang, variety]) => `${lang} ${variety}`).join(', ')}. ` +
    'The rules read every usable segment. The English version was made for a seeded sample of documents only, with fewer errors of each kind.',
  confirmation,
);

const letters = current(
  LETTER_LANGUAGES.flatMap((lang) =>
    LAYERS.map((layer) => (existsSync(letterPath(lang, layer)) ? (JSON.parse(readFileSync(letterPath(lang, layer), 'utf8')) as LetterResult) : undefined)),
  ),
  'letters',
);
save(
  'results-letters.json',
  'The 48 invented letters of letters.json, eight in each language. Counts on correct text, then errors planted one at a time in the letters whose two sides were cut alike.',
  letters,
);

const heavier = current<LanguageResult>([savedResult('final', 'en-heavier', 'rules')], 'heavier rewrites');
save(
  'results-heavier-rewrites.json',
  "The 120 heavier rewrites of the 30 test passages (rewrites-plain.json, tasks 'easy' and 'shorten'). The 40 rewrites of the 10 development passages are kept for later work and were not read.",
  heavier,
);
