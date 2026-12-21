/**
 * The tables of docs/EVIDENCE.md on real translations: the published GOV.UK
 * leaflets (bench/leaflet-run.ts, with the blind verdicts of
 * bench/data/judgements-leaflets.json) and the translations whose errors
 * professional annotators marked (bench/annotations.ts). bench/report.ts
 * writes them between its marks, after the tables of the other untouched texts.
 */

import type { CheckId, LangCode } from '../src/engine/types.ts';
import type { AnnotationResults, Subset } from './annotations.ts';
import { BLIND_VERDICTS, leafletBlindFile, type BlindVerdict, type ShownGroup } from './blind-judgements.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { annotationResults, COUNTED_WITH_ENGLISH, countedIn, leafletEvidence, leafletResults } from './publish.ts';
import type { Layer } from './results.ts';
import { perLetter } from './statistics.ts';
import { countShare, share, table } from './tables.ts';

const LAYER_NAMES: Record<Layer, string> = { rules: 'Rules alone', 'back-translation': 'With English, negation and passages' };
/** In the table of planted errors, a column names the check, so the reading is named alone. */
const PLANTING_LAYER_NAMES: Record<Layer, string> = { rules: 'Rules alone', 'back-translation': 'With English' };
const GROUP_NAMES: Record<ShownGroup, string> = { main: 'Main findings', hint: 'Hints', off: 'Left out' };
const CHECK_NAMES: Readonly<Partial<Record<CheckId, string>>> = {
  number: 'Numbers', date: 'Dates', time: 'Times', link: 'Links and emails', negation: 'Negation', passage: 'Passages',
};
const per40 = (count: number, sentences: number): string => perLetter(count, sentences).toFixed(2);
const number = (value: number): string => value.toLocaleString('en-GB');
const languageName = (lang: LangCode): string => BENCH_LANGUAGES.find((language) => language.lang === lang)?.name ?? lang;
const verdictCells = (counts: Record<BlindVerdict, number>): string[] => BLIND_VERDICTS.map((verdict) => String(counts[verdict]));

const ERROR_NAMES: Readonly<Record<string, string>> = {
  'digit-changed': 'one digit changed', 'digits-swapped': 'two digits swapped', 'factor-of-ten': 'ten times more or less',
  'number-replaced': 'number replaced', 'number-word-replaced': 'number in words replaced', 'unit-changed': 'unit or currency changed',
  'limit-reversed': 'limit reversed', 'values-exchanged': 'two values exchanged between sentences', 'link-changed': 'web address changed',
  'email-changed': 'email address changed', 'negation-removed': 'negation removed', 'negation-added': 'negation added',
  'sentence-dropped': 'sentence missing', 'paragraph-dropped': 'paragraph, heading or list item missing', 'sentence-added': 'sentence added',
};
const SIDE_NAMES: Readonly<Record<string, string>> = { original: 'in the English', other: 'in the translation' };

/** Findings on the untouched pairs as the page would show them, with the judge's verdicts, by reading and by source. */
function leafletShownTable(): string {
  const evidence = leafletEvidence();
  if (!evidence) return 'No results yet.';
  const rows = evidence.untouched.flatMap((reading) => [
    ...(['main', 'hint', 'off'] as const).map((group) => [
      LAYER_NAMES[reading.layer], 'All', String(reading.languages.length), number(reading.sentences), GROUP_NAMES[group],
      String(reading.shown[group]), per40(reading.shown[group], reading.sentences), ...verdictCells(reading.verdicts[group]),
      per40(reading.verdicts[group].false, reading.sentences),
    ]),
    // A reading that drew on one source only would repeat its totals.
    ...(reading.bySource.length < 2 ? [] : reading.bySource).flatMap(({ source, sentences, main, hint }) => [
      [LAYER_NAMES[reading.layer], source, '', number(sentences), GROUP_NAMES.main, String(BLIND_VERDICTS.reduce((sum, verdict) => sum + main[verdict], 0)),
        per40(BLIND_VERDICTS.reduce((sum, verdict) => sum + main[verdict], 0), sentences), ...verdictCells(main), per40(main.false, sentences)],
      [LAYER_NAMES[reading.layer], source, '', number(sentences), GROUP_NAMES.hint, String(BLIND_VERDICTS.reduce((sum, verdict) => sum + hint[verdict], 0)),
        per40(BLIND_VERDICTS.reduce((sum, verdict) => sum + hint[verdict], 0), sentences), ...verdictCells(hint), per40(hint.false, sentences)],
    ]),
  ]);
  return table(
    ['Reading', 'Texts', 'Languages', 'Sentences', 'Shown as', 'Findings', 'In 40 sentences', 'Real', 'Harmless', 'False', 'Unsure', 'False in 40 sentences'],
    rows,
  );
}

