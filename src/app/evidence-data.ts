/**
 * Reads the published test results and works out what the page shows of them.
 * The file may be missing, or may lack a language, so every answer can be
 * 'unknown', and the page then says so.
 */

import type { CheckId, Display, Evidence, EvidenceRow, Finding, LangCode, Mode } from '../engine/types.ts';

const EVIDENCE_FILE = 'evidence.json';

/** Below this number of planted errors a figure is labelled as a small test. */
export const SMALL_TEST = 100;

/**
 * How often the texts behind a figure had been read: once, after the rules
 * were fixed ('untouched'); a second time, after rules had been changed with
 * the first reading in view ('second use'); or with an earlier version.
 */
export type Use = 'untouched' | 'second use' | 'first use';
const USES: readonly Use[] = ['untouched', 'second use', 'first use'];

/** A row with the use of its texts, which files before version 0.2.0 do not state. */
export type TestRow = EvidenceRow & { use?: Use | undefined };

/** What the judge said of findings on text without a planted error. */
export interface Verdicts {
  real: number;
  harmless: number;
  false: number;
  unsure: number;
  /** Findings that could not be matched to a judgement. */
  unjudged: number;
}

/** Findings on text without a planted error, for one language, check, layer and set of texts. */
export interface IntactEntry {
  mode: Mode;
  lang: LangCode;
  check: CheckId;
  basis: Finding['basis'];
  corpus: string;
  use?: Use | undefined;
  sentences: number;
  findings: { all: number; strong: number };
  /** Present where every finding was judged. */
  verdicts?: { strong: Verdicts; weak: Verdicts } | undefined;
}

/** Who judged the findings on correct text. */
export interface Judge {
  by: string;
  date: string;
}

/** How one system did on pairs of texts that it was shown without being told which had an error. */
interface BlindResult {
  by: string;
  /** Planted errors that it pointed to. */
  caught: number;
  /** Pairs without a planted error in which it pointed to something. */
  intactFlagged: number;
  /** Places that it pointed to apart from the planted errors. */
  otherPlaces: number;
  /** Such as 'second use', where the pairs had been seen before. */
  note?: string | undefined;
}

export interface ChatbotComparison {
  date: string;
  /** How the chatbot was asked. */
  by: string;
  pairs: number;
  withError: number;
  intact: number;
  results: BlindResult[];
}

export interface TestResults extends Evidence {
  rows: TestRow[];
  chatbotComparison?: ChatbotComparison | undefined;
  intact?: IntactEntry[] | undefined;
  judge?: Judge | undefined;
}

export interface Interval {
  low: number;
  high: number;
}

