/**
 * The test on published translations of GOV.UK leaflets (bench/leaflets.ts).
 * Each pair is read whole, as the page would read two pasted texts.
 *
 * The untouched pairs give the findings on correct text, counted as the
 * evaluation counts them and as the page would show them under the release
 * rule of public/evidence.json: as main findings, as hints or left out. The
 * pairs for planting are read as they are and then with one error planted at a
 * time, by the planting code and kinds of the letters. Errors go only into
 * pairs whose two sides the reader cut into the same blocks and sentences, so
 * that the place of an error is known on both. The parts of a letter (greeting,
 * sign-off, job title) are not planted, since leaflets do not have them.
 *
 *   node bench/leaflet-run.ts --part untouched                    findings on correct text, rules alone, every language
 *   node bench/leaflet-run.ts --part planting es pl               errors planted in two languages, rules alone
 *   node bench/leaflet-run.ts --layer back-translation --budget 14 --rate 0.4
 *                                                                 both parts with the English version, for the languages that fit in 14 minutes
 *   node bench/leaflet-run.ts --report                            writes bench/data/results-leaflets.json and prints the tables
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ENGINE_VERSION, segment } from '../src/engine/index.ts';
import type { CheckId, Comparison, Finding, LangCode, Warning } from '../src/engine/types.ts';
import { displayOf, parseEvidence, type TestResults } from '../src/app/evidence-data.ts';
import { isTested } from '../src/app/languages.ts';
import { confirm, placeKey, placesOf, type Shown } from '../src/app/places.ts';
import { modelFor } from '../src/translate/models.ts';
import { cleanSentence, hasWords } from '../src/translate/sentences.ts';
import { languageList, root } from '../scripts/models.ts';
import type { ShownGroup } from './blind-judgements.ts';
import { cacheFolder } from './corpora.ts';
import { write, type PairedDocument } from './documents.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { leafletDocuments, leafletFile, leafletLanguages, type LeafletDocument } from './leaflets.ts';
import { withLetterAddresses } from './letter-run.ts';
import { countIntact, judge, ranChecks, read, type IntactCount, type Reading, type Setting } from './measure.ts';
import { plant, spareSentences, type Planted } from './plant.ts';
import { engineChecksum, LAYERS, saveJson, tally, type ErrorCount, type Layer, type PlantedLog } from './results.ts';
import { perLetter, wilson } from './statistics.ts';
import { kindsFor, MOST_PLANTED } from './translation-run.ts';
import { modelChecksum, openTranslator } from './translations.ts';

/** The two parts of the pairs that are read here. The seen pairs are not read again. */
export type RunPart = 'untouched' | 'planting';
export const RUN_PARTS: RunPart[] = ['untouched', 'planting'];

/** Findings as the page would group them: main findings, hints, or left out by the release rule. */
export interface ShownCount {
  main: number;
  hint: number;
  off: number;
}

export interface LeafletResult {
  lang: LangCode;
  layer: Layer;
  part: RunPart;
  date: string;
  engine: string;
  model?: string;
  /** Sentences that the model translated in this run. */
  translated?: number;
  pairs: number;
  /** Pairs whose two sides were cut alike, so that errors could be placed on both. */
  shared: number;
  checks: CheckId[];
  /** Warnings about the documents as a whole, on correct text, by kind. */
  warnings: Record<string, number>;
  /** Untouched pairs: every finding, counted under its check as in the other tests. */
  intact?: IntactCount;
  /** Untouched pairs: the same findings as the page would show them. */
  shown?: Partial<Record<CheckId, ShownCount>>;
  /** Pairs for planting: most errors of one kind on one side. */
  most?: number;
  errors?: ErrorCount[];
}

const resultsFolder = resolve(cacheFolder, 'results', 'leaflets');
export const leafletResultPath = (part: RunPart, lang: LangCode, layer: Layer, about = ''): string =>
  resolve(resultsFolder, part, `${lang}-${layer}${about && `-${about}`}.json`);

