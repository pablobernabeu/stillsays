/**
 * Writes bench/data/judgements-0.2.0.json from the three files of the blind
 * judging: the items that the judge saw (written by bench/blind-export.ts),
 * the key that ties each item to its finding, and the judge's verdicts.
 *
 * It also records in which readings of the published counts each finding
 * stands, and with what strength, so that the findings on correct text can be
 * split by verdict without reading the texts again. The rules and the English
 * version can give the same place, and the English version can turn a main
 * finding of the rules into a hint, so a finding may stand in both.
 *
 * With '--corpus leaflets', it writes bench/data/judgements-leaflets.json from
 * the blind judging of the findings on the untouched pairs of published GOV.UK
 * leaflets instead. Each judged finding then also records how the page would
 * show it in each reading (as a main finding, a hint or not at all), under the
 * display of public/evidence.json, as bench/leaflet-run.ts counts it.
 *
 *   node bench/judgement-import.ts <items.json> <key.json> <judgements.json>
 *   node bench/judgement-import.ts <items.json> <key.json> <judgements.json> --corpus leaflets
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { CheckId, LangCode, Strength } from '../src/engine/types.ts';
import { modelFor } from '../src/translate/models.ts';
import {
  BLIND_FILE, BLIND_VERDICTS, flagsOf, judgedSignature, LEAFLET_BLIND_FILE, matchFlags,
  type BlindFile, type BlindJudgement, type BlindVerdict, type Flag, type ShownGroup, type Unjudged,
} from './blind-judgements.ts';
import type { BlindItem, KeyEntry } from './blind-export.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { countedCheck, pageDisplay, shownGroups, type LeafletResult } from './leaflet-run.ts';
import { leafletDocuments, leafletLanguages } from './leaflets.ts';
import { letterDocuments, LETTER_LANGUAGES } from './letter-run.ts';
import { read, type Reading, type Setting } from './measure.ts';
import { LAYERS, resultPath, type Layer } from './results.ts';
import { CONFIRMATION_LANGUAGES } from './splits.ts';
import { openTranslator } from './translations.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { corpus: { type: 'string' } } });
const [itemsPath, keyPath, verdictsPath] = positionals;
if (!itemsPath || !keyPath || !verdictsPath) throw new Error('Give the paths of the items, the key and the judgements.');
if (values.corpus !== undefined && values.corpus !== 'leaflets') throw new Error("--corpus is 'leaflets' or left out");

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const { items } = readJson<{ items: BlindItem[] }>(itemsPath);
const { key } = readJson<{ key: KeyEntry[] }>(keyPath);
/** The verdicts stand under 'items' in the judging of 17 December 2026 and under 'judgements' in that of the leaflets. */
type Given = { id: string; verdict: BlindVerdict; reason: string };
const given = readJson<{ note: string; judge?: Partial<BlindFile['judge']>; items?: Given[]; judgements?: Given[] }>(verdictsPath);
const givenList = given.items ?? given.judgements ?? [];

const seen = new Map(items.map((item) => [item.id, item]));
const verdicts = new Map(givenList.map((item) => [item.id, item]));
if (verdicts.size !== givenList.length || key.length !== items.length || key.some(({ id }) => !seen.has(id) || !verdicts.has(id))) {
  throw new Error('The items, the key and the judgements do not cover the same findings once each.');
}

const judgements: BlindJudgement[] = key.map((entry) => {
  const item = seen.get(entry.id)!;
  const { verdict, reason } = verdicts.get(entry.id)!;
  if (!BLIND_VERDICTS.includes(verdict) || reason.trim() === '') throw new Error(`${entry.id}: no usable verdict`);
  return {
    id: entry.id, corpus: entry.corpus, lang: entry.lang, document: entry.document,
    check: entry.check, change: entry.change,
    ...(entry.note ? { note: entry.note } : {}),
    ...(entry.originalValue !== undefined ? { originalValue: entry.originalValue } : {}),
    ...(entry.otherValue !== undefined ? { otherValue: entry.otherValue } : {}),
    basis: entry.basis, strength: entry.strength, raisedIn: {},
    seen: { original: item.original, other: item.other, wording: item.wording, shownAs: item.strength },
    verdict, reason,
  };
});

/** Checks whose counts a layer publishes. With the English version, only these two work differently. */
const COUNTED: Record<Layer, readonly CheckId[] | undefined> = { rules: undefined, 'back-translation': ['negation', 'passage'] };
const counts = (layer: Layer, check: CheckId): boolean => COUNTED[layer]?.includes(check) ?? true;

const unjudged = new Map<string, Unjudged>();

