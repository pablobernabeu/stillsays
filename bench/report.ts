/**
 * Puts the saved results of version 0.2.0 together: public/evidence.json for
 * the page, bench/data/results.json with every count of the final split, the
 * tables between the two marks in docs/EVIDENCE.md, and, through the two
 * modules imported at the end, bench/data/rerun-0.2.0.json and the results
 * files of the untouched tests.
 *
 * The tests on real translations (the published GOV.UK leaflets, the
 * annotated translations and the state of the mistakes found in FLORES-200)
 * are added beside them, from bench/real-report.ts and bench/publish.ts. They
 * decide nothing on the page.
 *
 * Three kinds of text are told apart. The untouched texts (WMT24++, the
 * invented letters and the heavier rewrites) were read once, with the present
 * rules. The final split (FLORES-200 and NTREX-128, and the light rewrites)
 * was read with version 0.1.0 first and is read here a second time. The
 * figures of 0.1.0 are kept as the first use. Where a language has an
 * untouched test of a check, that test decides how the check is shown.
 *
 * The page and the main tables count the kinds of error planted in the first
 * reading and leave out errors that fell in a list label. Further tables give
 * the errors in list labels and the kinds planted since 0.2.0.
 *
 *   node bench/report.ts
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CheckId, Display, Finding, LangCode } from '../src/engine/types.ts';
import { root } from '../scripts/models.ts';
import { BLIND_VERDICTS } from './blind-judgements.ts';
import { buildEvidence, decide, summarise, type CheckSummary, type Counted, type Use } from './evidence.ts';
import { ERROR_KINDS } from './plant.ts';
import { countNeedless, findingsWithoutJudgement, savedJudgements } from './judgements.ts';
import { BENCH_LANGUAGES } from './languages.ts';
import { letterPath, LETTER_LANGUAGES, type LetterResult } from './letter-run.ts';
import {
  annotationEvidence, chatbotComparison, CORPORA, corpusErrors, finalSample, firstUse, intactEntries, judgeOf, leafletEvidence, realSources, sourcesOf,
  type IntactEntry,
} from './publish.ts';
import { engineChecksum, LAYERS, savedResult, type LanguageResult, type Layer } from './results.ts';
import { CONFIRMATION_LANGUAGES } from './splits.ts';
import { realSections } from './real-report.ts';
import { perLetter } from './statistics.ts';
import { percent, share, table } from './tables.ts';

type Basis = Finding['basis'];

const MARKS = ['<!-- results: start -->', '<!-- results: end -->'] as const;

/** Errors that the reader would see. Where hints are left out, only the main findings count. */
const seen = ({ weak }: CheckSummary, kind: CheckSummary['errors'][number]): number => (weak === 'off' ? kind.strong : kind.caught);

function caughtOf(summary: CheckSummary | undefined, errors?: readonly string[]): string {
  if (!summary) return 'not offered';
  const kinds = summary.errors.filter(({ error }) => !errors || errors.includes(error));
  return share(kinds.reduce((sum, kind) => sum + seen(summary, kind), 0), kinds.reduce((sum, { planted }) => sum + planted, 0));
}

/**
 * '0.4 (0.1)': the findings that the page shows, then the main ones among
 * them. Where the hints of a check are left out, the page shows its strong
 * findings only, and the hints that it does not show follow apart.
 */
function needless(summary: CheckSummary | undefined): string {
  if (!summary) return '–';
  const { flags, sentences } = summary;
  const [all, strong] = [perLetter(flags.flags, sentences), perLetter(flags.strongFlags, sentences)];
  if (summary.weak === 'off') return `${strong.toFixed(1)} (${strong.toFixed(1)}), ${(all - strong).toFixed(1)} more left out`;
  return `${all.toFixed(1)} (${strong.toFixed(1)})`;
}

const SHOWN: Record<Display, string> = { main: 'main', hint: 'hint', off: 'left out' };

const shown = (summary: CheckSummary | undefined): string =>
  summary ? `${SHOWN[summary.strong]}${summary.weak === 'off' ? ', hints left out' : ''}` : '–';

const languageName = (lang: LangCode): string => BENCH_LANGUAGES.find((language) => language.lang === lang)?.name ?? lang;

// The results ---------------------------------------------------------------------------