// What the page would show ------------------------------------------------------------------

let published: TestResults | undefined;
function evidence(): TestResults {
  published ??= parseEvidence(JSON.parse(readFileSync(resolve(root, 'public/evidence.json'), 'utf8')))?.evidence;
  if (!published) throw new Error('public/evidence.json cannot be read');
  return published;
}

/** How the page decides whether a finding may appear, as src/app/tool.ts does with the published file. */
export const pageDisplay = (lang: LangCode, from: TestResults = evidence()) => (finding: Finding): Shown =>
  isTested(from, lang) ? (displayOf(from, lang, finding) ?? 'untested') : 'untested';

/**
 * Where the page would put each finding of one comparison, in the order of its
 * findings. With the English version, the page first lists the findings of the
 * rules (`before`) and keeps a main finding of those a main finding, as
 * src/app/places.ts does.
 */
export function shownGroups(comparison: Comparison, shownAs: (finding: Finding) => Shown, before?: Comparison): ShownGroup[] {
  let places = placesOf(comparison, new Map(), shownAs);
  if (before) places = confirm(placesOf(before, new Map(), shownAs), places, shownAs);
  const groups = new Map(places.map(({ key, group }) => [key, group]));
  return comparison.findings.map((finding) => groups.get(placeKey(finding)) ?? 'off');
}

/**
 * The checks that ran on any of the readings. By rules alone, the passage check
 * runs only on a document with four blocks on each side, so the first reading
 * cannot stand for the rest.
 */
export function ranInAny(readings: readonly Pick<Reading, 'comparison'>[]): CheckId[] {
  const ran = new Set(readings.flatMap(({ comparison }) => ranChecks(comparison.checks)));
  // Every comparison lists all the checks, run or not, in the same order.
  return (readings[0]?.comparison.checks ?? []).map(({ check }) => check).filter((check) => ran.has(check));
}

/** The check that the evaluation counts a finding under: as bench/measure.ts counts, a finding of a check that did not run is counted under numbers. */
export const countedCheck = (comparison: Comparison) => {
  const ran = new Set(ranChecks(comparison.checks));
  return (finding: Finding): CheckId => (ran.has(finding.check) ? finding.check : 'number');
};

/** The findings of one comparison as the page would list them, by the check that the evaluation counts them under. */
export function shownCount(comparison: Comparison, shownAs: (finding: Finding) => Shown, before?: Comparison): Partial<Record<CheckId, ShownCount>> {
  const groups = shownGroups(comparison, shownAs, before);
  const counts: Partial<Record<CheckId, ShownCount>> = {};
  for (const check of ranChecks(comparison.checks)) counts[check] = { main: 0, hint: 0, off: 0 };
  const under = countedCheck(comparison);
  comparison.findings.forEach((finding, index) => {
    const count = (counts[under(finding)] ??= { main: 0, hint: 0, off: 0 });
    count[groups[index]!]++;
  });
  return counts;
}

function addShown(into: Partial<Record<CheckId, ShownCount>>, from: Partial<Record<CheckId, ShownCount>>): void {
  for (const [check, { main, hint, off }] of Object.entries(from) as [CheckId, ShownCount][]) {
    const count = (into[check] ??= { main: 0, hint: 0, off: 0 });
    count.main += main;
    count.hint += hint;
    count.off += off;
  }
}

// The run ------------------------------------------------------------------------------------

