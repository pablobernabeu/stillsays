/**
 * The test of the rewrite mode. Errors are planted in real rewrites, which
 * differ from their originals in many harmless ways already.
 *
 *   node bench/rewrite-run.ts --split final
 *   node bench/rewrite-run.ts --split final --heavier    the rewrites of data/rewrites-plain.json
 */

import { parseArgs } from 'node:util';
import { countIntact, judge, ranChecks, read, type Reading, type Setting } from './measure.ts';
import { pickAddress } from './edits.ts';
import { addAddresses, ERROR_KINDS, plant, spareSentences, type Planted } from './plant.ts';
import { randomFrom } from './random.ts';
import { engineChecksum, resultPath, saveJson, tally, type ErrorCount, type LanguageResult, type PlantedLog } from './results.ts';
import { rewriteDocuments, type RewriteDocument } from './rewrites.ts';
import { SPLITS, type Split } from './splits.ts';

const MOST_PLANTED = 150;
const SETTING: Setting = { lang: 'en', mode: 'rewrite' };

/** Two sets of rewrites: light ones, asked to simplify or polish, and heavier ones, asked to make the text easy or short. */
export const REWRITE_SETS = {
  light: { file: 'rewrites.json', name: 'en' },
  heavier: { file: 'rewrites-plain.json', name: 'en-heavier' },
} as const;
export type RewriteSet = keyof typeof REWRITE_SETS;

/** The sentences of the original that stood beside the one that is about to go. */
export function partnersOf({ comparison, units }: Reading, lost: readonly number[]): number[] {
  return comparison.pairs
    .filter((pair) => pair.other.length > 0 && pair.other.every((id) => units.other[id]!.every((unit) => lost.includes(unit))))
    .flatMap((pair) => pair.original.flatMap((id) => units.original[id]!));
}

/**
 * Dates and times are changed in the rewrite here, where the original of a
 * translation had to be changed because only English dates can be edited.
 */
const IN_THE_REWRITE = ERROR_KINDS.map((kind) => ({ ...kind, sides: ['other' as const] }));

export function runRewrites(split: Split, set: RewriteSet = 'light', most = MOST_PLANTED): LanguageResult {
  const { file, name } = REWRITE_SETS[set];
  const documents = rewriteDocuments(split, file);
  const readings = new Map(documents.map((document) => [document.name, read(document, SETTING)]));
  const addressed = documents.map((document) => withSharedAddresses(document, readings.get(document.name)!));
  const addressedReadings = new Map(addressed.map((document) => [document.name, read(document, SETTING)]));
  const spare = spareSentences(documents, ({ passage }) => passage);

  const errors = new Map<string, ErrorCount>();
  const misses: unknown[] = [];
  const log: PlantedLog[] = [];
  for (const kind of IN_THE_REWRITE) {
    const [source, intact] = kind.check === 'link' ? [addressed, addressedReadings] : [documents, readings];
    // The seed of the light rewrites is kept, so that their errors are the ones planted for 0.1.0.
    const planted: Planted[] = plant(kind, 'other', source, { lang: 'en', spare }, most, `${split}/${set === 'light' ? 'rewrite' : `rewrite-${set}`}`);
    for (const error of planted) {
      const before = intact.get(error.name)!;
      const lost = partnersOf(before, error.units);
      // A sentence that had no partner before takes nothing with it.
      if (kind.passage && kind.passage !== 'sentence-added' && lost.length === 0) continue;
      const caught = judge(error, before, SETTING, lost);
      tally(errors, { error: kind.id, check: kind.check, side: 'other', corpus: 'GOV.UK', ...(error.label ? { label: true } : {}) }, caught, kind.note !== undefined);
      if (!caught.caught) misses.push({ error: kind.id, document: error.name, unit: error.units[0], from: error.from, to: error.to, ...(error.label ? { label: true } : {}) });
      log.push({ error: kind.id, side: 'other', document: error.name, units: error.units, from: error.from, to: error.to, ...(error.label ? { label: true } : {}), ...caught });
    }
  }
  const result: LanguageResult = {
    lang: 'en', layer: 'rules', split, date: new Date().toISOString().slice(0, 10), engine: engineChecksum(), most,
    checks: ranChecks([...readings.values()][0]!.comparison.checks),
    intact: [{ corpus: 'GOV.UK', ...countIntact([...readings.values()]) }],
    addressed: countIntact([...addressedReadings.values()]),
    pairs: { pairs: 0, right: 0 },
    errors: [...errors.values()],
  };
  saveJson(resultPath(split, name, 'rules'), result);
  saveJson(resultPath(split, name, 'rules', 'misses'), misses);
  saveJson(resultPath(split, name, 'rules', 'planted'), log);
  return result;
}

/** The same address in both texts, in every third pair of one sentence each. */
function withSharedAddresses(document: RewriteDocument, { comparison, units }: Reading): RewriteDocument {
  const random = randomFrom(`addresses/${document.name}`);
  const pairs = comparison.pairs
    .filter(({ original, other }) => original.length === 1 && other.length === 1)
    .filter((_, index) => index % 3 === 0)
    .map(({ original, other }) => ({ original: units.original[original[0]!]![0]!, other: units.other[other[0]!]![0]!, address: pickAddress(random) }));
  return {
    ...document,
    original: addAddresses(document.original, new Map(pairs.map(({ original, address }) => [original, address]))),
    other: addAddresses(document.other, new Map(pairs.map(({ other, address }) => [other, address]))),
  };
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { split: { type: 'string', default: 'final' }, heavier: { type: 'boolean', default: false }, most: { type: 'string' } },
  });
  if (!SPLITS.includes(values.split as Split)) throw new Error(`--split is one of ${SPLITS.join(', ')}`);
  const { errors, intact } = runRewrites(values.split as Split, values.heavier ? 'heavier' : 'light', values.most ? Number(values.most) : MOST_PLANTED);
  const { sentences, checks } = intact[0]!;
  for (const [check, { flags, strongFlags }] of Object.entries(checks)) {
    const kinds = errors.filter((count) => count.check === check).map(({ error, caught, strong, planted }) => `${error} ${caught}+${strong}/${planted}`);
    console.log(`${check}: ${flags} findings (${strongFlags} strong) in ${sentences} sentences; ${kinds.join(', ')}`);
  }
}
