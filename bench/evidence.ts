/**
 * Turns the saved results into public/evidence.json, which the page reads.
 *
 * Each figure carries the text it was measured on and how often that text had
 * been used: 'untouched' for text read once with the present rules, 'second
 * use' for the final split read again after the rules had changed, and 'first
 * use' for the figures of version 0.1.0, which are kept for reference. Where a
 * language has an untouched test of a check, that test decides how the check
 * is shown; elsewhere the second use does.
 */

import { ENGINE_VERSION } from '../src/engine/index.ts';
import type { CheckId, Display, Evidence, EvidenceRow, Finding, LangCode, LanguageStatus, Mode } from '../src/engine/types.ts';
import { modelBytes } from '../src/translate/models.ts';
import { benchLanguage } from './languages.ts';
import type { FalseFlags } from './measure.ts';
import { ERROR_KINDS } from './plant.ts';
import type { ErrorCount, LanguageResult } from './results.ts';
import { displayOfStrong, displayOfWeak, ENOUGH_PLANTED, RELEASE_RULE } from './statistics.ts';

type Basis = Finding['basis'];

/** How often the text behind a figure had been read with a version of the rules. */
export type Use = 'untouched' | 'second use' | 'first use';

/**
 * The published row with a few more counts. The fields of `EvidenceRow` count
 * the findings that the page shows. Those ending in `Strong` count the strong
 * ones alone.
 */
export interface DetailedRow extends EvidenceRow {
  use?: Use;
  caughtStrong: number;
  intactFlaggedStrong: number;
  falseFlagsInDocumentsStrong: number;
  /** Fewer than 100 errors were planted for this check in this language. */
  smallTest: boolean;
}

/**
 * `display` says where the strong findings of a check stand, and `weakDisplay`
 * says whether its weak findings are shown as hints or left out.
 */
export interface DetailedStatus extends LanguageStatus {
  weakDisplay: LanguageStatus['display'];
  /** The use of the text on which the release rule was applied, for each check. */
  decidedOn?: Partial<Record<CheckId, Partial<Record<Basis, Use>>>>;
}

export interface DetailedEvidence extends Evidence {
  languages: DetailedStatus[];
  rows: DetailedRow[];
}

export interface CheckSummary {
  mode: Mode;
  /** The texts, when they are not the final split of the first evaluation. */
  corpus?: string;
  use?: Use;
  lang: LangCode;
  check: CheckId;
  basis: Basis;
  documents: number;
  sentences: number;
  flags: FalseFlags;
  strong: Display;
  weak: Display;
  planted: number;
  errors: { error: string; planted: number; caught: number; strong: number }[];
}

const NO_FLAGS: FalseFlags = { flags: 0, strongFlags: 0, flagged: 0, strongFlagged: 0 };

function addFlags(a: FalseFlags, b: FalseFlags | undefined): FalseFlags {
  if (!b) return a;
  return {
    flags: a.flags + b.flags, strongFlags: a.strongFlags + b.strongFlags,
    flagged: a.flagged + b.flagged, strongFlagged: a.strongFlagged + b.strongFlagged,
  };
}

/**
 * Which planted errors a summary counts. The published figures keep to the
 * kinds of error that were planted when the final split was first read, so
 * that the two readings can be set side by side, and leave out the errors
 * that fell in a list label such as '(4)', which the rules pass over on
 * purpose. Both choices were made after the first reading.
 */
export interface Counted {
  /** 'first': the kinds planted for version 0.1.0; 'since': those added later; 'all': both. */
  kinds?: 'first' | 'since' | 'all';
  /** Whether errors in list labels count. */
  labels?: boolean;
}

/** Counts of one kind of error over both corpora and, for negation, both sides. */
function pooled(errors: readonly ErrorCount[], check: CheckId, { kinds = 'first', labels = false }: Counted): CheckSummary['errors'] {
  const wanted = ERROR_KINDS.filter(({ since }) => kinds === 'all' || (kinds === 'first') === (since === undefined));
  return wanted.flatMap(({ id }) => {
    const same = errors.filter((count) => count.error === id && count.check === check && (labels || !count.label));
    const total = (of: 'planted' | 'caught' | 'strong'): number => same.reduce((sum, count) => sum + count[of], 0);
    return total('planted') === 0 ? [] : [{ error: id, planted: total('planted'), caught: total('caught'), strong: total('strong') }];
  });
}

