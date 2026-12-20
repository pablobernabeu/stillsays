/**
 * The parts of public/evidence.json beside the rows: which texts were read
 * and how often, who judged the findings on correct text and what the judge
 * said of them, the comparison with a general chatbot, and the rows of
 * version 0.1.0, kept for reference. Three tests on real translations stand
 * beside them and do not enter the rows or the release rule: the published
 * translations of GOV.UK leaflets, the translations whose errors professional
 * annotators marked, and the state in FLORES+ of the mistakes found in
 * FLORES-200.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CheckId, Finding, LangCode, Mode } from '../src/engine/types.ts';
import { root } from '../scripts/models.ts';
import type { AnnotationResults, Share } from './annotations.ts';
import { blindFile, BLIND_VERDICTS, leafletBlindFile, type BlindFile, type BlindJudgement, type BlindVerdict, type ShownGroup } from './blind-judgements.ts';
import type { CheckSummary, DetailedEvidence, DetailedRow, Use } from './evidence.ts';
import type { LeafletResult } from './leaflet-run.ts';
import type { LeafletFile } from './leaflets.ts';
import type { Layer } from './results.ts';

/** The names of the texts in the published file. */
export const CORPORA = {
  final: 'FLORES-200 and NTREX-128',
  light: 'GOV.UK, light rewrites',
  heavier: 'GOV.UK, heavier rewrites',
  wmt: 'WMT24++',
  letters: 'Invented letters',
} as const;

/** The same texts as the blind judgements name them. */
export const JUDGED_AS: Readonly<Record<string, string>> = {
  [CORPORA.final]: 'FLORES-200 and NTREX-128',
  [CORPORA.light]: 'light rewrites',
  [CORPORA.heavier]: 'heavier rewrites',
  [CORPORA.wmt]: 'WMT24++',
  [CORPORA.letters]: 'letters',
};

/**
 * Main findings on the intact final split, with and without the English
 * version taken together, before the sample of 150 was drawn. bench/blind-export.ts
 * prints this count when it runs; results.json counts each reading apart, so its
 * totals are larger.
 */
const FINAL_MAIN_FINDINGS = 747;

export interface Source {
  corpus: string;
  use: Use;
  mode: Mode;
  languages: LangCode[];
  about: string;
}

export const SOURCES: Omit<Source, 'languages'>[] = [
  {
    corpus: CORPORA.wmt, use: 'untouched', mode: 'translation',
    about: 'WMT24++ (google/wmt24pp, Apache-2.0): news, social media posts, speech transcripts and literary prose, translated from English by people and corrected after translation. The texts were read once, with version 0.2.0, after its rules had been frozen. Without the English version every segment was read, and with it a seeded sample of 12 documents in each language.',
  },
  {
    corpus: CORPORA.letters, use: 'untouched', mode: 'translation',
    about: 'Forty-eight letters and leaflets of the kinds that offices in the United Kingdom send to the public, eight in each language, written in English and translated by Claude Sonnet 5.5, a language model, at medium effort on 17 December 2026. No speaker has checked the translations. The letters were read once, with version 0.2.0.',
  },
  {
    corpus: CORPORA.heavier, use: 'untouched', mode: 'rewrite',
    about: '120 rewrites of the 30 test passages of GOV.UK guidance, made easy to read or about half as long by Claude Haiku 5.5 and Claude Sonnet 5.5, at low effort, on 17 December 2026. The rewrites were read once, with version 0.2.0.',
  },
  {
    corpus: CORPORA.final, use: 'second use', mode: 'translation',
    about: 'FLORES-200 and rows 901 to 1000 of NTREX-128 (both CC BY-SA 4.0), news, non-fiction for children and a travel guide with professional translations. The texts were first read with version 0.1.0 on 16 December 2026, and read again with version 0.2.0, whose rules were changed after the first reading had been seen.',
  },
  {
    corpus: CORPORA.light, use: 'second use', mode: 'rewrite',
    about: '119 rewrites of the 30 test passages of GOV.UK guidance, put into plain English or polished by Claude Haiku 5.5 and Claude Sonnet 5.5, at low effort, on 16 December 2026. The rewrites were first read with version 0.1.0 and read again with version 0.2.0.',
  },
];

