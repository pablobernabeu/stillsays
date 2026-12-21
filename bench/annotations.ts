/**
 * The findings of the checks set beside the errors that professional
 * annotators marked under MQM in machine and human translations
 * (bench/annotation-data.ts). Version 0.2.0 of the checks was frozen on
 * 17 December 2026, and these annotations were first read on 19 December, so
 * the figures are untouched results.
 *
 * Two things are measured:
 *
 *  (a) of the findings, how many fall on a stretch of text that the
 *      annotators marked as an accuracy error, and of which severity;
 *  (b) of the major accuracy errors that involve a number, a date, a negation
 *      or an omission, how many a finding points to.
 *
 * Each annotated segment becomes one paragraph, and the segments of one
 * document and one system become one document on each side, as a user would
 * paste them. The checks are not told which segments belong together, and no
 * English version is used, so the passage check works from the layout alone.
 * A finding counts as a main finding or a hint as the page would show it under
 * the release rule of public/evidence.json.
 *
 * The same run sets the blind judge's verdicts on Spanish findings on WMT24++
 * (bench/data/judgements-0.2.0.json) beside the annotators' marks, for the
 * findings whose sentence both read.
 *
 * Only counts are written, to bench/data/results-annotations.json. The
 * releases are fetched into .cache/corpora at run time; the run takes under a
 * minute and about 300 MB of memory.
 *
 *   node --max-old-space-size=500 bench/annotations.ts
 */

import { compare, ENGINE_VERSION } from '../src/engine/index.ts';
import type { Block, CheckId, Comparison, Finding, LangCode, Segment, Span } from '../src/engine/types.ts';
import { resolve } from 'node:path';
import { root } from '../scripts/models.ts';
import pinned from './data/corpora.json' with { type: 'json' };
import {
  bioItems, bioMqmFiles, figureDiffers, involvesNegation, involvesNumberOrDate, LONGEST_TYPED_SPAN, MAJOR, overlaps,
  raisedDotPieces, sourceIssue, wmtItems, wmtMqmFile, type AnnotatedItem, type BioPreparation, type MarkedError, type WmtPreparation,
} from './annotation-data.ts';
import { BLIND_VERDICTS, blindFile, type ShownGroup } from './blind-judgements.ts';
import { wmtSegments, type WmtSegment } from './corpora.ts';
import { pageDisplay, shownGroups } from './leaflet-run.ts';
import { engineChecksum, saveJson } from './results.ts';

export const ANNOTATIONS_FILE = resolve(root, 'bench/data/results-annotations.json');

type Outcome =
  | 'accuracy-major' | 'accuracy-minor' | 'accuracy-neutral' | 'other-category'
  | 'accuracy-elsewhere-in-segment' | 'other-error-elsewhere-in-segment' | 'no-error-in-segment';

const OUTCOMES: readonly Outcome[] = [
  'accuracy-major', 'accuracy-minor', 'accuracy-neutral', 'other-category', 'accuracy-elsewhere-in-segment', 'other-error-elsewhere-in-segment', 'no-error-in-segment',
];

interface FindingRecord {
  dataset: string;
  lang: LangCode;
  system: string;
  human: boolean;
  domain: string;
  check: CheckId;
  change: Finding['change'];
  shownAs: ShownGroup;
  originalValue?: string;
  otherValue?: string;
  outcome: Outcome;
  /** The finding counts as on an error only because it has nothing on the translation side and an omission is marked in the segment. */
  onlyBySegmentOmission: boolean;
  /** A figure of the finding is the number inside a character reference such as '&#39;'. */
  entityArtefact: boolean;
  originalSentence: string;
}

interface ErrorRecord {
  dataset: string;
  lang: LangCode;
  system: string;
  human: boolean;
  placed: MarkedError['placed'];
  numberOrDate: boolean;
  figureDiffers: boolean;
  negation: boolean;
  omission: boolean;
  passageCheckRan: boolean;
  /** A finding on the marked words, or for an omission a finding in the segment that reports something missing. */
  strict: boolean;
  /** As strict, from the check that matches the kind of error. */
  matchingCheck: boolean;
  /** Any finding in the segment. */
  inSegment: boolean;
  /** As strict, from a finding that the page would show. */
  shownStrict: boolean;
}