const engine = engineChecksum();
const results = BENCH_LANGUAGES.flatMap(({ lang }) => LAYERS.flatMap((layer) => savedResult('final', lang, layer) ?? []));
const rewrites = savedResult('final', 'en', 'rules');
const heavierRead = savedResult('final', 'en-heavier' as LangCode, 'rules');
const confirmation = CONFIRMATION_LANGUAGES.flatMap((lang) => LAYERS.flatMap((layer) => savedResult('confirmation', lang, layer) ?? []));
const letterResults = LETTER_LANGUAGES.flatMap((lang) =>
  LAYERS.flatMap((layer) => (existsSync(letterPath(lang, layer)) ? [JSON.parse(readFileSync(letterPath(lang, layer), 'utf8')) as LetterResult] : [])),
);
const stale = [...results, ...confirmation, ...letterResults, ...(rewrites ? [rewrites] : []), ...(heavierRead ? [heavierRead] : [])].filter(
  (result) => result.engine !== engine,
);
if (stale.length > 0) {
  throw new Error(`These results belong to other rules than the present ones: ${stale.map(({ lang, layer }) => `${lang} ${layer}`).join(', ')}`);
}
if (!rewrites || !heavierRead) throw new Error('A set of rewrites has no result yet. Run node bench/rewrite-run.ts --split final, with and without --heavier, first.');
// Findings that nobody has judged yet count as needless until they are judged.
const open = findingsWithoutJudgement();
if (open.length > 0) console.warn(`${open.length} findings on unaltered rewrites have no judgement yet and count as needless. See bench/judgements.ts.`);

/** The letters in the form of the other results, with their correct texts as one collection. The summaries do not read the split. */
const letterAsResult = ({ lang, layer, date, engine: rules, most, checks, intact, errors }: LetterResult): LanguageResult => ({
  lang, layer, split: 'final', date, engine: rules, most, checks, intact: [{ corpus: 'letters', ...intact }], pairs: { pairs: 0, right: 0 }, errors,
});

const needlessInRewrites: LanguageResult = { ...rewrites, intact: [{ corpus: 'GOV.UK', ...countNeedless() }] };
const needlessInHeavier: LanguageResult = { ...heavierRead, lang: 'en', intact: [{ corpus: 'GOV.UK', ...countNeedless('rewrites-plain.json') }] };

const labelled = (summaries: CheckSummary[], corpus: string, use: Use): CheckSummary[] => summaries.map((summary) => ({ ...summary, corpus, use }));
const summariesOf = (list: readonly LanguageResult[], mode: 'translation' | 'rewrite', corpus: string, use: Use, counted: Counted = {}): CheckSummary[] =>
  labelled(list.flatMap((result) => summarise(result, mode, counted)), corpus, use);

const SOURCES_READ = [
  { list: results, mode: 'translation', corpus: CORPORA.final, use: 'second use' },
  { list: [needlessInRewrites], mode: 'rewrite', corpus: CORPORA.light, use: 'second use' },
  { list: confirmation, mode: 'translation', corpus: CORPORA.wmt, use: 'untouched' },
  { list: letterResults.map(letterAsResult), mode: 'translation', corpus: CORPORA.letters, use: 'untouched' },
  { list: [needlessInHeavier], mode: 'rewrite', corpus: CORPORA.heavier, use: 'untouched' },
] as const;

const raw = SOURCES_READ.flatMap(({ list, mode, corpus, use }) => summariesOf(list, mode, corpus, use));
const decisions = decide(raw);
const keyOf = ({ mode, lang, check, basis }: CheckSummary): string => [mode, lang, check, basis].join('|');
/** Every summary with the display that the release rule gave its check, so that the tables count what the page shows. */
const decided = (summary: CheckSummary): CheckSummary => ({ ...summary, ...decisions.get(keyOf(summary))! });
const all = raw.map(decided);
const from = (corpus: string): CheckSummary[] => all.filter((summary) => summary.corpus === corpus);
const translated = from(CORPORA.final);
const rewritten = from(CORPORA.light);

// The tables ----------------------------------------------------------------------------

const finder = (list: readonly CheckSummary[]) => (lang: LangCode, check: CheckId, basis: Basis = 'rules'): CheckSummary | undefined =>
  list.find((summary) => summary.lang === lang && summary.check === check && summary.basis === basis);

const languagesIn = (list: readonly CheckSummary[]): { lang: LangCode; name: string }[] =>
  BENCH_LANGUAGES.filter(({ lang }) => list.some((summary) => summary.lang === lang && summary.check === 'number'));