type Counts = Record<BlindVerdict | 'unjudged', number>;

const noCounts = (): Counts => ({ real: 0, harmless: 0, false: 0, unsure: 0, unjudged: 0 });

/** Findings on text without a planted error, for one check, layer, language and text. */
export interface IntactEntry {
  mode: Mode;
  lang: LangCode;
  check: CheckId;
  basis: Finding['basis'];
  corpus: string;
  use: Use;
  sentences: number;
  /** Every finding, and the strong ones, which are main findings where the check is shown as main. */
  findings: { all: number; strong: number };
  /** The judge's verdicts on the strong and on the weak findings, where every finding was judged. */
  verdicts?: { strong: Counts; weak: Counts };
}

/**
 * The findings on correct text with the judge's verdicts. In the rewrites the
 * published counts leave out real changes, which are right to flag, so the
 * counts here are taken from the judgements, which hold every finding.
 */
export function intactEntries(summaries: readonly CheckSummary[]): IntactEntry[] {
  const blind = blindFile();
  return summaries.map((summary) => {
    const { mode, lang, check, basis, sentences, flags } = summary;
    const corpus = summary.corpus ?? CORPORA.final;
    const use = summary.use ?? 'second use';
    const entry: IntactEntry = { mode, lang, check, basis, corpus, use, sentences, findings: { all: flags.flags, strong: flags.strongFlags } };
    const judgedAs = JUDGED_AS[corpus];
    if (!blind || corpus === CORPORA.final || !judgedAs) return entry;
    const verdicts = { strong: noCounts(), weak: noCounts() };
    for (const judged of blind.judgements) {
      const strength = judged.raisedIn[basis];
      if (judged.corpus === judgedAs && judged.lang === lang && judged.check === check && strength) verdicts[strength][judged.verdict]++;
    }
    for (const missing of blind.unjudged) {
      if (missing.corpus === judgedAs && missing.lang === lang && missing.check === check && missing.layer === basis) verdicts[missing.strength].unjudged += missing.count;
    }
    const total = (counts: Counts): number => Object.values(counts).reduce((sum, count) => sum + count, 0);
    return { ...entry, findings: { all: total(verdicts.strong) + total(verdicts.weak), strong: total(verdicts.strong) }, verdicts };
  });
}

/** The verdicts on the sample of main findings from the final split, by check. */
export function finalSample(): { corpus: string; use: Use; mainFindings: number; judged: number; byCheck: Partial<Record<CheckId, Omit<Counts, 'unjudged'>>> } | undefined {
  const blind = blindFile();
  if (!blind) return undefined;
  const sample = blind.judgements.filter(({ corpus }) => corpus === JUDGED_AS[CORPORA.final]);
  const byCheck: Partial<Record<CheckId, Omit<Counts, 'unjudged'>>> = {};
  for (const { check, verdict } of sample) {
    byCheck[check] ??= { real: 0, harmless: 0, false: 0, unsure: 0 };
    byCheck[check]![verdict]++;
  }
  return { corpus: CORPORA.final, use: 'second use', mainFindings: FINAL_MAIN_FINDINGS, judged: sample.length, byCheck };
}

const VERDICT_MEANINGS: Record<BlindVerdict, string> = {
  real: 'The two texts differ on the point raised in a way that could lead a reader to act wrongly.',
  harmless: 'The difference is true, but it changes nothing a reader must do, pay, know or expect.',
  false: 'The two texts agree on the point raised.',
  unsure: 'The passages do not allow a decision.',
};

/** Who judged the findings of one file, and what the verdicts mean. */
function judgeIn(blind: BlindFile, file: string): object {
  const { by, model, date, effort, blind: unseen, checkedByPerson } = blind.judge;
  return {
    by: by.replace(/, a language model$/, ''), model, date, effort, blind: unseen, checkedByPerson,
    saw: 'The two passages with a sentence of context on each side and the wording of the finding, but not the rule that raised it or any count.',
    verdicts: Object.fromEntries(BLIND_VERDICTS.map((verdict) => [verdict, VERDICT_MEANINGS[verdict]])),
    file,
    instruction: 'bench/data/PROMPTS.md',
  };
}

export function judgeOf(): object | undefined {
  const blind = blindFile();
  return blind ? judgeIn(blind, 'bench/data/judgements-0.2.0.json') : undefined;
}