/** One entry for each check that a result tested. */
export function summarise({ lang, layer, checks, intact, addressed, errors }: LanguageResult, mode: Mode, counted: Counted = {}): CheckSummary[] {
  return checks.flatMap((check): CheckSummary[] => {
    const basis: Basis = layer;
    // With the English version at hand only these two checks work differently.
    if (layer === 'back-translation' && check !== 'negation' && check !== 'passage') return [];
    const counts = check === 'link' && addressed ? [addressed] : intact;
    const documents = counts.reduce((sum, count) => sum + count.documents, 0);
    const sentences = counts.reduce((sum, count) => sum + count.sentences, 0);
    const flags = counts.reduce((sum, count) => addFlags(sum, count.checks[check]), NO_FLAGS);
    const kinds = pooled(errors, check, counted);
    return [{
      mode, lang, check, basis, documents, sentences, flags,
      strong: displayOfStrong(flags.strongFlags, sentences),
      weak: displayOfWeak(flags.flags - flags.strongFlags, sentences),
      planted: kinds.reduce((sum, { planted }) => sum + planted, 0),
      errors: kinds,
    }];
  });
}

function rowsOf({ mode, lang, check, basis, documents, sentences, flags, weak, planted, errors, use }: CheckSummary, corpus: string): DetailedRow[] {
  const showsWeak = weak !== 'off';
  return errors.map(({ error, ...count }) => ({
    mode, lang, check, basis, error, corpus,
    ...(use ? { use } : {}),
    planted: count.planted,
    caught: showsWeak ? count.caught : count.strong,
    intactSentences: sentences,
    intactFlagged: showsWeak ? flags.flagged : flags.strongFlagged,
    intactDocuments: documents,
    falseFlagsInDocuments: showsWeak ? flags.flags : flags.strongFlags,
    caughtStrong: count.strong,
    intactFlaggedStrong: flags.strongFlagged,
    falseFlagsInDocumentsStrong: flags.strongFlags,
    smallTest: planted < ENOUGH_PLANTED,
  }));
}

interface Decision {
  strong: Display;
  weak: Display;
  decidedOn?: Use;
}

const checkKey = ({ mode, lang, check, basis }: Pick<CheckSummary, 'mode' | 'lang' | 'check' | 'basis'>): string => [mode, lang, check, basis].join('|');

/**
 * Applies the release rule to each check of each language. The untouched
 * tests of a check, where there are any, are added together and decide;
 * otherwise the other summaries do, which for a published file is the second
 * use of the final split. A text read before is no fair test of rules that
 * were changed after it had been seen.
 */
export function decide(summaries: readonly CheckSummary[]): Map<string, Decision> {
  const groups = new Map<string, CheckSummary[]>();
  for (const summary of summaries) groups.set(checkKey(summary), [...(groups.get(checkKey(summary)) ?? []), summary]);
  return new Map([...groups].map(([name, group]) => {
    const untouched = group.filter(({ use }) => use === 'untouched');
    const deciding = untouched.length > 0 ? untouched : group;
    const sentences = deciding.reduce((sum, summary) => sum + summary.sentences, 0);
    const flags = deciding.reduce((sum, summary) => addFlags(sum, summary.flags), NO_FLAGS);
    const use = deciding[0]!.use;
    return [name, {
      strong: displayOfStrong(flags.strongFlags, sentences),
      weak: displayOfWeak(flags.flags - flags.strongFlags, sentences),
      ...(use ? { decidedOn: use } : {}),
    }];
  }));
}

function statusOf(lang: LangCode, summaries: readonly CheckSummary[], decisions: ReadonlyMap<string, Decision>): DetailedStatus {
  const english = { name: 'English', nativeName: 'English' };
  const { name, nativeName } = lang === 'en' ? english : benchLanguage(lang);
  const status: DetailedStatus = { lang, name, nativeName, display: {}, weakDisplay: {} };
  const bytes = modelBytes(lang);
  if (bytes !== undefined) status.modelBytes = bytes;
  for (const summary of summaries) {
    const { check, basis } = summary;
    const { strong, weak, decidedOn } = decisions.get(checkKey(summary))!;
    status.display[check] = { ...status.display[check], [basis]: strong };
    status.weakDisplay[check] = { ...status.weakDisplay[check], [basis]: weak };
    if (decidedOn) status.decidedOn = { ...status.decidedOn, [check]: { ...status.decidedOn?.[check], [basis]: decidedOn } };
  }
  return status;
}

export const TRANSLATION_CORPORA = 'FLORES-200 and NTREX-128';

/**
 * The published file. Every row counts what the page would show, so the
 * display that the release rule gave the check in that language applies to
 * the rows of every text, also those that did not decide it.
 */
export function buildEvidence(summaries: readonly CheckSummary[], generated: string): DetailedEvidence {
  const languages = [...new Set(summaries.map(({ lang }) => lang))];
  const decisions = decide(summaries);
  return {
    generated,
    engineVersion: ENGINE_VERSION,
    releaseRule: RELEASE_RULE,
    languages: languages.map((lang) => statusOf(lang, summaries.filter((summary) => summary.lang === lang), decisions)),
    rows: summaries.flatMap((summary) => {
      const { strong, weak } = decisions.get(checkKey(summary))!;
      return rowsOf({ ...summary, strong, weak }, summary.corpus ?? (summary.mode === 'rewrite' ? 'GOV.UK' : TRANSLATION_CORPORA));
    }),
  };
}