function figuresTable(list: readonly CheckSummary[]): string {
  const of = finder(list);
  return table(
    ['Language', 'Numbers caught', 'Needless flags', 'Shown as', 'Dates caught', 'Needless flags', 'Times caught', 'Links and emails caught'],
    languagesIn(list).map(({ lang, name }) => [
      name,
      caughtOf(of(lang, 'number')), needless(of(lang, 'number')), shown(of(lang, 'number')),
      caughtOf(of(lang, 'date')), needless(of(lang, 'date')),
      caughtOf(of(lang, 'time')), caughtOf(of(lang, 'link')),
    ]),
  );
}

function negationTable(list: readonly CheckSummary[]): string {
  const of = finder(list);
  return table(
    ['Language', 'Removed, by word lists', 'Added, by word lists', 'Needless flags', 'Shown as', 'Removed, with English', 'Added, with English', 'Needless flags', 'Shown as'],
    languagesIn(list)
      .filter(({ lang }) => of(lang, 'negation') ?? of(lang, 'negation', 'back-translation'))
      .map(({ lang, name }) => [
        name,
        ...(['rules', 'back-translation'] as const).flatMap((basis) => {
          const summary = of(lang, 'negation', basis);
          return [caughtOf(summary, ['negation-removed']), caughtOf(summary, ['negation-added']), needless(summary), shown(summary)];
        }),
      ]),
  );
}

function passagesTable(list: readonly CheckSummary[]): string {
  const of = finder(list);
  return table(
    ['Language', 'Paragraph missing, without English', 'Paragraph missing, with English', 'Sentence missing, with English', 'Sentence added, with English', 'Needless flags, with English', 'Shown as'],
    languagesIn(list).map(({ lang, name }) => {
      const [layout, english] = [of(lang, 'passage'), of(lang, 'passage', 'back-translation')];
      return [
        name, caughtOf(layout, ['paragraph-dropped']), caughtOf(english, ['paragraph-dropped']), caughtOf(english, ['sentence-dropped']),
        caughtOf(english, ['sentence-added']), needless(english), shown(english),
      ];
    }),
  );
}

const ERROR_NAMES: Record<string, string> = {
  'unit-changed': 'unit or currency changed', 'limit-reversed': 'limit reversed', 'weekday-changed': 'weekday changed',
  'values-exchanged': 'two values exchanged between sentences',
  'digit-changed': 'one digit changed', 'digits-swapped': 'two digits swapped', 'factor-of-ten': 'ten times more or less',
  'number-replaced': 'number replaced', 'number-word-replaced': 'number in words replaced',
  'day-changed': 'day changed', 'month-changed': 'month changed', 'year-changed': 'year changed',
  'hour-changed': 'hour changed', 'minutes-changed': 'minutes changed', 'link-changed': 'web address changed', 'email-changed': 'email address changed',
  'negation-removed': 'negation removed', 'negation-added': 'negation added',
  'must-to-should': 'must to should', 'must-to-may': 'must to may', 'will-to-may': 'will to may',
  'sentence-dropped': 'sentence missing', 'paragraph-dropped': 'paragraph, heading or list item missing', 'sentence-added': 'sentence added',
  'greeting-dropped': 'greeting missing', 'sign-off-dropped': 'sign-off missing', 'job-title-dropped': 'job title missing',
  'table-row-dropped': 'row of a table missing', 'beside-greeting-dropped': 'sentence after the greeting missing',
  'beside-sign-off-dropped': 'sentence before the sign-off missing', 'beside-table-dropped': 'sentence beside a table missing',
};
const CHECK_NAMES: Record<CheckId, string> = {
  number: 'Numbers', date: 'Dates', time: 'Times', link: 'Links and emails', negation: 'Negation', obligation: 'Obligation', passage: 'Passages',
};
const LAYER_NAMES: Record<Basis, string> = { rules: 'without English', 'back-translation': 'with English' };

function rewriteTable(list: readonly CheckSummary[]): string {
  return table(
    ['Check', 'Error planted', 'Caught', 'Caught by a main finding', 'Needless flags of the check', 'Shown as'],
    list.flatMap((summary) =>
      summary.errors.map((kind, index) => [
        index === 0 ? CHECK_NAMES[summary.check] : '', ERROR_NAMES[kind.error] ?? kind.error,
        share(seen(summary, kind), kind.planted), percent(kind.strong, kind.planted),
        index === 0 ? needless(summary) : '', index === 0 ? shown(summary) : '',
      ]),
    ),
  );
}