interface Score {
  file: string;
  by: string;
  date: string;
  settings: string;
  use: string;
  withError: number;
  caught: number;
  intact: number;
  intactFlagged: number;
  otherPlaces: number;
}

/** The comparison with a general chatbot, in the form that the page reads, from bench/chatbot/scores.json. */
export function chatbotComparison(): object {
  const scores = JSON.parse(readFileSync(resolve(root, 'bench/chatbot/scores.json'), 'utf8')) as Score[];
  const chatbot = scores.find(({ file }) => !file.includes('stillsays'))!;
  const same = new Set(scores.map(({ withError, intact }) => `${withError}/${intact}`));
  if (same.size !== 1) throw new Error('The files of answers in bench/chatbot do not cover the same pairs.');
  const order = (score: Score): number => (score === chatbot ? 0 : 1);
  return {
    date: chatbot.date,
    by: 'Claude Sonnet 5.5 at medium effort, with ten pairs in each request and no tools except reading the texts',
    pairs: chatbot.withError + chatbot.intact,
    withError: chatbot.withError,
    intact: chatbot.intact,
    results: [...scores].sort((a, b) => order(a) - order(b)).map(({ by, caught, intactFlagged, otherPlaces, use }) => ({
      by: by.replace(/ \(.*\)$/, ''), caught, intactFlagged, otherPlaces,
      ...(use.startsWith('second use') ? { note: 'second use' } : {}),
    })),
  };
}

/** The rows measured with version 0.1.0 of the checks, which was never released, with Kurdish (Sorani) under the code that the page now uses. */
export function firstUse(): { engineVersion: string; generated: string; about: string; rows: DetailedRow[] } {
  const first = JSON.parse(readFileSync(resolve(root, 'bench/data/evidence-0.1.0.json'), 'utf8')) as DetailedEvidence;
  return {
    engineVersion: first.engineVersion,
    generated: first.generated,
    about: "The figures measured with version 0.1.0 of the checks on 16 December 2026, from the first reading of the final split, kept for reference. That version was never released. Kurdish (Sorani) was 'ku' then and is 'ckb' here; bench/data/evidence-0.1.0.json keeps the file as it was.",
    rows: first.rows.map((row) => ({ ...row, lang: row.lang === 'ku' ? 'ckb' : row.lang, use: 'first use' })),
  };
}

export function sourcesOf(summaries: readonly CheckSummary[]): Source[] {
  return SOURCES.map((source) => ({
    ...source,
    languages: [...new Set(summaries.filter(({ corpus, use }) => corpus === source.corpus && use === source.use).map(({ lang }) => lang))],
  })).filter(({ languages }) => languages.length > 0);
}

// Tests on real translations ------------------------------------------------------------------

export const LEAFLETS = 'Published GOV.UK leaflets';
export const ANNOTATED = { wmt: 'WMT24 MQM', bio: 'Bio-MQM' } as const;

const readData = <T>(name: string): T | undefined => {
  const path = resolve(root, 'bench/data', name);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : undefined;
};

export const leafletResults = (): LeafletResult[] => readData<{ results: LeafletResult[] }>('results-leaflets.json')?.results ?? [];
export const annotationResults = (): AnnotationResults | undefined => readData<AnnotationResults>('results-annotations.json');

