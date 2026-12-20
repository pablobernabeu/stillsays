/**
 * Gathers the findings that the engine raised on correct text, for a judge
 * who sees neither the check that raised a finding nor any count, and decides
 * whether the difference is real, harmless or false. Every finding in these
 * texts goes in:
 *
 * - the invented letters (bench/data/letters.json), with the rules alone and,
 *   where the English version is cached, the checks that use it;
 * - the heavier and the light rewrites of the 30 test passages;
 * - the intact segments of WMT24++, likewise.
 *
 * A seeded sample of at most 150 main findings on the intact texts of the
 * final split (FLORES-200 and NTREX-128) is added. The items are shuffled
 * within each corpus. The key, written apart, ties each item to its finding.
 *
 * With '--corpus leaflets', the items are every finding on the untouched pairs
 * of published GOV.UK translations (bench/leaflets.ts) instead, with the rules
 * alone and, where the English version is cached, the checks that use it.
 *
 *   node bench/blind-export.ts <items.json> <key.json>
 *   node bench/blind-export.ts <items.json> <key.json> --corpus leaflets
 */

import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { Comparison, Finding, LangCode, Mode } from '../src/engine/types.ts';
import { findingSentence, sideNames } from '../src/app/messages.ts';
import { modelFor } from '../src/translate/models.ts';
import type { PairedDocument } from './documents.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { leafletDocuments, leafletLanguages } from './leaflets.ts';
import { letterDocuments, LETTER_LANGUAGES } from './letter-run.ts';
import { materialFor } from './material.ts';
import { read, type Reading, type Setting } from './measure.ts';
import type { Side } from './plant.ts';
import { randomFrom } from './random.ts';
import { rewriteDocuments } from './rewrites.ts';
import { CONFIRMATION_LANGUAGES, type Split } from './splits.ts';
import { openTranslator, type Translator } from './translations.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { corpus: { type: 'string' } } });
const [itemsPath, keyPath] = positionals;
if (!itemsPath || !keyPath) throw new Error('Give the paths of the items and of the key.');
if (values.corpus !== undefined && values.corpus !== 'leaflets') throw new Error("--corpus is 'leaflets' or left out");

/** The most main findings drawn from the final split. */
const FINAL_SAMPLE = 150;

interface Passage {
  /** The sentence before, the passage, the sentence after. Empty where there is none. */
  before: string;
  text: string;
  after: string;
}

export interface BlindItem {
  id: string;
  corpus: string;
  language: string;
  strength: 'main' | 'hint';
  original: Passage;
  other: Passage;
  /** What the page would say about the finding. */
  wording: string;
}

export interface KeyEntry {
  id: string;
  corpus: string;
  lang: LangCode;
  document: string;
  /** 'rules', or 'back-translation' for the checks that used the English version. */
  basis: Finding['basis'];
  check: Finding['check'];
  change: Finding['change'];
  strength: Finding['strength'];
  note?: Finding['note'];
  originalValue?: string;
  otherValue?: string;
  /** The same finding was raised with the English version as well. */
  alsoWithEnglish?: true;
}

interface Found extends Omit<BlindItem, 'id'> {
  key: Omit<KeyEntry, 'id'>;
}

/** The segments of a pair on one side, with one segment of context on each side. */
function passageOf(comparison: Comparison, pair: number, side: Side): Passage {
  const segments = comparison[side];
  const ids = comparison.pairs[pair]![side];
  const text = ids.map((id) => segments[id]!.text).join(' ');
  // Where this side has nothing, the context comes from the nearest pairs that have something.
  const nearest = (step: -1 | 1): number | undefined => {
    for (let at = pair + step; at >= 0 && at < comparison.pairs.length; at += step) {
      const found = comparison.pairs[at]![side];
      if (found.length > 0) return step < 0 ? found.at(-1) : found[0];
    }
    return undefined;
  };
  const [first, last] = ids.length > 0 ? [ids[0]! - 1, ids.at(-1)! + 1] : [nearest(-1), nearest(1)];
  return { before: first === undefined ? '' : (segments[first]?.text ?? ''), text, after: last === undefined ? '' : (segments[last]?.text ?? '') };
}

const nameOfLanguage = (lang: LangCode): string => (lang === 'en' ? 'English' : BENCH_LANGUAGES.find((language) => language.lang === lang)!.name);