interface Placed {
  block: number;
  start: number;
  end: number;
}

/** Where each sentence starts in its paragraph. Sentences are trimmed slices of it. */
function offsets(segments: readonly Segment[], blocks: readonly Block[]): number[] {
  const cursor = new Map<number, number>();
  return segments.map((segment) => {
    const paragraph = blocks[segment.block]!.text;
    let at = paragraph.indexOf(segment.text, cursor.get(segment.block) ?? 0);
    if (at < 0) at = paragraph.indexOf(segment.text);
    if (at < 0) throw new Error(`A sentence was not found in its paragraph: ${segment.text.slice(0, 60)}`);
    cursor.set(segment.block, at + segment.text.length);
    return at;
  });
}

function documentsOf(items: readonly AnnotatedItem[]): AnnotatedItem[][] {
  const groups = new Map<string, AnnotatedItem[]>();
  for (const item of items) {
    const id = [item.dataset, item.lang, item.system, item.doc].join('\t');
    groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  return [...groups.values()].map((group) => group.sort((a, b) => a.order - b.order));
}

const NUMERIC_CHECKS: readonly CheckId[] = ['number', 'date', 'time', 'link'];

interface Measured {
  documents: number;
  passageCheckRanIn: number;
  failures: string[];
  findings: FindingRecord[];
  errors: ErrorRecord[];
}

/** Reads every document with the checks and records where each finding falls and which major accuracy errors a finding points to. */
export function measure(items: readonly AnnotatedItem[]): Measured {
  const findings: FindingRecord[] = [];
  const errors: ErrorRecord[] = [];
  const failures: string[] = [];
  const displays = new Map<LangCode, ReturnType<typeof pageDisplay>>();
  let documents = 0;
  let passageCheckRanIn = 0;

  for (const doc of documentsOf(items)) {
    const first = doc[0]!;
    const originalBlocks: Block[] = doc.map((item) => ({ kind: 'paragraph', text: item.source }));
    const otherBlocks: Block[] = doc.map((item) => ({ kind: 'paragraph', text: item.target }));
    let comparison: Comparison;
    try {
      comparison = compare({ lang: 'en', blocks: originalBlocks }, { lang: first.lang, blocks: otherBlocks }, { mode: 'translation' });
    } catch (error) {
      failures.push(`${first.dataset} ${first.lang} ${first.system} ${first.doc}: ${(error as Error).message}`);
      continue;
    }
    documents += 1;
    const passageCheckRan = comparison.checks.some(({ check, ran }) => check === 'passage' && ran);
    if (passageCheckRan) passageCheckRanIn += 1;
    if (!displays.has(first.lang)) displays.set(first.lang, pageDisplay(first.lang));
    // Each finding is placed in a group by the code of the page, as for the leaflets, without an English version.
    const groups = shownGroups(comparison, displays.get(first.lang)!);

    const originalAt = offsets(comparison.original, originalBlocks);
    const otherAt = offsets(comparison.other, otherBlocks);
    const placeOn = (side: 'original' | 'other', span: Span): Placed => {
      const segment = comparison[side][span.segment]!;
      const at = (side === 'original' ? originalAt : otherAt)[span.segment]!;
      return { block: segment.block, start: at + span.start, end: at + span.end };
    };
    const placed = comparison.findings.map((finding, index) => {
      const target = finding.other.map((span) => placeOn('other', span));
      const source = finding.original.map((span) => placeOn('original', span));
      return { finding, target, source, blocks: new Set([...target, ...source].map(({ block }) => block)), shown: groups[index]! };
    });

    // (a) Where each finding falls.
    for (const { finding, target, source, blocks, shown } of placed) {
      const hit: MarkedError[] = [];
      for (const span of target) for (const error of doc[span.block]!.errors) if (error.side === 'target' && overlaps(span, error)) hit.push(error);
      for (const span of source) for (const error of doc[span.block]!.errors) if (error.side === 'source' && overlaps(span, error)) hit.push(error);
      // A finding with nothing on the translation side points to something missing there, and an
      // omission marked in the same segment is the same thing, wherever its mark stands.
      const bySpan = hit.length;
      if (target.length === 0) for (const block of blocks) for (const error of doc[block]!.errors) if (error.omission && !hit.includes(error)) hit.push(error);
      const accuracy = hit.filter((error) => error.accuracy);
      const inSegment = [...blocks].flatMap((block) => doc[block]!.errors).filter((error) => !sourceIssue(error));
      let outcome: Outcome;
      if (accuracy.some((error) => MAJOR.has(error.severity))) outcome = 'accuracy-major';
      else if (accuracy.some((error) => error.severity === 'minor')) outcome = 'accuracy-minor';
      else if (accuracy.length > 0) outcome = 'accuracy-neutral';
      else if (hit.some((error) => error.severity !== 'neutral' && !sourceIssue(error))) outcome = 'other-category';
      else if (inSegment.some((error) => error.accuracy && error.severity !== 'neutral')) outcome = 'accuracy-elsewhere-in-segment';
      else if (inSegment.some((error) => error.severity !== 'neutral')) outcome = 'other-error-elsewhere-in-segment';
      else outcome = 'no-error-in-segment';
      const values = [finding.originalValue, finding.otherValue];
      findings.push({
        dataset: first.dataset, lang: first.lang, system: first.system, human: first.human, domain: first.domain,
        check: finding.check, change: finding.change, shownAs: shown,
        ...(finding.originalValue !== undefined ? { originalValue: finding.originalValue } : {}),
        ...(finding.otherValue !== undefined ? { otherValue: finding.otherValue } : {}),
        outcome,
        onlyBySegmentOmission: bySpan === 0 && hit.length > 0,
        // A value may list several figures, as in '39, 40', and each is tried, as in the breakdown of raised dots below.
        entityArtefact: values.flatMap((value) => (value === undefined ? [] : value.split(', ')))
          .some((value) => /^\d+$/.test(value) && doc.some((item) => item.target.includes(`&#${value}`) || item.source.includes(`&#${value}`))),
        originalSentence: [...new Set(finding.original.map((span) => comparison.original[span.segment]!.text))].join(' / '),
      });
    }

    // (b) Which major accuracy errors a finding points to.
    doc.forEach((item, block) => {
      for (const error of item.errors) {
        if (!error.accuracy || !MAJOR.has(error.severity)) continue;
        const marked = error.start === null ? error.text : (error.side === 'source' ? item.source : item.target).slice(error.start, error.end!);
        const lang = error.side === 'source' ? 'en' : item.lang;
        const numberOrDate = !error.omission && involvesNumberOrDate(marked, lang);
        const negation = !error.omission && involvesNegation(marked, lang);
        const near = placed.filter(({ blocks }) => blocks.has(block));
        const overlapping = near.filter(({ target, source }) => (error.side === 'target' ? target : source).some((span) => span.block === block && overlaps(span, error)));
        const missing = near.filter(({ finding, target }) => finding.change === 'missing' || finding.check === 'passage' || target.length === 0);
        const strict = error.omission ? [...new Set([...overlapping, ...missing])] : overlapping;
        const matching = error.omission
          ? strict
          : strict.filter(({ finding }) => (numberOrDate && NUMERIC_CHECKS.includes(finding.check)) || (negation && finding.check === 'negation'));
        errors.push({
          dataset: item.dataset, lang: item.lang, system: item.system, human: item.human, placed: error.placed,
          numberOrDate, figureDiffers: numberOrDate && figureDiffers(marked, error.side === 'source' ? item.target : item.source),
          negation, omission: error.omission, passageCheckRan,
          strict: strict.length > 0, matchingCheck: matching.length > 0, inSegment: near.length > 0,
          shownStrict: strict.some(({ shown }) => shown !== 'off'),
        });
      }
    });
  }
  return { documents, passageCheckRanIn, failures, findings, errors };
}

// Counts -------------------------------------------------------------------------------------

/** A count and what it is out of. */
export interface Share {
  successes: number;
  total: number;
}

const share = <T>(list: readonly T[], test: (entry: T) => boolean): Share => ({ successes: list.filter(test).length, total: list.length });

const ON_ACCURACY: readonly Outcome[] = ['accuracy-major', 'accuracy-minor'];

export interface WhereFindingsFall {
  findings: number;
  onAccuracyError: Share;
  onMajorAccuracyError: Share;
  onMinorAccuracyError: Share;
  onAnyMarkedError: Share;
  accuracyErrorInSegment: Share;
  noErrorInSegment: Share;
  outcomes: Record<Outcome, number>;
  /** Segments with a marked accuracy error, and with a major one, of all segments in the subset. */
  baseRate: { segments: number; withAccuracyError: Share; withMajorAccuracyError: Share };
  byCheck?: Partial<Record<CheckId, Omit<WhereFindingsFall, 'byCheck' | 'baseRate'>>>;
}

const CHECKS: readonly CheckId[] = ['number', 'date', 'time', 'link', 'negation', 'passage'];

function whereFall(findings: readonly FindingRecord[], segments: readonly AnnotatedItem[], byCheck = false): WhereFindingsFall {
  const core = (list: readonly FindingRecord[]): Omit<WhereFindingsFall, 'byCheck' | 'baseRate'> => ({
    findings: list.length,
    onAccuracyError: share(list, ({ outcome }) => ON_ACCURACY.includes(outcome)),
    onMajorAccuracyError: share(list, ({ outcome }) => outcome === 'accuracy-major'),
    onMinorAccuracyError: share(list, ({ outcome }) => outcome === 'accuracy-minor'),
    onAnyMarkedError: share(list, ({ outcome }) => ['accuracy-major', 'accuracy-minor', 'other-category'].includes(outcome)),
    accuracyErrorInSegment: share(list, ({ outcome }) => [...ON_ACCURACY, 'accuracy-elsewhere-in-segment'].includes(outcome)),
    noErrorInSegment: share(list, ({ outcome }) => outcome === 'no-error-in-segment'),
    outcomes: Object.fromEntries(OUTCOMES.map((outcome) => [outcome, list.filter((record) => record.outcome === outcome).length])) as Record<Outcome, number>,
  });
  const result: WhereFindingsFall = {
    ...core(findings),
    baseRate: {
      segments: segments.length,
      withAccuracyError: share(segments, (item) => item.errors.some((error) => error.accuracy && error.severity !== 'neutral')),
      withMajorAccuracyError: share(segments, (item) => item.errors.some((error) => error.accuracy && MAJOR.has(error.severity))),
    },
  };
  if (byCheck) {
    result.byCheck = Object.fromEntries(CHECKS.map((check) => [check, core(findings.filter((record) => record.check === check))]).filter(([, entry]) => (entry as { findings: number }).findings > 0));
  }
  return result;
}

interface Pointed {
  errors: number;
  strict: Share;
  matchingCheck: Share;
  inSegment: Share;
  shownStrict: Share;
}

export interface ErrorsPointedTo {
  /** Every major accuracy error whose marked words were found in the text, for context. */
  allMajorAccuracy: Pointed;
  /** Those of the four kinds: number or date, negation, omission. */
  eligible: Pointed;
  numberOrDate: Pointed;
  /** A figure in digits in the marked words that the other side lacks: the error the number check is built for. */
  figureDiffers: Pointed;
  negation: Pointed;
  omission: Pointed;
  omissionWherePassageCheckRan: Pointed;
  human: Pointed;
  machine: Pointed;
  /** Errors whose marked words could not be found in the text, of the four kinds and in all. */
  unplacedSpans: number;
  unplacedAll: number;
}

function pointedTo(all: readonly ErrorRecord[]): ErrorsPointedTo {
  // An error whose marked words are not in the text cannot be matched to anything. In Bio-MQM this happens
  // where a segment's text and its annotation do not belong together, as in seven segments of one Spanish document.
  const errors = all.filter((error) => error.placed !== 'none');
  const eligible = errors.filter((error) => error.numberOrDate || error.negation || error.omission);
  const block = (list: readonly ErrorRecord[]): Pointed => ({
    errors: list.length,
    strict: share(list, (error) => error.strict),
    matchingCheck: share(list, (error) => error.matchingCheck),
    inSegment: share(list, (error) => error.inSegment),
    shownStrict: share(list, (error) => error.shownStrict),
  });
  return {
    allMajorAccuracy: block(errors),
    eligible: block(eligible),
    numberOrDate: block(eligible.filter((error) => error.numberOrDate)),
    figureDiffers: block(eligible.filter((error) => error.figureDiffers)),
    negation: block(eligible.filter((error) => error.negation)),
    omission: block(eligible.filter((error) => error.omission)),
    omissionWherePassageCheckRan: block(eligible.filter((error) => error.omission && error.passageCheckRan)),
    human: block(eligible.filter((error) => error.human)),
    machine: block(eligible.filter((error) => !error.human)),
    unplacedSpans: all.filter((error) => error.placed === 'none' && (error.numberOrDate || error.negation || error.omission)).length,
    unplacedAll: all.filter((error) => error.placed === 'none').length,
  };
}

export interface Subset {
  name: string;
  systems: string[];
  segments: number;
  a: {
    all: WhereFindingsFall;
    withoutEntityArtefacts: WhereFindingsFall;
    shownAsMain: WhereFindingsFall;
    shownAsHint: WhereFindingsFall;
    humanTranslations: WhereFindingsFall;
    humanTranslationsWithoutSpeech: WhereFindingsFall;
    machineTranslations: WhereFindingsFall;
  };
  b: ErrorsPointedTo;
}

const SUBSETS: readonly [string, (record: { dataset: string; lang: LangCode }) => boolean][] = [
  ['WMT24 MQM, English to Spanish', (record) => record.dataset === 'WMT24 MQM en-es'],
  ['Bio-MQM, English to Spanish', (record) => record.dataset === 'Bio-MQM' && record.lang === 'es'],
  ['Bio-MQM, English to French', (record) => record.dataset === 'Bio-MQM' && record.lang === 'fr'],
  ['Bio-MQM, English to Italian', (record) => record.dataset === 'Bio-MQM' && record.lang === 'it'],
  ['Bio-MQM, English to Portuguese', (record) => record.dataset === 'Bio-MQM' && record.lang === 'pt'],
  ['Bio-MQM, all four languages', (record) => record.dataset === 'Bio-MQM'],
];

function subsetsOf(items: readonly AnnotatedItem[], { findings, errors }: Measured): Subset[] {
  return SUBSETS.map(([name, test]) => {
    const segments = items.filter(test);
    const found = findings.filter(test);
    const notSpeech = <T extends { human: boolean; domain: string }>(list: readonly T[]): T[] => list.filter(({ human, domain }) => human && domain !== 'speech');
    return {
      name,
      systems: [...new Set(segments.map(({ system }) => system))].sort(),
      segments: segments.length,
      a: {
        all: whereFall(found, segments, true),
        withoutEntityArtefacts: whereFall(found.filter(({ entityArtefact }) => !entityArtefact), segments, true),
        shownAsMain: whereFall(found.filter(({ shownAs }) => shownAs === 'main'), segments, true),
        shownAsHint: whereFall(found.filter(({ shownAs }) => shownAs === 'hint'), segments),
        humanTranslations: whereFall(found.filter(({ human }) => human), segments.filter(({ human }) => human)),
        humanTranslationsWithoutSpeech: whereFall(notSpeech(found), notSpeech(segments)),
        machineTranslations: whereFall(found.filter(({ human }) => !human), segments.filter(({ human }) => !human)),
      },
      b: pointedTo(errors.filter(test)),
    };
  }).filter(({ segments }) => segments > 0);
}

/** Breakdowns that the text quotes: the raised-dot decimal and the findings on major errors in Bio-MQM. */
function breakdowns({ findings }: Measured) {
  const bio = findings.filter(({ dataset }) => dataset === 'Bio-MQM');
  const bioMain = bio.filter(({ shownAs }) => shownAs === 'main');
  const dotted = (record: FindingRecord): boolean => /\d·\d/u.test(record.originalSentence);
  const withDot = bioMain.filter(dotted);
  const withoutDot = bioMain.filter((record) => !dotted(record));
  const onAccuracy = (record: FindingRecord): boolean => ON_ACCURACY.includes(record.outcome);
  // The figure reported is a piece of a raised-dot decimal when a value of the finding, read as digits alone, is one of its two parts.
  const isPiece = (record: FindingRecord): boolean => {
    const pieces = raisedDotPieces(record.originalSentence);
    return [record.originalValue, record.otherValue].filter((value) => value !== undefined)
      .flatMap((value) => value.split(', ')).some((value) => pieces.has(value.replace(/[^0-9]/g, '')));
  };
  const tally = (list: readonly FindingRecord[], key: (record: FindingRecord) => string): Record<string, number> => {
    const counts: Record<string, number> = {};
    for (const record of list) counts[key(record)] = (counts[key(record)] ?? 0) + 1;
    return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  };
  const onlyByOmission = (dataset: string): Share => {
    const onError = findings.filter((record) => record.dataset === dataset && onAccuracy(record));
    return share(onError, ({ onlyBySegmentOmission }) => onlyBySegmentOmission);
  };
  const bioMajor = bio.filter(({ outcome }) => outcome === 'accuracy-major');
  return {
    raisedDot: {
      about: "Main findings on Bio-MQM whose English sentence writes a decimal with a raised dot, as in '13·4'. The number check of version 0.2.0 reads such a decimal as two figures.",
      mainFindings: bioMain.length,
      withDot: share(bioMain, dotted),
      withDotOnAccuracyError: share(withDot, onAccuracy),
      withDotOutcomes: tally(withDot, ({ outcome }) => outcome),
      withDotFromNumberCheck: withDot.filter(({ check }) => check === 'number').length,
      withDotFigureIsPiece: share(withDot, isPiece),
      withoutDotOnAccuracyError: share(withoutDot, onAccuracy),
      withoutDotNoErrorInSegment: share(withoutDot, ({ outcome }) => outcome === 'no-error-in-segment'),
    },
    bioMajor: {
      findings: bioMajor.length,
      bySystem: tally(bioMajor, ({ lang, system }) => `${lang} ${system}`),
      byCheckAndChange: tally(bioMajor, ({ check, change }) => `${check} ${change}`),
    },
    onlyBySegmentOmission: { 'WMT24 MQM en-es': onlyByOmission('WMT24 MQM en-es'), 'Bio-MQM': onlyByOmission('Bio-MQM') },
  };
}

// The blind judge and the annotators ---------------------------------------------------------

type HumanMark = 'accuracy error on the words raised' | 'accuracy error in the same sentence' | 'accuracy error elsewhere in the segment' | 'other error only' | 'no error marked';

const HUMAN_MARKS: readonly HumanMark[] = ['accuracy error on the words raised', 'accuracy error in the same sentence', 'accuracy error elsewhere in the segment', 'other error only', 'no error marked'];

const flat = (within: string): string => within.replace(/\s+/g, ' ').trim();

/**
 * The WMT24++ row that holds the sentences a judged finding was shown with, or
 * undefined. A finding whose sentences stand in more than one row is refused,
 * since the first of them in the file need not be the one that was judged.
 */
export function rowOf(seen: { original: { text: string }; other: { text: string } }, rows: readonly WmtSegment[]): WmtSegment | undefined {
  const holds = (whole: string, part: string): boolean => part === '' || flat(whole).includes(flat(part));
  const found = rows.filter((row) => holds(row.target, seen.other.text) && holds(row.source, seen.original.text));
  if (found.length > 1) throw new Error(`A judged finding stands in ${found.length} rows of WMT24++: ${(seen.other.text || seen.original.text).slice(0, 60)}`);
  return found[0];
}

/**
 * WMT24++ (Spanish of Mexico) keeps the original WMT24 reference as
 * 'original_target' beside the post-edited one in 'target', on which the checks
 * were tested. The MQM annotators of WMT24 marked errors in the original
 * reference, the system 'refA'. Where the post-editor left a segment unchanged,
 * the judge and the annotators read the same words.
 */
export async function judgeAndAnnotators(wmt: readonly AnnotatedItem[]) {
  const judgements = (blindFile()?.judgements ?? []).filter(({ corpus, lang }) => corpus === 'WMT24++' && lang === 'es');
  const rows = await wmtSegments('es');
  const reference = new Map<string, AnnotatedItem>();
  for (const item of wmt) if (item.system === 'refA') reference.set(flat(item.source), item);

  const accuracy = (error: MarkedError): boolean => error.accuracy && error.severity !== 'neutral';
  const translationError = (error: MarkedError): boolean => error.severity !== 'neutral' && !sourceIssue(error);
  let unplaced = 0;
  let notInSample = 0;
  let postEdited = 0;
  const byVerdict: Record<string, { notInSample: number; postEdited: number }> = {};
  const both: { id: string; verdict: string; human: HumanMark }[] = [];
  for (const judgement of judgements) {
    const { other } = judgement.seen;
    const row = rowOf(judgement.seen, rows);
    if (!row) {
      unplaced += 1;
      continue;
    }
    const verdict = (byVerdict[judgement.verdict] ??= { notInSample: 0, postEdited: 0 });
    const item = reference.get(flat(row.source));
    if (!item) {
      notInSample += 1;
      verdict.notInSample++;
      continue;
    }
    if (flat(item.target) !== flat(row.target)) {
      postEdited += 1;
      verdict.postEdited++;
      continue;
    }
    // The MQM text and the WMT24++ text agree once spaces are folded, and places are found in the MQM text. The sentence
    // is looked for as the judge saw it, unfolded, so a difference in spacing stops the run. Without the stop, the finding
    // would move silently to 'elsewhere in the segment'.
    const sentenceAt = other.text === '' ? -1 : item.target.indexOf(other.text);
    if (other.text !== '' && sentenceAt < 0) throw new Error(`${judgement.id}: the judged sentence is not in the MQM text as the judge saw it`);
    const sentence = sentenceAt < 0 ? undefined : { start: sentenceAt, end: sentenceAt + other.text.length };
    const valueSpans = sentence === undefined ? [] : (judgement.otherValue ?? '').split(', ').filter((value) => value !== '').flatMap((value) => {
      const spans: { start: number; end: number }[] = [];
      for (let at = item.target.indexOf(value, sentence.start); at >= 0 && at < sentence.end; at = item.target.indexOf(value, at + 1)) spans.push({ start: at, end: at + value.length });
      return spans;
    });
    const touches = (error: MarkedError, span: { start: number; end: number }): boolean => error.side === 'target' && overlaps(span, error);
    const marked = item.errors.filter(translationError);
    let human: HumanMark;
    if (marked.some((error) => accuracy(error) && (valueSpans.some((span) => touches(error, span)) || (other.text === '' && error.omission)))) human = 'accuracy error on the words raised';
    else if (sentence && marked.some((error) => accuracy(error) && touches(error, sentence))) human = 'accuracy error in the same sentence';
    else if (marked.some(accuracy)) human = 'accuracy error elsewhere in the segment';
    else if (marked.length > 0) human = 'other error only';
    else human = 'no error marked';
    both.push({ id: judgement.id, verdict: judgement.verdict, human });
  }
  const table = Object.fromEntries(BLIND_VERDICTS.map((verdict) => [
    verdict, Object.fromEntries(HUMAN_MARKS.map((human) => [human, both.filter((entry) => entry.verdict === verdict && entry.human === human).length])),
  ]));
  const falseOnes = both.filter(({ verdict }) => verdict === 'false');
  return {
    about: 'The blind verdicts on Spanish findings on WMT24++ (bench/data/judgements-0.2.0.json) beside the marks of the WMT24 MQM annotators on the same segments. Only where the WMT24++ post-editor left the reference unchanged did the judge and the annotators read the same words.',
    judged: judgements.length,
    unplaced,
    notInSample,
    postEdited,
    readByBoth: both.length,
    statusByVerdict: byVerdict,
    table,
    /** Findings called false on which the annotators marked no accuracy error on the words raised or in the same sentence. */
    falseWithoutErrorThere: share(falseOnes, ({ human }) => !['accuracy error on the words raised', 'accuracy error in the same sentence'].includes(human)),
    ids: both.map(({ id }) => id),
  };
}

// The run ------------------------------------------------------------------------------------

export interface AnnotationResults {
  about: string;
  version: string;
  engine: string;
  sources: Record<string, { home: string; revision: string; licence: string; files: number; reference: string }>;
  preparation: {
    wmt: Omit<WmtPreparation, 'items'> & { segments: number };
    bio: Omit<BioPreparation, 'items'> & { segments: number };
  };
  run: { documents: number; passageCheckRanIn: number; failures: string[]; findings: number; majorAccuracyErrors: number; longestTypedSpan: number };
  subsets: Subset[];
  breakdowns: ReturnType<typeof breakdowns>;
  judgeAndAnnotators: Awaited<ReturnType<typeof judgeAndAnnotators>>;
}

export async function runAnnotations(): Promise<AnnotationResults> {
  const wmt = wmtItems(await wmtMqmFile());
  const bio = bioItems(await bioMqmFiles());
  const items = [...wmt.items, ...bio.items];
  const measured = measure(items);
  const { items: _wmtItems, ...wmtCounts } = wmt;
  const { items: _bioItems, ...bioCounts } = bio;
  const sources = Object.fromEntries((['WMT24 MQM', 'Bio-MQM'] as const).map((name) => {
    const { home, revision, licence, files, reference } = pinned[name];
    return [name, { home, revision, licence, files: Object.keys(files).length, reference }];
  }));
  return {
    about:
      'Findings of the checks on machine and human translations whose errors professional annotators had marked under MQM, before the checks existed. ' +
      'Version 0.2.0 was frozen on 17 December 2026 and these annotations were first read on 19 December 2026, so the figures are untouched results. ' +
      'Counts only: bench/annotations.ts fetches the releases at run time. Each count is given with what it is out of (successes of total). ' +
      "In (a), a finding 'falls on' an error when it overlaps the marked words on the same side, or, with nothing on the translation side, when an omission is marked in its segment. " +
      "In (b), a major accuracy error 'involves' a number or a date, or a negation, when its marked words, at most ten words long, hold a figure, a number word, a month or weekday name, or a negative word; " +
      "the lists are written in bench/annotation-data.ts, apart from those of the checks. 'Major' means major or critical. " +
      "Main findings and hints are as the page would show them under the release rule of public/evidence.json.",
    version: ENGINE_VERSION,
    engine: engineChecksum(),
    sources,
    preparation: { wmt: { ...wmtCounts, segments: wmt.items.length }, bio: { ...bioCounts, segments: bio.items.length } },
    run: {
      documents: measured.documents, passageCheckRanIn: measured.passageCheckRanIn, failures: measured.failures,
      findings: measured.findings.length, majorAccuracyErrors: measured.errors.length, longestTypedSpan: LONGEST_TYPED_SPAN,
    },
    subsets: subsetsOf(items, measured),
    breakdowns: breakdowns(measured),
    judgeAndAnnotators: await judgeAndAnnotators(wmt.items),
  };
}

if (import.meta.main) {
  const started = performance.now();
  const results = await runAnnotations();
  saveJson(ANNOTATIONS_FILE, results);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`${results.run.documents} documents, ${results.run.findings} findings, ${results.run.majorAccuracyErrors} major accuracy errors, ${results.run.failures.length} failures, ${seconds} s`);
}