/** The main findings and hints of each language on the untouched pairs, with the judge's verdicts on the main findings. */
function leafletLanguageTable(): string {
  const blind = leafletBlindFile();
  const results = leafletResults().filter(({ part }) => part === 'untouched');
  if (!blind || results.length === 0) return 'No results yet.';
  const rows = results.map(({ lang, layer, pairs, intact, shown }) => {
    const counts = (check: string): boolean => layer === 'rules' || COUNTED_WITH_ENGLISH.includes(check as CheckId);
    const total = (group: ShownGroup): number => Object.entries(shown ?? {}).filter(([check]) => counts(check)).reduce((sum, [, count]) => sum + count[group], 0);
    const checks = Object.entries(intact!.checks).filter(([check]) => counts(check));
    const main = blind.judgements.filter((judged) => judged.lang === lang && countedIn(layer, judged) && judged.shownIn?.[layer] === 'main');
    const verdicts = Object.fromEntries(BLIND_VERDICTS.map((verdict) => [verdict, main.filter((judged) => judged.verdict === verdict).length])) as Record<BlindVerdict, number>;
    return [
      languageName(lang), LAYER_NAMES[layer], String(pairs), number(intact!.sentences),
      `${checks.reduce((sum, [, count]) => sum + count.flags, 0)} (${checks.reduce((sum, [, count]) => sum + count.strongFlags, 0)})`,
      String(total('main')), String(total('hint')), String(total('off')), ...verdictCells(verdicts),
    ];
  });
  return table(['Language', 'Reading', 'Pairs', 'Sentences', 'Findings (strong)', 'Main findings', 'Hints', 'Left out', 'Main, real', 'Main, harmless', 'Main, false', 'Main, unsure'], rows);
}

/** Errors planted in the pairs whose two sides were cut alike, all languages together. */
function leafletPlantedTable(): string {
  const evidence = leafletEvidence();
  if (!evidence) return 'No results yet.';
  const rows = evidence.planting.flatMap(({ layer, byKind }) => byKind.map(({ check, error, side, planted, caught, strong, languages, missedIn }) => [
    PLANTING_LAYER_NAMES[layer], CHECK_NAMES[check] ?? check, `${ERROR_NAMES[error] ?? error}, ${SIDE_NAMES[side] ?? side}`,
    String(languages.length), share(caught, planted), String(strong), missedIn.length === 0 ? '–' : missedIn.map(languageName).join(', '),
  ]));
  const totals = evidence.planting.map(({ layer, pairs, pairsCutAlike, languagesPlanted, planted, caught, caughtStrong }) =>
    `${PLANTING_LAYER_NAMES[layer]}: ${pairsCutAlike} of ${pairs} pairs cut alike, errors planted in ${languagesPlanted.length} languages, ${number(caught)} of ${number(planted)} caught, ${number(caughtStrong)} by a strong finding.`);
  return `${totals.join(' ')}\n\n${table(['Reading', 'Check', 'Error planted', 'Languages', 'Caught', 'By a strong finding', 'Languages in which none was caught'], rows)}`;
}

/** A subset of the annotated translations by its name, which bench/annotations.ts gives. */
function subsetOf(results: AnnotationResults, name: string): Subset {
  const found = results.subsets.find((subset) => subset.name === name);
  if (!found) throw new Error(`bench/data/results-annotations.json has no subset '${name}'`);
  return found;
}