/**
 * The same kinds of error over all languages, for an overview. It gives no
 * intervals, because every language has the same English sentences and the
 * errors are not independent.
 */
function byErrorTable(list: readonly CheckSummary[]): string {
  return table(
    ['Error planted', 'Languages', 'Errors tested', 'Caught', 'Caught by a main finding'],
    [...new Set(list.flatMap(({ basis, errors }) => errors.map(({ error }) => `${basis}/${error}`)))].map((name) => {
      const [basis, error] = name.split('/') as [Basis, string];
      const same = list.flatMap((summary) =>
        summary.basis === basis ? summary.errors.filter((kind) => kind.error === error).map((kind) => ({ ...kind, seen: seen(summary, kind) })) : [],
      );
      const total = (what: 'planted' | 'seen' | 'strong'): number => same.reduce((sum, kind) => sum + kind[what], 0);
      return [
        `${ERROR_NAMES[error] ?? error}${basis === 'back-translation' ? ', with English' : ''}`, String(same.length),
        String(total('planted')), percent(total('seen'), total('planted')), percent(total('strong'), total('planted')),
      ];
    }),
  );
}

/** How the release rule came out where untouched text decided it, beside what the final split alone would have given. */
function decisionTable(): string {
  const untouchedLanguages = [...new Set(all.filter(({ use, mode }) => use === 'untouched' && mode === 'translation').map(({ lang }) => lang))];
  const rows = untouchedLanguages.flatMap((lang) =>
    (['negation', 'passage'] as const).flatMap((check) =>
      (['rules', 'back-translation'] as const).flatMap((basis) => {
        const deciding = raw.filter((summary) => summary.lang === lang && summary.check === check && summary.basis === basis && summary.use === 'untouched');
        const before = raw.find((summary) => summary.lang === lang && summary.check === check && summary.basis === basis && summary.corpus === CORPORA.final);
        if (deciding.length === 0) return [];
        const sentences = deciding.reduce((sum, summary) => sum + summary.sentences, 0);
        const strong = deciding.reduce((sum, summary) => sum + summary.flags.strongFlags, 0);
        const weak = deciding.reduce((sum, summary) => sum + summary.flags.flags - summary.flags.strongFlags, 0);
        const now = decisions.get(keyOf(deciding[0]!))!;
        return [[
          languageName(lang), CHECK_NAMES[check], LAYER_NAMES[basis], sentences.toLocaleString('en-GB'),
          perLetter(strong, sentences).toFixed(2), perLetter(weak, sentences).toFixed(2), shown({ ...deciding[0]!, ...now }),
          before ? shown(before) : '–',
        ]];
      }),
    ),
  );
  return table(
    ['Language', 'Check', 'Layer', 'Untouched sentences', 'Main findings in 40 sentences', 'Hints in 40 sentences', 'Shown as now', 'Shown as on the final split alone'],
    rows,
  );
}

const intact = intactEntries(raw);

// The comparison of the two readings of the final split is written first, because a table below reads it.
await import('./second-use.ts');

/** The judge's verdicts on the findings on correct text, all languages together. */
function verdictTable(): string {
  const order: string[] = [CORPORA.wmt, CORPORA.letters, CORPORA.heavier, CORPORA.light];
  const judged = intact.filter((entry) => entry.verdicts).sort((a, b) => order.indexOf(a.corpus) - order.indexOf(b.corpus));
  const groups = new Map<string, IntactEntry[]>();
  for (const entry of judged) {
    const name = [entry.corpus, entry.basis, entry.check].join('|');
    groups.set(name, [...(groups.get(name) ?? []), entry]);
  }
  const cells = (entries: IntactEntry[], strength: 'strong' | 'weak'): string[] =>
    [...BLIND_VERDICTS, 'unjudged' as const].map((verdict) => String(entries.reduce((sum, entry) => sum + entry.verdicts![strength][verdict], 0)));
  return table(
    ['Texts', 'Layer', 'Check', 'Sentences', 'Strong findings in 40 sentences', 'Real', 'Harmless', 'False', 'Unsure', 'Not judged', 'Weak findings in 40 sentences', 'Real', 'Harmless', 'False', 'Unsure', 'Not judged'],
    [...groups.values()].flatMap((entries) => {
      const [first] = entries;
      const sentences = entries.reduce((sum, entry) => sum + entry.sentences, 0);
      const strong = entries.reduce((sum, entry) => sum + entry.findings.strong, 0);
      const weak = entries.reduce((sum, entry) => sum + entry.findings.all - entry.findings.strong, 0);
      if (strong + weak === 0) return [];
      return [[
        first!.corpus, first!.mode === 'rewrite' ? '–' : LAYER_NAMES[first!.basis], CHECK_NAMES[first!.check], sentences.toLocaleString('en-GB'),
        perLetter(strong, sentences).toFixed(2), ...cells(entries, 'strong'), perLetter(weak, sentences).toFixed(2), ...cells(entries, 'weak'),
      ]];
    }),
  );
}