export async function runLeaflets(lang: LangCode, layer: Layer, part: RunPart, most = MOST_PLANTED): Promise<LeafletResult> {
  const documents = leafletDocuments(lang, part);
  if (documents.length === 0) throw new Error(`${lang}: no ${part} pairs`);
  const translator = layer === 'back-translation' ? await openTranslator(lang) : undefined;
  const rules: Setting = { lang, mode: 'translation' };
  const setting: Setting = translator ? { ...rules, toEnglish: (text) => translator.translate(text) } : rules;
  try {
    const otherSentences = (document: Pick<PairedDocument, 'other'>): string[] => segment(write(document.other, lang).input).map(({ text }) => text);
    if (translator) await translator.ensure(documents.flatMap(otherSentences));
    const readings = new Map<string, Reading>(documents.map((document) => [document.name, read(document, setting)]));
    const ran = ranInAny([...readings.values()]);
    const warnings: Record<string, number> = {};
    for (const { comparison } of readings.values()) for (const { kind } of comparison.warnings as Warning[]) warnings[kind] = (warnings[kind] ?? 0) + 1;
    const common = {
      lang, layer, part, date: new Date().toISOString().slice(0, 10), engine: engineChecksum(),
      ...(translator ? { model: modelChecksum(lang) } : {}),
      pairs: documents.length, shared: documents.filter(({ shared }) => shared).length, checks: ran, warnings,
    };
    let result: LeafletResult;
    if (part === 'untouched') {
      const shown: Partial<Record<CheckId, ShownCount>> = {};
      const shownAs = pageDisplay(lang);
      for (const document of documents) {
        addShown(shown, shownCount(readings.get(document.name)!.comparison, shownAs, translator ? read(document, rules).comparison : undefined));
      }
      result = { ...common, intact: countIntact([...readings.values()]), shown };
    } else {
      result = { ...common, most, errors: await plantAndJudge(lang, layer, documents, readings, setting, most, translator && ((sentences) => translator.ensure(sentences)), otherSentences) };
    }
    if (translator) result.translated = translator.fresh;
    saveJson(leafletResultPath(part, lang, layer), result);
    return result;
  } finally {
    await translator?.close();
  }
}

async function plantAndJudge(
  lang: LangCode,
  layer: Layer,
  documents: readonly LeafletDocument[],
  readings: ReadonlyMap<string, Reading>,
  setting: Setting,
  most: number,
  ensure: ((sentences: string[]) => Promise<void>) | undefined,
  otherSentences: (document: Pick<PairedDocument, 'other'>) => string[],
): Promise<ErrorCount[]> {
  const shared = documents.filter(({ shared: alike }) => alike);
  const spare = spareSentences(documents, ({ name }) => name);
  const planted: Planted[] = [];
  for (const kind of kindsFor(layer, ranInAny([...readings.values()]), lang).map(withLetterAddresses)) {
    // A sentence can be added only from another leaflet of the same language.
    const into = kind.passage === 'sentence-added' ? shared.filter((document) => spare(document).length > 0) : shared;
    for (const side of kind.sides) planted.push(...plant(kind, side, into, { lang, spare }, most, `leaflets/${lang}`));
  }
  if (ensure) await ensure(planted.flatMap(otherSentences));
  const errors = new Map<string, ErrorCount>();
  const log: PlantedLog[] = [];
  for (const error of planted) {
    const caught = judge(error, readings.get(error.name)!, setting);
    tally(errors, { error: error.kind.id, check: error.kind.check, side: error.side, corpus: 'leaflets', ...(error.label ? { label: true } : {}) }, caught, error.kind.note !== undefined);
    log.push({ error: error.kind.id, side: error.side, document: error.name, units: error.units, from: error.from, to: error.to, ...(error.label ? { label: true } : {}), ...caught });
  }
  saveJson(leafletResultPath('planting', lang, layer, 'planted'), log);
  return [...errors.values()];
}

// Time for the English version ---------------------------------------------------------------

