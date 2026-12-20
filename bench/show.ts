/**
 * Prints planted errors with their sentences, so that a person can check that
 * they make sense and really change the meaning.
 *
 *   node bench/show.ts es                              three of each kind
 *   node bench/show.ts ur --each 10 --only negation
 *   node bench/show.ts en --rewrites --only unit       planted in the rewrites of the development passages
 *   node bench/show.ts es --since 0.2.0 --each 20      the kinds planted since 0.2.0
 */

import { parseArgs } from 'node:util';
import { languageList } from '../scripts/models.ts';
import type { PairedDocument } from './documents.ts';
import { materialFor } from './material.ts';
import { ERROR_KINDS, plant, spareSentences, withAddresses, type Planted } from './plant.ts';
import { rewriteDocuments } from './rewrites.ts';
import { SPLITS, type Split } from './splits.ts';
import { lexiconHas } from './translation-run.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    split: { type: 'string', default: 'development' },
    each: { type: 'string', default: '3' },
    only: { type: 'string', default: '' },
    since: { type: 'string', default: '' },
    rewrites: { type: 'boolean', default: false },
    heavier: { type: 'boolean', default: false },
  },
});
const split = values.split as Split;
if (!SPLITS.includes(split)) throw new Error(`--split is one of ${SPLITS.join(', ')}`);

/** The sentences of the planted error as they stand on both sides, before and after. */
function describe(error: Planted, intact: PairedDocument): string {
  const text = (document: PairedDocument, side: 'original' | 'other', id: number): string | undefined =>
    document[side].flatMap(({ units }) => units).find((unit) => unit.id === id)?.text;
  const lines = error.units.flatMap((id) => {
    const away = error.side === 'original' ? 'other' : 'original';
    const partner = text(intact, away, id);
    return [`    was: ${text(intact, error.side, id)}`, `    now: ${text(error, error.side, id)}`, ...(partner ? [`    ${away}: ${partner}`] : [])];
  });
  return [`${error.kind.id} (${error.side}${error.label ? ', list label' : ''}) in ${error.name}: [${error.from}] -> [${error.to}]`, ...lines].join('\n');
}

const kinds = ERROR_KINDS.filter((kind) => !kind.passage && kind.id.includes(values.only) && (values.since === '' || kind.since === values.since));

if (values.rewrites) {
  const documents = rewriteDocuments(split, values.heavier ? 'rewrites-plain.json' : 'rewrites.json');
  const spare = spareSentences(documents, ({ passage }) => passage);
  for (const kind of kinds) {
    for (const error of plant(kind, 'other', documents, { lang: 'en', spare }, Number(values.each), `show/rewrite`)) {
      console.log(describe(error, documents.find(({ name }) => name === error.name)!));
    }
  }
} else {
  for (const lang of languageList(positionals)) {
    const { documents } = await materialFor(lang, split);
    const addressed = documents.map((document) => withAddresses(document, lang));
    const spare = spareSentences(documents, ({ name }) => name);
    for (const kind of kinds.filter((one) => !one.only && lexiconHas(lang, one.needs))) {
      for (const side of kind.sides) {
        const source = kind.check === 'link' ? addressed : documents;
        for (const error of plant(kind, side, source, { lang, spare }, Number(values.each), `show/${lang}`)) {
          console.log(`${lang} ${describe(error, source.find(({ name }) => name === error.name)!)}`);
        }
      }
    }
  }
}