/** The tests on real translations as sources of evidence.json. They give no row and decide nothing on the page. */
export function realSources(): Source[] {
  const sources: Source[] = [];
  const leaflets = leafletResults();
  if (leaflets.length > 0) {
    sources.push({
      corpus: LEAFLETS, use: 'untouched', mode: 'translation',
      languages: [...new Set(leaflets.filter(({ part }) => part === 'untouched').map(({ lang }) => lang))],
      about:
        'Pairs of an English page on GOV.UK and the translation that its publisher made and published (Open Government Licence v3.0): 180 patient leaflets of the NHS screening programmes in England, from 16 publications, and 44 guides of the Homes for Ukraine scheme, from 22, in 25 languages. ' +
        'GOV.UK does not say who translated them or how the translations were checked. The pairs were fetched and divided on 20 December 2026: 13 had been read in a pilot, 109 were kept untouched and 102 were set aside for planting. Each was read once, with version 0.2.0, after its rules had been frozen. ' +
        'The English version was made for Spanish, Polish, Arabic, Hindi and Urdu only. These pairs give no row and do not decide what the page shows.',
    });
  }
  const annotations = annotationResults();
  if (annotations) {
    sources.push(
      {
        corpus: ANNOTATED.wmt, use: 'untouched', mode: 'translation', languages: ['es'],
        about:
          'MQM annotations of WMT24, English to Spanish (google/wmt-mqm-human-evaluation, Apache-2.0): 9,330 segments of 14 machine translation systems and the human reference, each read by one professional annotator, who marked every error with its category and severity. ' +
          'Version 0.2.0 was frozen on 17 December 2026 and these annotations were first read on 19 December 2026. Their English and their human reference overlap with WMT24++, which version 0.2.0 had read once after its rules were frozen; no rule was changed after either reading. These texts give no row and do not decide what the page shows.',
      },
      {
        corpus: ANNOTATED.bio, use: 'untouched', mode: 'translation', languages: ['es', 'fr', 'it', 'pt'],
        about:
          'Bio-MQM (amazon-science/bio-mqm-dataset, Apache-2.0): 9,450 segments of biomedical abstracts from WMT21, translated from English into Spanish, French, Italian and Portuguese by machine translation systems and by people, with every error marked by expert linguists. ' +
          'First read on 19 December 2026, after version 0.2.0 had been frozen. These texts give no row and do not decide what the page shows.',
      },
    );
  }
  return sources;
}

type Verdicts = Record<BlindVerdict, number>;

function tallyVerdicts(list: readonly BlindJudgement[]): Verdicts {
  const counts: Verdicts = { real: 0, harmless: 0, false: 0, unsure: 0 };
  for (const { verdict } of list) counts[verdict]++;
  return counts;
}

/** With the English version, only the checks of negation and passages work differently, and only they are counted. */
export const COUNTED_WITH_ENGLISH: readonly CheckId[] = ['negation', 'passage'];
export const countedIn = (layer: Layer, judged: BlindJudgement): boolean =>
  judged.raisedIn[layer] !== undefined && (layer === 'rules' || COUNTED_WITH_ENGLISH.includes(judged.countedAs ?? judged.check));

const SOURCE_NAMES: Readonly<Record<string, string>> = { 'nhs-screening-leaflets': 'NHS screening leaflets', 'homes-for-ukraine': 'Homes for Ukraine guides' };

export interface LeafletReading {
  layer: Layer;
  languages: LangCode[];
  pairs: number;
  sentences: number;
  findings: number;
  strong: number;
  shown: Record<ShownGroup, number>;
  verdicts: Record<ShownGroup, Verdicts>;
  bySource: { source: string; pairs: number; sentences: number; main: Verdicts; hint: Verdicts }[];
}

export interface LeafletPlanting {
  layer: Layer;
  pairs: number;
  pairsCutAlike: number;
  languagesPlanted: LangCode[];
  planted: number;
  caught: number;
  caughtStrong: number;
  byKind: { check: CheckId; error: string; side: string; planted: number; caught: number; strong: number; languages: LangCode[]; missedIn: LangCode[] }[];
}

/**
 * The test on published GOV.UK leaflets: findings on the untouched pairs, as
 * the page would show them and with the blind judge's verdicts, and the errors
 * planted in the pairs for planting.
 */