/** How the page would show a flag, and the check that the published counts file it under. Leaflets only. */
interface Display {
  group: ShownGroup;
  counted: CheckId;
}

/**
 * Marks the judged findings that stand in one reading, and counts those that
 * have no judgement. Where `shown` is given, one entry for each flag, it also
 * records how the page would show each finding in this reading.
 */
function place(corpus: string, lang: LangCode, layer: Layer, flags: readonly Flag[], countMissing: boolean, shown?: readonly Display[]): void {
  const candidates = judgements.filter((judged) => judged.corpus === corpus && judged.lang === lang);
  matchFlags(flags, candidates, judgedSignature).forEach(({ flag, judged }, index) => {
    const display = shown?.[index];
    if (judged) {
      judged.raisedIn[layer] = flag.strength;
      if (display) {
        judged.shownIn = { ...judged.shownIn, [layer]: display.group };
        if (display.counted !== judged.check) judged.countedAs = display.counted;
      }
    } else if (countMissing && counts(layer, display?.counted ?? flag.check)) {
      const check = display?.counted ?? flag.check;
      const name = [corpus, lang, layer, check, flag.strength, display?.group ?? ''].join('|');
      const entry = unjudged.get(name) ?? { corpus, lang, layer, check, strength: flag.strength, ...(display ? { shown: display.group } : {}), count: 0 };
      entry.count++;
      unjudged.set(name, entry);
    }
  });
}

/** One judgement to a line keeps the file small and lets a change be read. */
function writeBlind(path: string, file: BlindFile): void {
  const { judgements: lines, ...head } = file;
  const opening = JSON.stringify({ ...head, judgements: [] }, null, 1).replace(/\[\]\n\}$/, '[\n');
  writeFileSync(path, `${opening}${lines.map((line) => JSON.stringify(line)).join(',\n')}\n]}\n`);
}

function tallyOf(list: readonly BlindJudgement[]): BlindFile['counts'] {
  const tally: BlindFile['counts'] = {};
  for (const { corpus, verdict } of [...list, ...list.map((judged) => ({ ...judged, corpus: 'all' }))]) {
    tally[corpus] ??= { real: 0, harmless: 0, false: 0, unsure: 0, total: 0 };
    tally[corpus]![verdict]++;
    tally[corpus]!.total++;
  }
  return tally;
}

const unjudgedCount = (): number => [...unjudged.values()].reduce((sum, { count }) => sum + count, 0);