/** Sentences of the other side of these pairs that the cache of English versions does not hold yet. */
export function untranslated(lang: LangCode, documents: readonly PairedDocument[]): number {
  const file = resolve(cacheFolder, 'translations', `${lang}-${modelChecksum(lang)}.jsonl`);
  const held = new Set<string>();
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.trim() === '') continue;
      try {
        held.add((JSON.parse(line) as [string, string])[0]);
      } catch {
        // A half line left by a stopped run is ignored, as the translator ignores it.
      }
    }
  }
  const wanted = new Set(documents.flatMap((document) => segment(write(document.other, lang).input).map(({ text }) => cleanSentence(text))));
  return [...wanted].filter((text) => hasWords(text) && !held.has(text)).length;
}

/** Sentences changed on the other side by negation errors, at most two kinds of 150, which need an English version of their own. */
const PLANTED_ALLOWANCE = 2 * MOST_PLANTED;

// Report -------------------------------------------------------------------------------------

const nameOf = (lang: LangCode): string => BENCH_LANGUAGES.find((language) => language.lang === lang)?.name ?? lang;
const per40 = (count: number, sentences: number): string => perLetter(count, sentences).toFixed(2);
const percent = (share: number): string => `${(100 * share).toFixed(0)}`;

function savedResults(): LeafletResult[] {
  const found: LeafletResult[] = [];
  for (const part of RUN_PARTS) {
    const folder = resolve(resultsFolder, part);
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).filter((file) => /^[a-z]+-(rules|back-translation)\.json$/.test(file))) {
      found.push(JSON.parse(readFileSync(resolve(folder, name), 'utf8')) as LeafletResult);
    }
  }
  const order = BENCH_LANGUAGES.map(({ lang }) => lang);
  return found.sort((a, b) => RUN_PARTS.indexOf(a.part) - RUN_PARTS.indexOf(b.part) || LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || order.indexOf(a.lang) - order.indexOf(b.lang));
}

