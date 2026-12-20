/** The test of one language in translation mode, with one of the two layers. */

import { lexiconFor } from '../src/engine/lexicon/index.ts';
import type { CheckId, LangCode } from '../src/engine/types.ts';
import { segment } from '../src/engine/index.ts';
import { write, type PairedDocument } from './documents.ts';
import { materialFor } from './material.ts';
import { countIntact, judge, pairedRight, ranChecks, read, type Reading, type Setting } from './measure.ts';
import { ERROR_KINDS, plant, spareSentences, withAddresses, type ErrorKind, type Planted } from './plant.ts';
import { randomFrom } from './random.ts';
import { engineChecksum, resultPath, saveJson, tally, type ErrorCount, type LanguageResult, type Layer, type PlantedLog } from './results.ts';
import type { Split } from './splits.ts';
import { modelChecksum, openTranslator } from './translations.ts';

/** Errors of one kind on one side. With 150, the interval around 90% is about five points wide on each side. */
export const MOST_PLANTED = 150;

/**
 * Documents that are translated into English, drawn at random. Each takes
 * about 15 seconds, so the languages first offered get more of them, about 950
 * sentences, and the others about 700.
 */
const OFFERED_FIRST = new Set<LangCode>(['es', 'pl', 'ar', 'hi', 'ur', 'fr']);
const translatedDocuments = (lang: LangCode): number => (OFFERED_FIRST.has(lang) ? 24 : 18);

/** Checks whose result depends on the English version. */
const NEEDS_ENGLISH = new Set<CheckId>(['negation', 'passage']);

/** Limits and weekdays can only be compared where the word list of the other language has them. */
export function lexiconHas(lang: LangCode, needs: ErrorKind['needs']): boolean {
  const lexicon = lexiconFor(lang);
  return needs === undefined || (needs === 'limits' ? lexicon?.limits !== undefined : lexicon?.weekdays !== undefined);
}

export function kindsFor(layer: Layer, ran: readonly CheckId[], lang: LangCode): ErrorKind[] {
  const kinds = ERROR_KINDS.filter(({ only, needs }) => only !== 'rewrite' && lexiconHas(lang, needs));
  if (layer === 'back-translation') return kinds.filter(({ check }) => NEEDS_ENGLISH.has(check));
  return kinds.flatMap((kind): ErrorKind[] => {
    if (ran.includes(kind.check)) return [kind];
    // Without names of months, the day, the year and the weekday are still compared as figures.
    return ['day-changed', 'year-changed', 'weekday-changed'].includes(kind.id) ? [{ ...kind, check: 'number' }] : [];
  });
}

interface Miss {
  error: string;
  side: string;
  document: string;
  unit: number;
  from: string;
  to: string;
}

/** `sampled` overrides the number of documents that are translated into English. */
export async function runLanguage(lang: LangCode, layer: Layer, split: Split, most = MOST_PLANTED, sampled?: number): Promise<LanguageResult> {
  const material = await materialFor(lang, split);
  const translator = layer === 'back-translation' ? await openTranslator(lang) : undefined;
  const setting: Setting = { lang, mode: 'translation', ...(translator ? { toEnglish: (text) => translator.translate(text) } : {}) };
  try {
    const documents = translator
      ? randomFrom(split === 'confirmation' ? 'documents/confirmation' : 'documents').sample(material.documents, sampled ?? translatedDocuments(lang))
      : material.documents;
    const spare = spareSentences(documents, ({ name }) => name);

    // Every error is planted first, so that the sentences that need an English version are known before any is read.
    const otherSentences = (document: Pick<PairedDocument, 'other'>): string[] => segment(write(document.other, lang).input).map(({ text }) => text);
    if (translator) await translator.ensure(documents.flatMap(otherSentences));

    const readings = new Map<string, Reading>();
    for (const document of documents) readings.set(document.name, read(document, setting));
    const ran = ranChecks([...readings.values()][0]!.comparison.checks);

    const addressed = translator ? [] : documents.map((document) => withAddresses(document, lang));
    const addressedReadings = new Map(addressed.map((document) => [document.name, read(document, setting)]));

    const errors = new Map<string, ErrorCount>();
    const misses: Miss[] = [];
    const log: PlantedLog[] = [];
    const planted: { error: Planted; intact: Map<string, Reading> }[] = [];
    for (const kind of kindsFor(layer, ran, lang)) {
      const [source, intact]: [PairedDocument[], Map<string, Reading>] =
        kind.check === 'link' ? [addressed, addressedReadings] : [documents, readings];
      for (const side of kind.sides) {
        for (const error of plant(kind, side, source, { lang, spare }, most, `${split}/${lang}`)) planted.push({ error, intact });
      }
    }
    if (translator) await translator.ensure(planted.flatMap(({ error }) => otherSentences(error)));
    for (const { error, intact } of planted) {
      const { kind, side } = error;
      const caught = judge(error, intact.get(error.name)!, setting);
      tally(errors, { error: kind.id, check: kind.check, side, corpus: error.corpus, ...(error.label ? { label: true } : {}) }, caught, kind.note !== undefined);
      if (!caught.caught) misses.push({ error: kind.id, side, document: error.name, unit: error.units[0]!, from: error.from, to: error.to });
      log.push({ error: kind.id, side, document: error.name, units: error.units, from: error.from, to: error.to, ...(error.label ? { label: true } : {}), ...caught });
    }

    const corpora = [...new Set(documents.map(({ corpus }) => corpus))];
    const readingsOf = (wanted: string): Reading[] =>
      documents.filter(({ corpus }) => corpus === wanted).map(({ name }) => readings.get(name)!);
    const result: LanguageResult = {
      lang, layer, split, date: new Date().toISOString().slice(0, 10), engine: engineChecksum(), most,
      ...(translator ? { model: modelChecksum(lang), translated: translator.fresh } : {}),
      checks: ran,
      intact: corpora.map((corpus) => ({ corpus, ...countIntact(readingsOf(corpus)) })),
      ...(translator ? {} : { addressed: countIntact([...addressedReadings.values()]) }),
      pairs: pairedRight([...readings.values()]),
      errors: [...errors.values()],
    };
    saveJson(resultPath(split, lang, layer, 'misses'), misses);
    saveJson(resultPath(split, lang, layer, 'planted'), log);
    saveJson(resultPath(split, lang, layer, 'flags'), flagsIn(readings));
    saveJson(resultPath(split, lang, layer), result);
    return result;
  } finally {
    await translator?.close();
  }
}

/** What was flagged in intact text, with its sentences, for a person to read. */
function flagsIn(readings: ReadonlyMap<string, Reading>): unknown[] {
  return [...readings].flatMap(([document, { comparison }]) =>
    comparison.findings.map((finding) => {
      const pair = comparison.pairs[finding.pair]!;
      const { check, change, strength, note, originalValue, otherValue } = finding;
      return {
        document, check, change, strength, note, originalValue, otherValue,
        original: pair.original.map((id) => comparison.original[id]!.text).join(' '),
        other: pair.other.map((id) => comparison.other[id]!.text).join(' '),
      };
    }),
  );
}