function sampleTable(): string {
  const sample = finalSample();
  if (!sample) return 'No judgements yet.';
  return table(
    ['Check', 'Main findings judged', 'Real', 'Harmless', 'False', 'Unsure'],
    (Object.entries(sample.byCheck) as [CheckId, Record<string, number>][]).map(([check, counts]) => [
      CHECK_NAMES[check], String(BLIND_VERDICTS.reduce((sum, verdict) => sum + counts[verdict]!, 0)), ...BLIND_VERDICTS.map((verdict) => String(counts[verdict])),
    ]),
  );
}

/** The final split read twice, all languages together but Kurdish (Sorani), whose errors cannot be paired. */
function usesTable(): string {
  const rerun = JSON.parse(readFileSync(resolve(root, 'bench/data/rerun-0.2.0.json'), 'utf8')) as {
    translation: {
      lang: string; layer: Layer; check: CheckId;
      falseFlagsIn40: { first: { sentences: number; all: number; main: number } | null; second: { sentences: number; all: number; main: number } };
      first: { planted: number; caught: number } | null; second: { planted: number; caught: number };
      paired: { both?: number; firstOnly?: number; secondOnly?: number; neither?: number };
    }[];
  };
  const groups = new Map<string, typeof rerun.translation>();
  // Both readings count list labels here, as 0.1.0 did, so that the pairs add up to the errors.
  for (const entry of rerun.translation.filter(({ lang, first }) => lang !== 'ckb' && first)) {
    const name = `${entry.layer}|${entry.check}`;
    groups.set(name, [...(groups.get(name) ?? []), entry]);
  }
  return table(
    ['Check', 'Layer', 'Languages', 'Caught, first use (0.1.0)', 'Caught, second use (0.2.0)', 'Caught by both', 'By 0.1.0 alone', 'By 0.2.0 alone', 'By neither', 'Needless flags, first use', 'Needless flags, second use'],
    [...groups.values()].map((entries) => {
      const sum = (pick: (entry: (typeof entries)[number]) => number): number => entries.reduce((total, entry) => total + pick(entry), 0);
      const sentences = sum((entry) => entry.falseFlagsIn40.second.sentences);
      const flags = (when: 'first' | 'second', what: 'all' | 'main'): string =>
        (sum((entry) => ((entry.falseFlagsIn40[when]?.[what] ?? 0) * entry.falseFlagsIn40.second.sentences) / 40) * 40 / sentences).toFixed(1);
      return [
        CHECK_NAMES[entries[0]!.check], LAYER_NAMES[entries[0]!.layer], String(entries.length),
        share(sum((entry) => entry.first!.caught), sum((entry) => entry.first!.planted)),
        share(sum((entry) => entry.second.caught), sum((entry) => entry.second.planted)),
        ...(['both', 'firstOnly', 'secondOnly', 'neither'] as const).map((outcome) => String(sum((entry) => entry.paired[outcome] ?? 0))),
        `${flags('first', 'all')} (${flags('first', 'main')})`, `${flags('second', 'all')} (${flags('second', 'main')})`,
      ];
    }),
  );
}

/** Errors that fell in a list label such as '(4)' or '4.', which the rules pass over on purpose. */
function labelTable(list: readonly CheckSummary[], read: readonly LanguageResult[], corpus: string, use: Use): string {
  const withLabels = summariesOf(read, 'translation', corpus, use, { labels: true }).map(decided);
  const rows = withLabels.flatMap((summary) => {
    const without = list.find(({ lang, check, basis }) => lang === summary.lang && check === summary.check && basis === summary.basis)!;
    const inLabels = summary.planted - without.planted;
    if (inLabels === 0) return [];
    const caught = (one: CheckSummary): number => one.errors.reduce((sum, kind) => sum + seen(one, kind), 0);
    return [[
      languageName(summary.lang), CHECK_NAMES[summary.check], LAYER_NAMES[summary.basis], String(inLabels), String(caught(summary) - caught(without)),
      share(caught(without), without.planted), share(caught(summary), summary.planted),
    ]];
  });
  return rows.length === 0
    ? 'No planted error fell in a list label.'
    : table(['Language', 'Check', 'Layer', 'Errors in list labels', 'Caught', 'Caught, labels left out', 'Caught, labels counted'], rows);
}