function report(): void {
  const engine = engineChecksum();
  const all = savedResults();
  const stale = all.filter((result) => result.engine !== engine);
  if (stale.length > 0) console.warn(`left out, made with other rules: ${stale.map(({ lang, layer, part }) => `${lang} ${layer} ${part}`).join(', ')}`);
  const results = all.filter((result) => result.engine === engine);
  const { fetched, division } = leafletFile();
  writeFileSync(
    resolve(root, 'bench/data/results-leaflets.json'),
    `${JSON.stringify({
      about:
        'Published translations of GOV.UK leaflets (leaflets.json), read once with version 0.2.0. Untouched pairs: findings on correct text, ' +
        'counted under their checks and as the page would show them under the release rule of public/evidence.json. Pairs for planting: errors planted one at a time ' +
        'in the pairs whose two sides were cut alike. The seen pairs were not read.',
      version: ENGINE_VERSION, engine,
      leaflets: { fetched, seed: division.seed, counts: division.counts, checksum: division.checksum },
      results,
    }, null, 1)}\n`,
  );
  console.log(`bench/data/results-leaflets.json: ${results.length} results\n`);

  for (const layer of LAYERS) {
    const untouched = results.filter((result) => result.part === 'untouched' && result.layer === layer);
    if (untouched.length === 0) continue;
    const checks: CheckId[] = layer === 'rules' ? ['number', 'date', 'time', 'link', 'negation', 'passage'] : ['negation', 'passage'];
    console.log(`### Untouched pairs, ${layer === 'rules' ? 'rules alone' : 'with English'}: findings in 40 sentences, all (strong)\n`);
    console.log(`| Language | Pairs | Sentences | ${checks.join(' | ')} | All findings (strong) |`);
    console.log(`| --- | --- | --- | ${checks.map(() => '---').join(' | ')} | --- |`);
    // Each check is put over the sentences of the languages in which it ran.
    const total = { sentences: 0, pairs: 0, flags: new Map<CheckId, [flags: number, strong: number, sentences: number]>() };
    for (const { lang, pairs, intact } of untouched) {
      const sentences = intact!.sentences;
      total.sentences += sentences;
      total.pairs += pairs;
      const cells = checks.map((check) => {
        const counts = intact!.checks[check];
        if (!counts) return 'not run';
        const [flags, strong, under] = total.flags.get(check) ?? [0, 0, 0];
        total.flags.set(check, [flags + counts.flags, strong + counts.strongFlags, under + sentences]);
        return `${per40(counts.flags, sentences)} (${per40(counts.strongFlags, sentences)})`;
      });
      const sum = checks.reduce((n, check) => n + (intact!.checks[check]?.flags ?? 0), 0);
      const strong = checks.reduce((n, check) => n + (intact!.checks[check]?.strongFlags ?? 0), 0);
      console.log(`| ${nameOf(lang)} | ${pairs} | ${sentences} | ${cells.join(' | ')} | ${sum} (${strong}) |`);
    }
    const cells = checks.map((check) => {
      const [flags, strong, under] = total.flags.get(check) ?? [0, 0, 0];
      return under === 0 ? 'not run' : `${per40(flags, under)} (${per40(strong, under)}), ${under} sentences`;
    });
    const [sum, strong] = [...total.flags.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0] as [number, number]);
    console.log(`| All | ${total.pairs} | ${total.sentences} | ${cells.join(' | ')} | ${sum} (${strong}) |\n`);

    console.log(`### Untouched pairs, ${layer === 'rules' ? 'rules alone' : 'with English'}: as the page would show them, in 40 sentences (counts)\n`);
    console.log('| Language | Check | Main findings | Hints | Left out |');
    console.log('| --- | --- | --- | --- | --- |');
    const sums = { main: 0, hint: 0, off: 0 };
    for (const { lang, intact, shown } of untouched) {
      for (const check of checks) {
        const count = shown?.[check];
        if (!count || count.main + count.hint + count.off === 0) continue;
        const cell = (n: number): string => `${per40(n, intact!.sentences)} (${n})`;
        console.log(`| ${nameOf(lang)} | ${check} | ${cell(count.main)} | ${cell(count.hint)} | ${cell(count.off)} |`);
        sums.main += count.main;
        sums.hint += count.hint;
        sums.off += count.off;
      }
    }
    const cell = (n: number): string => `${per40(n, total.sentences)} (${n})`;
    console.log(`| All | all checks | ${cell(sums.main)} | ${cell(sums.hint)} | ${cell(sums.off)} |\n`);
  }

  for (const layer of LAYERS) {
    const planting = results.filter((result) => result.part === 'planting' && result.layer === layer);
    if (planting.length === 0) continue;
    console.log(`### Pairs for planting, ${layer === 'rules' ? 'rules alone' : 'with English'}: errors caught, with 95% Wilson intervals\n`);
    console.log('| Error | Side | Language | Caught | Planted | Share (interval) | By a strong finding |');
    console.log('| --- | --- | --- | --- | --- | --- | --- |');
    const rows = planting.flatMap(({ lang, errors }) => (errors ?? []).filter(({ label }) => !label).map((count) => ({ lang, ...count })));
    const kinds = [...new Set(rows.map(({ error, side }) => `${error}|${side}`))];
    for (const kind of kinds) {
      const [error, side] = kind.split('|') as [string, string];
      const same = rows.filter((row) => row.error === error && row.side === side);
      for (const { lang, caught, planted, strong } of same) {
        const [low, high] = wilson(caught, planted);
        console.log(`| ${error} | ${side} | ${nameOf(lang)} | ${caught} | ${planted} | ${percent(caught / planted)}% (${percent(low)} to ${percent(high)}) | ${strong} |`);
      }
      const [caught, planted, strong] = same.reduce(([a, b, c], row) => [a + row.caught, b + row.planted, c + row.strong], [0, 0, 0]);
      const [low, high] = wilson(caught, planted);
      console.log(`| ${error} | ${side} | all | ${caught} | ${planted} | ${percent(caught / planted)}% (${percent(low)} to ${percent(high)}) | ${strong} |`);
    }
    const labels = planting.flatMap(({ lang, errors }) => (errors ?? []).filter(({ label }) => label).map((count) => `${lang} ${count.error} ${count.caught}/${count.planted}`));
    if (labels.length > 0) console.log(`\nErrors in list labels, counted apart: ${labels.join(', ')}`);
    console.log('');
  }
}

