/**
 * Runs the evaluation. Results that are already there for the same rules are
 * kept, so a run that stops can be started again.
 *
 *   node bench/run.ts                                 the whole final test and the published tables
 *   node bench/run.ts es ur --layer rules             two languages, rules alone
 *   node bench/run.ts es --split development --again  while working on the benchmark
 *   node bench/run.ts --most 50                       at most 50 errors of each kind on each side
 *   node bench/run.ts --split confirmation            WMT24++, which no other run reads
 */

import { parseArgs } from 'node:util';
import { languageList } from '../scripts/models.ts';
import { hasModel } from '../scripts/node-translator.ts';
import { modelFor } from '../src/translate/models.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { engineChecksum, LAYERS, savedResult, type LanguageResult, type Layer } from './results.ts';
import { CONFIRMATION_LANGUAGES, SPLITS, type Split } from './splits.ts';
import { runRewrites } from './rewrite-run.ts';
import { MOST_PLANTED, runLanguage } from './translation-run.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    layer: { type: 'string' },
    split: { type: 'string', default: 'final' },
    again: { type: 'boolean', default: false },
    most: { type: 'string' },
    /** Back-translation in the confirmation split covers this many documents of each language. */
    documents: { type: 'string' },
  },
});
const most = values.most === undefined ? MOST_PLANTED : Number(values.most);
const sampled = values.documents === undefined ? undefined : Number(values.documents);
const split = values.split as Split;
const layers = values.layer === undefined ? LAYERS : [values.layer as Layer];
if (!SPLITS.includes(split)) throw new Error(`--split is one of ${SPLITS.join(', ')}`);
if (!layers.every((layer) => LAYERS.includes(layer))) throw new Error(`--layer is one of ${LAYERS.join(', ')}`);

const asked = languageList(positionals);
const inSplit = split === 'confirmation' ? CONFIRMATION_LANGUAGES : BENCH_LANGUAGES.map(({ lang }) => lang);
const languages = BENCH_LANGUAGES.filter(({ lang }) => inSplit.includes(lang) && (asked.length === 0 || asked.includes(lang)));
const engine = engineChecksum();

function describe({ lang, layer, intact, errors, checks, pairs }: LanguageResult): void {
  const sentences = intact.reduce((sum, count) => sum + count.sentences, 0);
  console.log(`${lang} ${layer}: ${sentences} intact sentences, ${((100 * pairs.right) / pairs.pairs).toFixed(1)}% of pairs right`);
  for (const check of checks) {
    const [flags, strong] = [
      intact.reduce((sum, { checks: counts }) => sum + (counts[check]?.flags ?? 0), 0),
      intact.reduce((sum, { checks: counts }) => sum + (counts[check]?.strongFlags ?? 0), 0),
    ];
    const per = (count: number): string => ((40 * count) / sentences).toFixed(2);
    const caught = errors.filter((count) => count.check === check);
    const byKind = [...new Set(caught.map(({ error, side }) => `${error}/${side}`))].map((name) => {
      const same = caught.filter(({ error, side }) => `${error}/${side}` === name);
      const total = (of: 'planted' | 'caught' | 'strong'): number => same.reduce((sum, count) => sum + count[of], 0);
      return `${name} ${total('caught')}+${total('strong')}/${total('planted')}`;
    });
    console.log(`   ${check.padEnd(9)} false flags in 40 sentences ${per(flags)}, strong ${per(strong)}; ${byKind.join(', ')}`);
  }
}

for (const layer of layers) {
  for (const { lang } of languages) {
    if (layer === 'back-translation' && !modelFor(lang)) continue;
    const before = savedResult(split, lang, layer);
    if (before?.engine === engine && !values.again) {
      console.log(`${lang} ${layer}: done on ${before.date}`);
      continue;
    }
    const start = performance.now();
    if (layer === 'back-translation' && !hasModel(lang)) console.log(`${lang}: the model is fetched only if a sentence is not in the cache, and removed afterwards`);
    describe(await runLanguage(lang, layer, split, most, sampled));
    console.log(`   ${((performance.now() - start) / 1000).toFixed(0)} s`);
  }
}

// A run without arguments covers everything that is published.
if (asked.length === 0 && values.layer === undefined) {
  if (split !== 'confirmation' && (savedResult(split, 'en', 'rules')?.engine !== engine || values.again)) {
    const start = performance.now();
    describe(runRewrites(split, 'light', most));
    console.log(`   ${((performance.now() - start) / 1000).toFixed(0)} s`);
  }
  if (split === 'final') await import('./report.ts');
}