/** The kinds of error planted since 0.2.0, on the rules alone and with list labels left out. */
const sinceKinds = ERROR_KINDS.filter(({ since }) => since !== undefined).map(({ id }) => id);
function sinceTable(read: readonly LanguageResult[], corpus: string, use: Use): string {
  const since = summariesOf(read, 'translation', corpus, use, { kinds: 'since' }).map(decided).filter(({ planted }) => planted > 0);
  return table(
    ['Language', ...sinceKinds.map((error) => ERROR_NAMES[error]!)],
    BENCH_LANGUAGES.flatMap(({ lang, name }) => {
      const mine = since.filter((summary) => summary.lang === lang && summary.basis === 'rules');
      if (mine.length === 0) return [];
      return [[name, ...sinceKinds.map((error) => {
        const found = mine.flatMap((summary) => summary.errors.filter((kind) => kind.error === error).map((kind) => ({ ...kind, seen: seen(summary, kind) })));
        return found.length === 0 ? 'not planted' : share(found.reduce((sum, kind) => sum + kind.seen, 0), found.reduce((sum, kind) => sum + kind.planted, 0));
      })]];
    }),
  );
}

function sinceRewriteTable(read: LanguageResult): string {
  const since = summarise(read, 'rewrite', { kinds: 'since' }).filter(({ planted }) => planted > 0);
  return table(
    ['Error planted', 'Caught', 'Caught by a main finding'],
    since.flatMap((summary) => summary.errors.map((kind) => [ERROR_NAMES[kind.error]!, share(seen(summary, kind), kind.planted), percent(kind.strong, kind.planted)])),
  );
}

/** Passages left out of the parts that letters have and articles lack, all six languages together. */
function letterPartsTable(): string {
  const parts = ['greeting', 'sign-off', 'job-title', 'table-row', 'beside-greeting', 'beside-sign-off', 'beside-table'].map((part) => `${part}-dropped`);
  return table(
    ['Passage left out', 'Caught without English', 'Caught by a main finding', 'Caught with English', 'Caught by a main finding'],
    parts.map((error) => {
      const count = (layer: Layer): { planted: number; caught: number; strong: number } => {
        const same = letterResults.filter((result) => result.layer === layer).flatMap((result) => result.errors.filter((one) => one.error === error));
        return {
          planted: same.reduce((sum, one) => sum + one.planted, 0),
          caught: same.reduce((sum, one) => sum + one.caught, 0),
          strong: same.reduce((sum, one) => sum + one.strong, 0),
        };
      };
      const [rules, english] = [count('rules'), count('back-translation')];
      return [
        ERROR_NAMES[error]!, share(rules.caught, rules.planted), rules.planted ? percent(rules.strong, rules.planted) : '–',
        share(english.caught, english.planted), english.planted ? percent(english.strong, english.planted) : '–',
      ];
    }),
  );
}

const verdicts = savedJudgements();
const olderVerdictTable = table(
  ['Check', 'Findings', 'Real change of meaning', 'Harmless change', 'False flag'],
  (Object.keys(CHECK_NAMES) as CheckId[]).flatMap((check) => {
    const same = verdicts.filter((judgement) => judgement.check === check);
    const count = (verdict: string): string => String(same.filter((judgement) => judgement.verdict === verdict).length);
    return same.length === 0 ? [] : [[CHECK_NAMES[check], String(same.length), count('real-change'), count('harmless'), count('false-flag')]];
  }),
);

function chatbotTable(): string {
  const { results: answers } = chatbotComparison() as { results: { by: string; caught: number; intactFlagged: number; otherPlaces: number; note?: string }[] };
  return table(
    ['Checked by', 'Planted errors pointed to, of 40', 'Untouched pairs with something pointed to, of 20', 'Other places pointed to', 'Use of the pairs'],
    answers.map(({ by, caught, intactFlagged, otherPlaces, note }) => [by, String(caught), String(intactFlagged), String(otherPlaces), note ?? 'blind']),
  );
}