export function leafletEvidence(): { untouched: LeafletReading[]; planting: LeafletPlanting[] } & Record<string, unknown> | undefined {
  const results = leafletResults();
  const leaflets = readData<LeafletFile>('leaflets.json');
  const blind = leafletBlindFile();
  if (results.length === 0 || !leaflets || !blind) return undefined;
  const sourceOf = new Map(leaflets.pairs.map(({ id, source }) => [id, source]));
  const untouched = (['rules', 'back-translation'] as const).flatMap((layer): LeafletReading[] => {
    const read = results.filter((result) => result.part === 'untouched' && result.layer === layer);
    if (read.length === 0) return [];
    const judged = blind.judgements.filter((judgement) => countedIn(layer, judgement));
    const counts = (check: string): boolean => layer === 'rules' || COUNTED_WITH_ENGLISH.includes(check as CheckId);
    const sum = (pick: (result: LeafletResult) => number): number => read.reduce((total, result) => total + pick(result), 0);
    const flags = (result: LeafletResult, what: 'flags' | 'strongFlags'): number =>
      Object.entries(result.intact!.checks).filter(([check]) => counts(check)).reduce((total, [, count]) => total + count[what], 0);
    const shown = (group: ShownGroup): number =>
      sum((result) => Object.entries(result.shown ?? {}).filter(([check]) => counts(check)).reduce((total, [, count]) => total + count[group], 0));
    const byGroup = (list: readonly BlindJudgement[], group: ShownGroup): Verdicts => tallyVerdicts(list.filter(({ shownIn }) => shownIn?.[layer] === group));
    return [{
      layer,
      languages: read.map(({ lang }) => lang),
      pairs: sum(({ pairs }) => pairs),
      sentences: sum((result) => result.intact!.sentences),
      findings: sum((result) => flags(result, 'flags')),
      strong: sum((result) => flags(result, 'strongFlags')),
      shown: { main: shown('main'), hint: shown('hint'), off: shown('off') },
      verdicts: { main: byGroup(judged, 'main'), hint: byGroup(judged, 'hint'), off: byGroup(judged, 'off') },
      bySource: Object.entries(blind.read?.[layer] ?? {}).map(([source, { pairs, sentences }]) => {
        const mine = judged.filter(({ document }) => sourceOf.get(document) === source);
        return { source: SOURCE_NAMES[source] ?? source, pairs, sentences, main: byGroup(mine, 'main'), hint: byGroup(mine, 'hint') };
      }),
    }];
  });
  const planting = (['rules', 'back-translation'] as const).flatMap((layer): LeafletPlanting[] => {
    const read = results.filter((result) => result.part === 'planting' && result.layer === layer);
    if (read.length === 0) return [];
    // Errors in list labels are counted apart, as in the other tests.
    const errors = read.flatMap(({ lang, errors: counts }) => (counts ?? []).filter(({ label }) => !label).map((count) => ({ lang, ...count })));
    const kinds = new Map<string, LeafletPlanting['byKind'][number]>();
    for (const { lang, check, error, side, planted, caught, strong } of errors) {
      const name = [check, error, side].join('|');
      const kind = kinds.get(name) ?? { check, error, side, planted: 0, caught: 0, strong: 0, languages: [], missedIn: [] };
      kinds.set(name, {
        ...kind, planted: kind.planted + planted, caught: kind.caught + caught, strong: kind.strong + strong,
        languages: [...kind.languages, lang], missedIn: caught === 0 ? [...kind.missedIn, lang] : kind.missedIn,
      });
    }
    return [{
      layer,
      pairs: read.reduce((total, { pairs }) => total + pairs, 0),
      pairsCutAlike: read.reduce((total, { shared }) => total + shared, 0),
      languagesPlanted: [...new Set(errors.map(({ lang }) => lang))],
      planted: errors.reduce((total, { planted }) => total + planted, 0),
      caught: errors.reduce((total, { caught }) => total + caught, 0),
      caughtStrong: errors.reduce((total, { strong }) => total + strong, 0),
      byKind: [...kinds.values()],
    }];
  });
  return {
    about:
      'The published translations of GOV.UK leaflets, read once with version 0.2.0. On the untouched pairs every finding counts against the checks; each is counted as the page would show it under the display of this file, and was judged blind. ' +
      'With the English version, only negation and passages are counted. In the pairs for planting, errors were planted one at a time, only in pairs whose two sides were cut into the same blocks and sentences. ' +
      'These figures do not enter the rows and do not decide what the page shows.',
    pairs: { all: leaflets.pairs.length, ...leaflets.division.counts },
    seed: leaflets.division.seed,
    checksum: leaflets.division.checksum,
    untouched,
    planting,
    judge: { ...judgeIn(blind, 'bench/data/judgements-leaflets.json'), counts: blind.counts.all },
  };
}

const pairOf = ({ successes, total }: Share): [number, number] => [successes, total];

/**
 * The comparison with translations whose errors professional annotators had
 * marked (bench/annotations.ts), as counts with what each is out of.
 */