// The command --------------------------------------------------------------------------------

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      part: { type: 'string' },
      layer: { type: 'string', default: 'rules' },
      most: { type: 'string' },
      /** Minutes that a run with the English version may take in all. */
      budget: { type: 'string' },
      /** Seconds that one sentence is expected to take until the run has measured it. */
      rate: { type: 'string', default: '0.5' },
      report: { type: 'boolean', default: false },
    },
  });
  if (values.report) {
    report();
  } else {
    const layer = values.layer as Layer;
    if (!LAYERS.includes(layer)) throw new Error(`--layer is one of ${LAYERS.join(', ')}`);
    const parts = values.part === undefined ? RUN_PARTS : [values.part as RunPart];
    if (!parts.every((part) => RUN_PARTS.includes(part))) throw new Error(`--part is one of ${RUN_PARTS.join(', ')}`);
    const most = values.most === undefined ? MOST_PLANTED : Number(values.most);
    const asked = languageList(positionals);
    const budget = values.budget === undefined ? Infinity : Number(values.budget) * 60;
    // The rate given holds until the run has measured one; the slowest measured rate holds after that.
    let measured: number | undefined;
    const rateOf = (): number => measured ?? Number(values.rate);
    const begun = performance.now();
    const elapsed = (): number => (performance.now() - begun) / 1000;
    const languages = [...new Set(parts.flatMap(leafletLanguages))]
      .sort((a, b) => BENCH_LANGUAGES.findIndex(({ lang }) => lang === a) - BENCH_LANGUAGES.findIndex(({ lang }) => lang === b))
      .filter((lang) => asked.length === 0 || asked.includes(lang));
    for (const lang of languages) {
      if (layer === 'back-translation') {
        if (!modelFor(lang)) continue;
        // A language is started only when its sentences, at the slowest rate seen so far, fit in what is left of the budget.
        const sentences = untranslated(lang, parts.flatMap((part) => leafletDocuments(lang, part))) + (parts.includes('planting') ? PLANTED_ALLOWANCE : 0);
        const expected = sentences * rateOf();
        if (elapsed() + expected > budget) {
          console.log(`${lang} ${layer}: left out, about ${sentences} sentences to translate, some ${(expected / 60).toFixed(1)} minutes at ${rateOf().toFixed(2)} s each`);
          continue;
        }
      }
      for (const part of parts) {
        if (!leafletLanguages(part).includes(lang)) continue;
        const start = performance.now();
        const result = await runLeaflets(lang, layer, part, most);
        const seconds = (performance.now() - start) / 1000;
        // The whole time of the part is laid on the sentences translated, which errs on the slow side.
        if ((result.translated ?? 0) >= 50) measured = Math.max(measured ?? 0, seconds / result.translated!);
        const intact = result.intact
          ? `${result.intact.sentences} sentences; all+strong ${Object.entries(result.intact.checks).map(([check, { flags, strongFlags }]) => `${check} ${flags}+${strongFlags}`).join(', ')}`
          : '';
        const errors = result.errors ? `caught ${result.errors.reduce((n, { caught }) => n + caught, 0)}/${result.errors.reduce((n, { planted }) => n + planted, 0)}` : '';
        console.log(
          `${lang} ${layer} ${part}: ${result.pairs} pairs (${result.shared} cut alike); ${intact}${errors}; warnings ${JSON.stringify(result.warnings)}` +
            `${result.translated === undefined ? '' : `; ${result.translated} sentences translated`}; ${seconds.toFixed(0)} s`,
        );
      }
    }
    console.log(`${elapsed().toFixed(0)} s in all`);
  }
}