function foundIn(corpus: string, lang: LangCode, mode: Mode, document: string, { comparison }: Reading, only?: (finding: Finding) => boolean): Found[] {
  const names = sideNames(mode, { original: 'en', other: lang });
  return comparison.findings.filter((finding) => !only || only(finding)).map((finding) => ({
    corpus, language: nameOfLanguage(lang),
    strength: finding.strength === 'strong' ? 'main' : 'hint',
    original: passageOf(comparison, finding.pair, 'original'),
    other: passageOf(comparison, finding.pair, 'other'),
    wording: findingSentence(finding, names),
    key: {
      corpus, lang, document, basis: finding.basis, check: finding.check, change: finding.change, strength: finding.strength,
      ...(finding.note ? { note: finding.note } : {}),
      ...(finding.originalValue !== undefined ? { originalValue: finding.originalValue } : {}),
      ...(finding.otherValue !== undefined ? { otherValue: finding.otherValue } : {}),
    },
  }));
}

const signature = ({ key, original, other }: Found): string =>
  [key.document, key.check, key.change, key.originalValue, key.otherValue, original.text, other.text].join('|');

/** The English version from the cache alone, or nothing if a sentence of the document is not there. */
function cachedSetting(lang: LangCode, translator: Translator | undefined): Setting | undefined {
  if (!translator) return undefined;
  return { lang, mode: 'translation', toEnglish: (text) => translator.translate(text) };
}

/** Findings with the rules alone, then those of the two checks that use the English version, where it is cached. */
async function translations(corpus: string, lang: LangCode, documents: readonly PairedDocument[]): Promise<Found[]> {
  const found = documents.flatMap((document) => foundIn(corpus, lang, 'translation', document.name, read(document, { lang, mode: 'translation' })));
  const translator = modelFor(lang) ? await openTranslator(lang) : undefined;
  const setting = cachedSetting(lang, translator);
  if (setting) {
    for (const document of documents) {
      let reading: Reading;
      try {
        reading = read(document, setting);
      } catch {
        continue;
      }
      for (const one of foundIn(corpus, lang, 'translation', document.name, reading, ({ basis }) => basis === 'back-translation')) {
        // A place that the rules flagged in the same way goes to the judge once.
        const same = found.find((other) => signature(other) === signature(one));
        if (same) same.key.alsoWithEnglish = true;
        else found.push(one);
      }
    }
  }
  await translator?.close();
  return found;
}

const all: Found[] = [];
const shuffled = (seed: string, list: Found[]): Found[] => randomFrom(`blind/${seed}`).sample(list, Infinity);
let note = '';

if (values.corpus === 'leaflets') {
  const leaflets: Found[] = [];
  for (const lang of leafletLanguages('untouched')) leaflets.push(...(await translations('leaflets', lang, leafletDocuments(lang, 'untouched'))));
  all.push(...shuffled('leaflets', leaflets));
} else {
  const letters: Found[] = [];
  for (const lang of LETTER_LANGUAGES) letters.push(...(await translations('letters', lang, letterDocuments(lang))));
  all.push(...shuffled('letters', letters));

  for (const [corpus, file] of [['heavier rewrites', 'rewrites-plain.json'], ['light rewrites', 'rewrites.json']] as const) {
    const found = rewriteDocuments('final', file).flatMap((document) =>
      foundIn(corpus, 'en', 'rewrite', document.name, read(document, { lang: 'en', mode: 'rewrite' })),
    );
    all.push(...shuffled(corpus, found));
  }

  const wmt: Found[] = [];
  for (const lang of CONFIRMATION_LANGUAGES as LangCode[]) wmt.push(...(await translations('WMT24++', lang, (await materialFor(lang, 'confirmation')).documents)));
  all.push(...shuffled('wmt24pp', wmt));

  const final: Found[] = [];
  for (const { lang } of BENCH_LANGUAGES) {
    const { documents } = await materialFor(lang, 'final' as Split);
    final.push(...(await translations('FLORES-200 and NTREX-128', lang, documents)).filter(({ strength }) => strength === 'main'));
  }
  all.push(...randomFrom('blind/final').sample(final, FINAL_SAMPLE));
  note = `; ${final.length} main findings on the final split before sampling`;
}

const width = String(all.length).length;
const items: BlindItem[] = [];
const key: KeyEntry[] = [];
all.forEach(({ key: entry, ...item }, index) => {
  const id = `f${String(index + 1).padStart(width, '0')}`;
  items.push({ id, ...item });
  key.push({ id, ...entry });
});
writeFileSync(itemsPath, `${JSON.stringify({ items }, null, 1)}\n`);
writeFileSync(keyPath, `${JSON.stringify({ key }, null, 1)}\n`);
const counts = new Map<string, number>();
for (const { corpus } of items) counts.set(corpus, (counts.get(corpus) ?? 0) + 1);
console.log(`${items.length} items: ${[...counts].map(([corpus, count]) => `${corpus} ${count}`).join(', ')}${note}`);
