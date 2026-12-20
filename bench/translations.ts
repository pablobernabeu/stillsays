/**
 * English versions of the non-English side, made by the same engine, with the
 * same models and the same preparation as in the page. They are kept in
 * .cache by text and model, so a run that stops can go on where it was.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { LangCode } from '../src/engine/types.ts';
import { modelFiles, modelFor } from '../src/translate/models.ts';
import { cleanSentence, hasWords, splitLong } from '../src/translate/sentences.ts';
import { publicFolder, root, sha256 } from '../scripts/models.ts';
import { hasModel, openEngine } from '../scripts/node-translator.ts';
import { cacheFolder } from './corpora.ts';

/** Models that stay in public/models because the page and its tests need them. */
const KEPT = new Set<LangCode>(['es', 'pl', 'ar', 'hi', 'ur']);

export interface Translator {
  /** The sentence as the page would show it in English. It has to be in the cache or have passed through `ensure`. */
  translate(sentence: string): string;
  /**
   * Translates the sentences that the cache does not hold yet. The model is
   * fetched and started only when one is missing, which saves about 250 MB of
   * memory and a download when a run is repeated.
   */
  ensure(sentences: Iterable<string>): Promise<void>;
  /** Sentences sent to the engine, without those found in the cache. */
  readonly fresh: number;
  /** Removes the model again if it was fetched for this run. */
  close(): Promise<void>;
}

/** One short name for the three files of a model. */
export function modelChecksum(lang: LangCode): string {
  const model = modelFor(lang);
  if (!model) throw new Error(`there is no model for '${lang}'`);
  const sums = modelFiles(model).map(([role, file]) => `${role}:${file.sha256}`).sort();
  return sha256(new TextEncoder().encode(sums.join('\n'))).slice(0, 16);
}

function fetchModel(lang: LangCode): void {
  if (hasModel(lang)) return;
  execFileSync(process.execPath, [resolve(root, 'scripts/fetch-models.ts'), lang], { stdio: 'inherit' });
}

export async function openTranslator(lang: LangCode): Promise<Translator> {
  const file = resolve(cacheFolder, 'translations', `${lang}-${modelChecksum(lang)}.jsonl`);
  const known = new Map<string, string>();
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file)) {
    const saved = readFileSync(file, 'utf8');
    const lines = saved.split('\n');
    // A run that was stopped may have left half a line at the end.
    if (lines.pop() !== '') writeFileSync(file, lines.map((line) => `${line}\n`).join(''));
    for (const line of lines) known.set(...(JSON.parse(line) as [string, string]));
  }
  const wasThere = hasModel(lang);
  let engine: Awaited<ReturnType<typeof openEngine>> | undefined;
  let fresh = 0;
  // The same steps as in src/translate/client.ts, which needs a browser.
  const translate = (sentence: string): string => {
    const text = cleanSentence(sentence);
    if (!hasWords(text)) return text;
    const before = known.get(text);
    if (before !== undefined) return before;
    if (!engine) throw new Error(`${lang}: a sentence that is not in the cache was asked for before ensure(): ${text.slice(0, 80)}`);
    const pieces = splitLong(text).map((piece) => engine!.translate([piece])[0]!);
    const english = cleanSentence(pieces.join(' '));
    known.set(text, english);
    appendFileSync(file, `${JSON.stringify([text, english])}\n`);
    fresh++;
    return english;
  };
  return {
    get fresh() {
      return fresh;
    },
    translate,
    ensure: async (sentences) => {
      const missing = [...new Set([...sentences].map(cleanSentence))].filter((text) => hasWords(text) && !known.has(text));
      if (missing.length === 0) return;
      if (!engine) {
        fetchModel(lang);
        engine = await openEngine(lang);
      }
      for (const text of missing) translate(text);
    },
    close: async () => {
      if (!wasThere && !KEPT.has(lang)) await rm(resolve(publicFolder, 'models', lang), { recursive: true, force: true });
    },
  };
}