// Writing -------------------------------------------------------------------------------

const generated = [...results, ...confirmation].map(({ date }) => date).sort().at(-1)!;
const save = (path: string, text: string): void => writeFileSync(resolve(root, path), text);
const evidence = {
  ...buildEvidence(raw, generated),
  sources: [...sourcesOf(raw), ...realSources()],
  judge: judgeOf(),
  intact,
  finalSample: finalSample(),
  chatbotComparison: chatbotComparison(),
  firstUse: firstUse(),
  leaflets: leafletEvidence(),
  annotations: annotationEvidence(),
  corpusErrors: corpusErrors(),
};
// One row to a line keeps the file small and lets changes be read.
save('public/evidence.json', `${JSON.stringify(evidence).replaceAll('},{', '},\n{')}\n`);
save('bench/data/results.json', `${JSON.stringify({ generated, engine, awaitingJudgement: open.length, results: [...results, rewrites] }, null, 1)}\n`);

const wmt = from(CORPORA.wmt);
const letters = from(CORPORA.letters);
const heavier = from(CORPORA.heavier);
const sections = [
  ['### Untouched: WMT24++, figures, dates and addresses', figuresTable(wmt)],
  ['### Untouched: WMT24++, negation', negationTable(wmt)],
  ['### Untouched: WMT24++, missing and added passages', passagesTable(wmt)],
  ['### Untouched: invented letters, figures, dates and addresses', figuresTable(letters)],
  ['### Untouched: invented letters, negation', negationTable(letters)],
  ['### Untouched: invented letters, missing and added passages', passagesTable(letters)],
  ['### Untouched: invented letters, parts of a letter left out', letterPartsTable()],
  ['### Untouched: heavier rewrites', rewriteTable(heavier)],
  ...realSections(),
  ['### The release rule on untouched text', decisionTable()],
  ['### Findings on correct text, with the verdicts of the blind judge', verdictTable()],
  ['### Main findings on the final split, a sample with the verdicts of the blind judge', sampleTable()],
  ['### Final split, second use: figures, dates and addresses', figuresTable(translated)],
  ['### Final split, second use: negation', negationTable(translated)],
  ['### Final split, second use: missing and added passages', passagesTable(translated)],
  ['### Final split, second use: each kind of error, all languages together', byErrorTable(translated)],
  ['### Final split, second use: light rewrites', rewriteTable(rewritten)],
  ['### Final split, first and second use side by side', usesTable()],
  ['### Light rewrites, findings on unaltered text as judged for 0.1.0', olderVerdictTable],
  ['### Errors in list labels, final split', labelTable(translated, results, CORPORA.final, 'second use')],
  ['### Errors in list labels, WMT24++', labelTable(wmt, confirmation, CORPORA.wmt, 'untouched')],
  ['### Kinds of error planted since 0.2.0, final split', sinceTable(results, CORPORA.final, 'second use')],
  ['### Kinds of error planted since 0.2.0, WMT24++', sinceTable(confirmation, CORPORA.wmt, 'untouched')],
  ['### Kinds of error planted since 0.2.0, invented letters', sinceTable(letterResults.map(letterAsResult), CORPORA.letters, 'untouched')],
  ['### Kinds of error planted since 0.2.0, light rewrites', sinceRewriteTable(needlessInRewrites)],
  ['### Kinds of error planted since 0.2.0, heavier rewrites', sinceRewriteTable(needlessInHeavier)],
  ['### Beside a general chatbot', chatbotTable()],
].map(([title, body]) => `${title}\n\n${body}`);
const page = readFileSync(resolve(root, 'docs/EVIDENCE.md'), 'utf8').replaceAll('\r\n', '\n');
const [start, end] = MARKS.map((mark) => page.indexOf(mark)) as [number, number];
if (start < 0 || end < start) throw new Error(`docs/EVIDENCE.md needs the lines '${MARKS[0]}' and '${MARKS[1]}'`);
save('docs/EVIDENCE.md', `${page.slice(0, start + MARKS[0].length)}\n\n${sections.join('\n\n')}\n\n${page.slice(end)}`);
console.log(`${languagesIn(translated).length} languages, ${raw.length} checks, ${raw.reduce((sum, { planted }) => sum + planted, 0)} planted errors`);
await import('./more-report.ts');