/** Where the findings on the annotated translations fall, in each subset in the order of bench/annotations.ts. */
function annotationFallTable(): string {
  const results = annotationResults();
  if (!results) return 'No results yet.';
  const rows: string[][] = [];
  for (const { name, a } of results.subsets) {
    const line = (label: string, entry: (typeof a)['all']): string[] => [
      name, label, number(entry.findings), countShare(entry.onAccuracyError.successes, entry.onAccuracyError.total),
      countShare(entry.onMajorAccuracyError.successes, entry.onMajorAccuracyError.total), countShare(entry.noErrorInSegment.successes, entry.noErrorInSegment.total),
    ];
    if (a.all.findings === 0) continue;
    rows.push([...line('All findings', a.all), countShare(a.all.baseRate.withAccuracyError.successes, a.all.baseRate.withAccuracyError.total)]);
    rows.push([...line('Main findings', a.shownAsMain), '']);
    for (const [check, entry] of Object.entries(a.shownAsMain.byCheck ?? {})) {
      rows.push([name, `Main findings, ${(CHECK_NAMES[check as CheckId] ?? check).toLowerCase()}`, number(entry.findings),
        countShare(entry.onAccuracyError.successes, entry.onAccuracyError.total), countShare(entry.onMajorAccuracyError.successes, entry.onMajorAccuracyError.total),
        countShare(entry.noErrorInSegment.successes, entry.noErrorInSegment.total), '']);
    }
    if (a.humanTranslations.findings > 0) {
      const { withAccuracyError } = a.humanTranslations.baseRate;
      rows.push([...line('All findings, on human translations', a.humanTranslations), countShare(withAccuracyError.successes, withAccuracyError.total)]);
    }
  }
  const { raisedDot } = results.breakdowns;
  const dot = `Of the ${raisedDot.mainFindings} main findings on Bio-MQM, ${countShare(raisedDot.withDot.successes, raisedDot.withDot.total)} stand in English sentences that write a decimal with a raised dot ('13·4'). ` +
    `In ${raisedDot.withDotFigureIsPiece.successes} of these ${raisedDot.withDotFigureIsPiece.total}, the figure reported is a piece of such a decimal, and ${countShare(raisedDot.withDotOnAccuracyError.successes, raisedDot.withDotOnAccuracyError.total)} fall on a marked accuracy error. ` +
    `Of the other main findings, ${countShare(raisedDot.withoutDotOnAccuracyError.successes, raisedDot.withoutDotOnAccuracyError.total)} fall on a marked accuracy error.`;
  return `${table(['Texts', 'Findings', 'Count', 'On a marked accuracy error', 'On a major one', 'No error marked in the segment', 'Segments with an accuracy error'], rows)}\n\n${dot}`;
}

/** The major accuracy errors that a finding points to. */
function annotationErrorTable(): string {
  const results = annotationResults();
  if (!results) return 'No results yet.';
  const names = ['WMT24 MQM, English to Spanish', 'Bio-MQM, all four languages'];
  const subsets = names.map((name) => subsetOf(results, name));
  const rows: [string, (b: (typeof subsets)[number]['b']) => { successes: number; total: number }][] = [
    ['A number, a date, a negation or an omission', (b) => b.eligible.strict],
    ['A number or a date', (b) => b.numberOrDate.strict],
    ['A figure in digits that the other side lacks', (b) => b.figureDiffers.strict],
    ['The same, with any finding in the segment', (b) => b.figureDiffers.inSegment],
    ['A negation', (b) => b.negation.strict],
    ['An omission', (b) => b.omission.strict],
    ['All major accuracy errors', (b) => b.allMajorAccuracy.strict],
  ];
  const both = results.judgeAndAnnotators;
  const judged = `The blind judge had read ${both.judged} Spanish findings on WMT24++. In ${both.readByBoth} of them, the judge and the annotators read the same words. The judge called ${both.falseWithoutErrorThere.total} of these false and ${Object.values(both.table.harmless ?? {}).reduce((sum, count) => sum + count, 0)} harmless. Of the findings called false, the annotators had marked no accuracy error on the words raised or in the same sentence in ${countShare(both.falseWithoutErrorThere.successes, both.falseWithoutErrorThere.total)}.`;
  return `${table(['Major accuracy errors involving', ...names], rows.map(([label, pick]) => [label, ...subsets.map(({ b }) => countShare(pick(b).successes, pick(b).total))]))}\n\n${judged}`;
}

export function realSections(): [string, string][] {
  return [
    ['### Untouched: published GOV.UK leaflets, findings on correct text with the verdicts of the blind judge', leafletShownTable()],
    ['### Untouched: published GOV.UK leaflets, findings by language', leafletLanguageTable()],
    ['### Untouched: published GOV.UK leaflets, planted errors', leafletPlantedTable()],
    ['### Untouched: translations marked by professional annotators, where the findings fall', annotationFallTable()],
    ['### Untouched: translations marked by professional annotators, major errors pointed to', annotationErrorTable()],
  ];
}