/** The judging of 17 December 2026: the letters, WMT24++, the rewrites and a sample of the final split. */
async function importEarlier(): Promise<void> {
  const flagFile = (split: 'confirmation' | 'final', lang: LangCode, layer: Layer): Flag[] | undefined => {
    const path = resultPath(split, lang, layer, 'flags');
    return existsSync(path) ? readJson<Flag[]>(path) : undefined;
  };

  // WMT24++ and the final split: the runs kept every finding on correct text.
  for (const lang of CONFIRMATION_LANGUAGES) {
    for (const layer of LAYERS) place('WMT24++', lang, layer, flagFile('confirmation', lang, layer) ?? [], true);
  }
  // Only a sample of the main findings on the final split was judged, so the rest are not counted as missing.
  for (const { lang } of BENCH_LANGUAGES) {
    for (const layer of LAYERS) place('FLORES-200 and NTREX-128', lang, layer, flagFile('final', lang, layer) ?? [], false);
  }

  // The letters are read again, with the English versions from the cache.
  for (const lang of LETTER_LANGUAGES) {
    const documents = letterDocuments(lang);
    const rules: Setting = { lang, mode: 'translation' };
    place('letters', lang, 'rules', documents.flatMap((document) => flagsOf(document.name, read(document, rules))), true);
    if (!modelFor(lang)) continue;
    const translator = await openTranslator(lang);
    const english: Setting = { lang, mode: 'translation', toEnglish: (text) => translator.translate(text) };
    place('letters', lang, 'back-translation', documents.flatMap((document) => flagsOf(document.name, read(document, english))), true);
    await translator.close();
  }

  // The rewrites have one reading, the one that the judged findings were drawn from.
  for (const judged of judgements) if (judged.corpus.endsWith('rewrites')) judged.raisedIn.rules = judged.strength;

  const file: BlindFile = {
    about:
      'Findings that StillSays 0.2.0 raised on text without a planted error, each with the verdict of a blind judge. ' +
      "'real': the two texts differ on the point raised in a way that could lead a reader to act wrongly; " +
      "'harmless': the difference is true but changes nothing a reader must do, pay, know or expect; " +
      "'false': the two texts agree on the point raised; 'unsure': the passages do not allow a decision. " +
      'The judge saw the passages in seen, with a sentence of context on each side, and the wording of the finding, ' +
      'but not the rule that raised it, its counts or its strength in other readings. ' +
      'raisedIn gives every reading of the published counts in which the finding stands, with its strength there. ' +
      'Every finding on the letters, the WMT24++ segments and both sets of rewrites was judged; ' +
      'on FLORES-200 and NTREX-128, a seeded random sample of 150 of the 747 main findings. ' +
      'unjudged counts the findings of a published reading of WMT24++ or the letters that no judgement matches, ' +
      'because the English version paired the passages differently. The instruction is in bench/data/PROMPTS.md.',
    judge: {
      by: 'Claude Opus 5.5, a language model', model: 'claude-opus-5-5', date: '2026-12-17', effort: 'xhigh',
      blind: true, checkedByPerson: false,
    },
    note: given.note,
    counts: tallyOf(judgements),
    unjudged: [...unjudged.values()],
    judgements,
  };
  writeBlind(BLIND_FILE, file);
  console.log(`${judgements.length} judgements; ${unjudgedCount()} findings without one`);

  // The published counts on correct text must be the judged findings and the unjudged ones together.
  const published = (path: string): { lang: LangCode; layer: Layer; intact: unknown }[] =>
    readJson<{ results: { lang: LangCode; layer: Layer; intact: unknown }[] }>(path).results;
  const sumOf = (corpus: string, lang: LangCode, layer: Layer, check: CheckId, strength?: Strength): number =>
    judgements.filter((judged) => judged.corpus === corpus && judged.lang === lang && judged.check === check && judged.raisedIn[layer] !== undefined &&
      (strength === undefined || judged.raisedIn[layer] === strength)).length +
    [...unjudged.values()].filter((entry) => entry.corpus === corpus && entry.lang === lang && entry.layer === layer && entry.check === check &&
      (strength === undefined || entry.strength === strength)).reduce((sum, { count }) => sum + count, 0);
  type Flags = Record<string, { flags: number; strongFlags: number }>;
  for (const [corpus, path] of [['WMT24++', 'bench/data/results-confirmation.json'], ['letters', 'bench/data/results-letters.json']] as const) {
    for (const result of published(path)) {
      const intact = (Array.isArray(result.intact) ? result.intact[0] : result.intact) as { checks: Flags };
      for (const [check, { flags, strongFlags }] of Object.entries(intact.checks)) {
        if (!counts(result.layer, check as CheckId)) continue;
        const [all, strong] = [sumOf(corpus, result.lang, result.layer, check as CheckId), sumOf(corpus, result.lang, result.layer, check as CheckId, 'strong')];
        if (all !== flags || strong !== strongFlags) console.warn(`${corpus} ${result.lang} ${result.layer} ${check}: ${all}/${strong} here, ${flags}/${strongFlags} published`);
      }
    }
  }
}

/**
 * The judging of 20 December 2026: every finding on the untouched pairs of
 * published GOV.UK leaflets, by the rules alone and, where the English version
 * is cached, with it. The pairs are read again from the cache, as
 * bench/blind-export.ts read them, and each finding is shown as the page would
 * show it.
 */