/** 95% Wilson score interval of a share, which behaves well near 0 and 1. */
export function wilson(hits: number, tested: number): Interval {
  if (tested === 0) return { low: 0, high: 1 };
  const z = 1.959964;
  const share = hits / tested;
  const base = 1 + (z * z) / tested;
  const centre = (share + (z * z) / (2 * tested)) / base;
  const reach = (z / base) * Math.sqrt((share * (1 - share)) / tested + (z * z) / (4 * tested * tested));
  return { low: Math.max(0, centre - reach), high: Math.min(1, centre + reach) };
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const isUse = (value: unknown): value is Use | undefined => value === undefined || USES.includes(value as Use);

function isRow(value: unknown): value is TestRow {
  const row = value as TestRow | null;
  return (
    typeof row === 'object' && row !== null && isUse(row.use) &&
    [row.mode, row.lang, row.check, row.basis, row.error].every(isText) &&
    [row.planted, row.caught, row.caughtStrong, row.intactSentences, row.intactFlagged].every(isCount) &&
    row.caughtStrong <= row.caught && row.caught <= row.planted &&
    [row.falseFlagsInDocuments, row.falseFlagsInDocumentsStrong].every((count) => count === undefined || isCount(count))
  );
}

/** The comparison, or nothing when a part of it is missing, since half a comparison misleads. */
function readComparison(value: unknown): ChatbotComparison | undefined {
  const found = value as ChatbotComparison | null | undefined;
  if (typeof found !== 'object' || found === null || !Array.isArray(found.results) || found.results.length < 2) return undefined;
  const whole =
    isText(found.date) &&
    [found.pairs, found.withError, found.intact].every(isCount) &&
    found.results.every(
      (result) =>
        isText(result?.by) && [result.caught, result.intactFlagged, result.otherPlaces].every(isCount) &&
        (result.note === undefined || isText(result.note)),
    );
  return whole ? { ...found, by: isText(found.by) ? found.by : '' } : undefined;
}

const VERDICTS = ['real', 'harmless', 'false', 'unsure', 'unjudged'] as const;

const isVerdicts = (value: unknown): value is Verdicts =>
  typeof value === 'object' && value !== null && VERDICTS.every((verdict) => isCount((value as Verdicts)[verdict]));

function isIntact(value: unknown): value is IntactEntry {
  const entry = value as IntactEntry | null;
  return (
    typeof entry === 'object' && entry !== null && isUse(entry.use) &&
    [entry.mode, entry.lang, entry.check, entry.basis, entry.corpus].every(isText) &&
    [entry.sentences, entry.findings?.all, entry.findings?.strong].every(isCount) &&
    (entry.verdicts === undefined || (isVerdicts(entry.verdicts.strong) && isVerdicts(entry.verdicts.weak)))
  );
}

function readJudge(value: unknown): Judge | undefined {
  const judge = value as Judge | null | undefined;
  return typeof judge === 'object' && judge !== null && isText(judge.by) && isText(judge.date) ? { by: judge.by, date: judge.date } : undefined;
}

interface ReadEvidence {
  evidence: TestResults;
  /** Rows that could not be read and were left out. */
  dropped: number;
}

/** Keeps what can be used of a file, so that one faulty row does not hide the rest. */
export function parseEvidence(value: unknown): ReadEvidence | undefined {
  const found = value as Partial<TestResults> | null;
  if (typeof found !== 'object' || found === null || !Array.isArray(found.rows)) return undefined;
  const rows = found.rows.filter(isRow);
  const languages = (Array.isArray(found.languages) ? found.languages : [])
    .filter((entry) => isText(entry?.lang))
    .map((entry) => ({ ...entry, display: entry.display ?? {}, weakDisplay: entry.weakDisplay ?? {} }));
  const evidence: TestResults = {
    generated: isText(found.generated) ? found.generated : '',
    engineVersion: isText(found.engineVersion) ? found.engineVersion : '',
    releaseRule: { main: 1, hint: 3, sentences: 40, ...found.releaseRule },
    languages,
    rows,
    chatbotComparison: readComparison(found.chatbotComparison),
    intact: Array.isArray(found.intact) ? found.intact.filter(isIntact) : undefined,
    judge: readJudge(found.judge),
  };
  return { evidence, dropped: found.rows.length - rows.length };
}

let loading: Promise<ReadEvidence | undefined> | undefined;

/** The results, or undefined when the file is missing or cannot be read. */
export function loadEvidence(): Promise<ReadEvidence | undefined> {
  loading ??= fetch(new URL(EVIDENCE_FILE, document.baseURI))
    .then((response) => (response.ok ? response.json() : undefined))
    .then(parseEvidence)
    .catch(() => undefined);
  return loading;
}

/**
 * How the release rule lets a finding appear. Undefined when its check was not
 * tested in this language. Weak findings can be left out while strong ones stay.
 */
export function displayOf(
  evidence: TestResults | undefined,
  lang: LangCode,
  { check, basis, strength }: Pick<Finding, 'check' | 'basis'> & Partial<Pick<Finding, 'strength'>>,
): Display | undefined {
  const status = evidence?.languages.find((entry) => entry.lang === lang);
  if (!status) return undefined;
  // Without names of months, a date is compared and tested as the figures in it.
  const tested = check === 'date' && !status.display.date ? 'number' : check;
  const weakOff = strength === 'weak' && status.weakDisplay[tested]?.[basis] === 'off';
  return weakOff ? 'off' : status.display[tested]?.[basis];
}

export interface Tally {
  planted: number;
  /** Flagged at all, as a main finding or as a hint. */
  caught: number;
  /** Flagged as a main finding. */
  caughtMain: number;
  /** False flags in as many sentences as the release rule counts, of any kind and among the main findings. */
  falseFlags: number | undefined;
  falseMain: number | undefined;
}

const intactKey = (row: EvidenceRow): string => [row.corpus, row.intactSentences, row.intactFlagged].join();

const total = (rows: EvidenceRow[], pick: (row: EvidenceRow) => number): number => rows.reduce((sum, row) => sum + pick(row), 0);

/**
 * Adds up rows of one language and check. Each kind of planted error repeats
 * the count of untouched sentences that the same check flagged, so that count
 * enters once for each corpus.
 */
export function tally(rows: EvidenceRow[], evidence: TestResults): Tally {
  // Where the whole check gives hints only, its strong findings are hints too.
  const ifMain = (row: EvidenceRow, count: number): number => ((displayOf(evidence, row.lang, row) ?? 'main') === 'main' ? count : 0);
  const once = [...new Map(rows.map((row) => [intactKey(row), row])).values()];
  const intact = total(once, (row) => row.intactSentences);
  const rate = (flags: number): number | undefined => (intact === 0 ? undefined : (flags / intact) * evidence.releaseRule.sentences);
  const known = once.every((row) => row.falseFlagsInDocumentsStrong !== undefined);
  return {
    planted: total(rows, (row) => row.planted),
    caught: total(rows, (row) => row.caught),
    caughtMain: total(rows, (row) => ifMain(row, row.caughtStrong)),
    falseFlags: rate(total(once, (row) => row.falseFlagsInDocuments ?? row.intactFlagged)),
    falseMain: known ? rate(total(once, (row) => ifMain(row, row.falseFlagsInDocumentsStrong ?? 0))) : undefined,
  };
}

type Wanted = { mode: Mode; lang: LangCode; check: CheckId; basis: Finding['basis'] };

const isWanted = (wanted: Wanted) => (item: Wanted): boolean =>
  item.mode === wanted.mode && item.lang === wanted.lang && item.check === wanted.check && item.basis === wanted.basis;

/** Where a check was tested on untouched text, those figures stand for it, and texts that had been read before stay aside. */
function preferUntouched<Item extends { use?: Use | undefined }>(items: Item[]): Item[] {
  const untouched = items.filter(({ use }) => use === 'untouched');
  return untouched.length > 0 ? untouched : items;
}

export const rowsFor = (evidence: TestResults, wanted: Wanted): TestRow[] => preferUntouched(evidence.rows.filter(isWanted(wanted)));

export const intactFor = (evidence: TestResults, wanted: Wanted): IntactEntry[] =>
  preferUntouched((evidence.intact ?? []).filter(isWanted(wanted)));

/**
 * The verdicts on the main findings of some checks, which are their strong
 * findings where the check is shown as main. Undefined unless every such
 * finding was judged.
 */
export function judgedMain(entries: IntactEntry[], evidence: TestResults): Verdicts | undefined {
  if (entries.length === 0 || entries.some(({ verdicts }) => !verdicts)) return undefined;
  const sum: Verdicts = { real: 0, harmless: 0, false: 0, unsure: 0, unjudged: 0 };
  for (const entry of entries) {
    if (displayOf(evidence, entry.lang, entry) !== 'main') continue;
    for (const verdict of VERDICTS) sum[verdict] += entry.verdicts!.strong[verdict];
  }
  return sum;
}

const SMALL_DENOMINATOR = 6;

/**
 * 1 in 47 claims more than a test can show, so large denominators become
 * round. They are rounded down, which never makes an error look rarer than it
 * was. The small addition keeps 1 / 0.1 at 10.
 */
const roundish = (of: number): number => {
  const step = of < 10 ? 1 : of <= 50 ? 5 : 10;
  return Math.floor((of + 1e-9) / step) * step;
};

/**
 * A share as people say it, such as 1 in 4. The nearest simple fraction is
 * taken up to sixths, and '1 in N' below that.
 */
export function plainShare(share: number): { part: number; of: number } {
  if (share < 1 / SMALL_DENOMINATOR) return { part: 1, of: roundish(1 / share) };
  let best = { part: 1, of: 2 };
  for (let of = 2; of <= SMALL_DENOMINATOR; of += 1) {
    for (let part = 1; part < of; part += 1) {
      const closer = Math.abs(part / of - share) < Math.abs(best.part / best.of - share) - 1e-9;
      if (closer) best = { part, of };
    }
  }
  return best;
}

/** An interval in whole per cent, rounded outwards as in docs/EVIDENCE.md, so that it never looks narrower than it is. */
export function wholeInterval({ low, high }: Interval): Interval {
  return { low: Math.floor(100 * low), high: Math.ceil(100 * high) };
}