export function annotationEvidence(): object | undefined {
  const results = annotationResults();
  if (!results) return undefined;
  const subset = (name: string) => {
    const found = results.subsets.find((entry) => entry.name === name);
    if (!found) throw new Error(`bench/data/results-annotations.json has no subset '${name}'`);
    const { a, b } = found;
    return {
      name, segments: found.segments, systems: found.systems.length,
      findings: {
        all: a.all.findings, main: a.shownAsMain.findings, hint: a.shownAsHint.findings,
        mainOnAccuracyError: pairOf(a.shownAsMain.onAccuracyError), mainOnMajorAccuracyError: pairOf(a.shownAsMain.onMajorAccuracyError),
        mainNoErrorInSegment: pairOf(a.shownAsMain.noErrorInSegment),
        allOnAccuracyError: pairOf(a.all.onAccuracyError), allOnMajorAccuracyError: pairOf(a.all.onMajorAccuracyError),
        mainByCheck: Object.fromEntries(Object.entries(a.shownAsMain.byCheck ?? {}).map(([check, entry]) => [check, {
          findings: entry.findings, onAccuracyError: pairOf(entry.onAccuracyError), noErrorInSegment: pairOf(entry.noErrorInSegment),
        }])),
        humanTranslationsOnMajorAccuracyError: pairOf(a.humanTranslations.onMajorAccuracyError),
        segmentsWithAccuracyError: pairOf(a.all.baseRate.withAccuracyError),
      },
      majorErrors: {
        fourKinds: pairOf(b.eligible.strict), figureInDigits: pairOf(b.figureDiffers.strict), figureInDigitsAnyFindingInSegment: pairOf(b.figureDiffers.inSegment),
        numberOrDate: pairOf(b.numberOrDate.strict), negation: pairOf(b.negation.strict), omission: pairOf(b.omission.strict),
        all: pairOf(b.allMajorAccuracy.strict),
      },
    };
  };
  const { raisedDot } = results.breakdowns;
  const both = results.judgeAndAnnotators;
  return {
    about:
      'Translations whose errors professional annotators had marked under MQM, before these checks existed, read once with version 0.2.0 after it had been frozen. Each pair of numbers is a count and what it is out of. ' +
      "A finding is 'on an accuracy error' when it overlaps words that an annotator marked as an accuracy error, and 'major' means major or critical. " +
      'majorErrors counts the major accuracy errors that a finding points to: those of four kinds (a number or date, a negation, an omission), those whose marked words hold a figure in digits that the other side lacks, and all of them. ' +
      'An unmarked stretch is not proof of a false finding, since annotators miss errors and MQM does not record harmless differences. These figures do not enter the rows and do not decide what the page shows.',
    engineVersion: results.version,
    documents: results.run.documents,
    wmt: subset('WMT24 MQM, English to Spanish'),
    bio: subset('Bio-MQM, all four languages'),
    raisedDot: {
      about: raisedDot.about,
      mainWithDot: pairOf(raisedDot.withDot), onAccuracyError: pairOf(raisedDot.withDotOnAccuracyError),
      figureIsPiece: pairOf(raisedDot.withDotFigureIsPiece), withoutDotOnAccuracyError: pairOf(raisedDot.withoutDotOnAccuracyError),
    },
    judgeAndAnnotators: {
      about: both.about, judged: both.judged, readByBoth: both.readByBoth,
      verdictsReadByBoth: Object.fromEntries(Object.entries(both.table).map(([verdict, marks]) => [verdict, Object.values(marks).reduce((sum, count) => sum + count, 0)])),
      falseWithoutErrorThere: pairOf(both.falseWithoutErrorThere),
    },
  };
}

export interface CorpusErrors {
  status: { checked: string; against: string; counts: Record<string, number>; reported: string };
  errors: { lang: LangCode; corpus: string; part: string; row: number; check: CheckId; visibleAs: string; status: string }[];
}

/** The mistakes found in the published translations of FLORES-200 and their state in FLORES+. */
export function corpusErrors(): object | undefined {
  const found = readData<CorpusErrors>('corpus-errors.json');
  if (!found) return undefined;
  return {
    ...found.status,
    file: 'bench/data/corpus-errors.json',
    items: found.errors.map(({ lang, corpus, part, row, check, visibleAs, status }) => ({ lang, corpus, part, row, check, visibleAs, status })),
  };
}