async function importLeaflets(): Promise<void> {
  /** Pairs and English sentences read in each reading, by the source of the pairs, so that findings can be put over the sentences of one source. */
  const sentences: NonNullable<BlindFile['read']> = {};
  const count = (layer: Layer, source: string, reading: Reading): void => {
    const entry = ((sentences[layer] ??= {})[source] ??= { pairs: 0, sentences: 0 });
    entry.pairs++;
    entry.sentences += reading.comparison.original.length;
  };
  for (const lang of leafletLanguages('untouched')) {
    const documents = leafletDocuments(lang, 'untouched');
    const shownAs = pageDisplay(lang);
    const rules: Setting = { lang, mode: 'translation' };
    const before = new Map<string, Reading>(documents.map((document) => [document.name, read(document, rules)]));
    const displays = (reading: Reading, earlier?: Reading): Display[] => {
      const groups = shownGroups(reading.comparison, shownAs, earlier?.comparison);
      const under = countedCheck(reading.comparison);
      return reading.comparison.findings.map((finding, index) => ({ group: groups[index]!, counted: under(finding) }));
    };
    const readings = documents.map((document) => ({ name: document.name, reading: before.get(document.name)! }));
    for (const document of documents) count('rules', document.source, before.get(document.name)!);
    place('leaflets', lang, 'rules', readings.flatMap(({ name, reading }) => flagsOf(name, reading)), true, readings.flatMap(({ reading }) => displays(reading)));
    if (!modelFor(lang)) continue;
    const translator = await openTranslator(lang);
    const english: Setting = { ...rules, toEnglish: (text) => translator.translate(text) };
    const withEnglish: { name: string; reading: Reading }[] = [];
    for (const document of documents) {
      // As in the export, a pair counts with English only where the cache holds every sentence of it.
      let reading: Reading;
      try {
        reading = read(document, english);
      } catch {
        continue;
      }
      withEnglish.push({ name: document.name, reading });
      count('back-translation', document.source, reading);
    }
    await translator.close();
    if (withEnglish.length === 0) continue;
    place(
      'leaflets', lang, 'back-translation',
      withEnglish.flatMap(({ name, reading }) => flagsOf(name, reading)), true,
      withEnglish.flatMap(({ name, reading }) => displays(reading, before.get(name))),
    );
  }

  const { judge = {} } = given;
  const file: BlindFile = {
    about:
      'Findings that StillSays 0.2.0 raised on the 109 untouched pairs of an English GOV.UK leaflet or guide and its published translation ' +
      '(leaflets.json), each with the verdict of a blind judge. The verdicts mean what they mean in judgements-0.2.0.json. ' +
      'The judge saw the passages in seen, with a sentence of context on each side, and the wording of the finding, ' +
      'but not the rule that raised it, its counts or its strength in other readings. ' +
      'raisedIn gives every reading of the published counts in results-leaflets.json in which the finding stands, with its strength there, ' +
      'and shownIn how the page would show it there under the display of public/evidence.json: as a main finding, a hint or not at all. ' +
      'countedAs names the check under which those counts file a finding, where it is not its own. ' +
      'read gives the pairs and English sentences of each reading by the source of the pairs. ' +
      'Every finding was judged: by the rules alone in all 25 languages, and with the English version in Spanish, Polish, Arabic, Hindi and Urdu, ' +
      'the five languages for which it was made. unjudged counts the findings of a published reading that no judgement matches. ' +
      'The passages quoted are from GOV.UK, under the Open Government Licence v3.0. The instruction is in bench/data/PROMPTS.md.',
    judge: {
      by: 'Claude Opus 5.5, a language model', model: judge.model ?? 'claude-opus-5-5', date: judge.date ?? '2026-12-20', effort: judge.effort ?? 'xhigh',
      blind: true, checkedByPerson: false,
    },
    note: given.note,
    counts: tallyOf(judgements),
    unjudged: [...unjudged.values()],
    read: sentences,
    judgements,
  };
  writeBlind(LEAFLET_BLIND_FILE, file);
  console.log(`${judgements.length} judgements; ${unjudgedCount()} findings without one`);

  // The published counts on correct text, and what the page would show of them, must be the judged findings and the unjudged ones together.
  const { results } = readJson<{ results: LeafletResult[] }>('bench/data/results-leaflets.json');
  let differences = 0;
  for (const { lang, layer, intact, shown } of results.filter(({ part }) => part === 'untouched')) {
    for (const [check, flags] of Object.entries(intact!.checks) as [CheckId, { flags: number; strongFlags: number }][]) {
      if (!counts(layer, check)) continue;
      const mine = judgements.filter((judged) => judged.lang === lang && (judged.countedAs ?? judged.check) === check && judged.raisedIn[layer] !== undefined);
      const missing = [...unjudged.values()].filter((entry) => entry.lang === lang && entry.layer === layer && entry.check === check);
      const total = (test: (strength: Strength, group: ShownGroup | undefined) => boolean): number =>
        mine.filter((judged) => test(judged.raisedIn[layer]!, judged.shownIn?.[layer])).length +
        missing.filter((entry) => test(entry.strength, entry.shown)).reduce((sum, { count }) => sum + count, 0);
      const here = [total(() => true), total((strength) => strength === 'strong'), ...(['main', 'hint', 'off'] as const).map((group) => total((_, shownAs) => shownAs === group))];
      const there = [flags.flags, flags.strongFlags, ...(['main', 'hint', 'off'] as const).map((group) => shown?.[check]?.[group] ?? 0)];
      if (here.join() !== there.join()) {
        differences++;
        console.warn(`leaflets ${lang} ${layer} ${check}: all, strong, main, hint, off ${here.join('/')} here, ${there.join('/')} published`);
      }
    }
  }
  if (differences === 0) console.log('The judged findings match the published counts and what the page would show, in every language, reading and check.');
}

if (values.corpus === 'leaflets') await importLeaflets();
else await importEarlier();
