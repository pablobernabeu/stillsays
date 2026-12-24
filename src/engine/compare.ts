/** Compares two versions of a document and lists the facts that differ. */
import type { BackTranslation, CheckId, CheckRun, CompareOptions, Comparison, DocumentInput, Finding, LangCode, Mode, Pair, Segment } from './types.ts';
import { align } from './align.ts';
import type { Draft } from './drafts.ts';
import { factFindings, linkFindings, weekdayFindings } from './fact-findings.ts';
import type { FactContext } from './fact-findings.ts';
import { readText } from './facts.ts';
import type { Reading } from './facts.ts';
import { baseLanguage, lexiconFor } from './lexicon/index.ts';
import { itemsOf, matchNeighbours, matchWithin, opposite } from './matching.ts';
import type { Items, SideName } from './matching.ts';
import { joinByAmount, joinCutOff, passageFindings, warningsFor } from './passage-findings.ts';
import type { PassageBasis } from './passage-findings.ts';
import { putsMonthFirst } from './read-dates.ts';
import { segment } from './segment.ts';
import { textDirection } from './text.ts';
import { denialOf, limitFindings, mergeReadings, negationFindings, obligationFindings } from './word-findings.ts';
import type { Denial } from './word-findings.ts';

type Sides<T> = Record<SideName, T>;

const both = <T>(make: (side: SideName) => T): Sides<T> => ({ original: make('original'), other: make('other') });

/** Blocks needed on each side before layout alone can show that one is missing. */
const ENOUGH_BLOCKS = 4;

/**
 * Passages on one side beyond which a comparison is refused. Such a text is a
 * list or a table, which would hold a phone or a small laptop for minutes.
 */
export const MOST_SEGMENTS = 5_000;

/** The English text of both sides, where each side has one. */
function englishTexts(segments: Sides<Segment[]>, mode: Mode, translated: BackTranslation | undefined): Sides<string[]> | undefined {
  if (mode === 'translation' && !translated) return undefined;
  const texts = both((side) => segments[side].map(({ text }) => text));
  if (!translated) return texts;
  const { side, sentences } = translated;
  const expected = segments[side].length;
  if (sentences.length !== expected) {
    throw new RangeError(`The back-translation has ${sentences.length} sentences, but the text has ${expected} segments`);
  }
  return { ...texts, [side]: sentences };
}

/** Negations of every pair, as the word lists read them in the languages of the two texts. */
function denialsOf(pairs: Pair[], segments: Sides<Segment[]>, readings: Sides<Reading[]>, read = readings): Sides<Denial>[] {
  const [own, searched] = [readings, read].map((from) => both((side) => from[side].map(({ polarity }) => polarity)));
  return pairs.map((pair) => both((side) => denialOf(pair[side], searched![side], own![side], segments[side])));
}

/** True when two findings of one check point at the same words, so that one of them is enough. */
function overlap(a: Draft, b: Draft): boolean {
  const meet = (side: SideName): boolean =>
    a[side].some((one) => b[side].some((two) => one.segment === two.segment && one.start < two.end && two.start < one.end));
  return a.pair === b.pair && a.check === b.check && (meet('original') || meet('other'));
}

export function compare(original: DocumentInput, other: DocumentInput, options: CompareOptions): Comparison {
  const { mode, backTranslation } = options;
  const rewrite = mode === 'rewrite';
  const langs: Sides<LangCode> = { original: baseLanguage(original.lang), other: baseLanguage(other.lang) };
  // English on one side helps only when the other side is in English already.
  const usable = !rewrite && backTranslation !== undefined && langs[opposite(backTranslation.side)] === 'en';
  const translated = usable ? backTranslation : undefined;
  const segments: Sides<Segment[]> = { original: segment(original), other: segment(other) };
  const longest = Math.max(segments.original.length, segments.other.length);
  if (longest > MOST_SEGMENTS) {
    throw new RangeError(`The text has ${longest} sentences, and at most ${MOST_SEGMENTS} can be compared at once`);
  }
  const english = englishTexts(segments, mode, translated);
  const inputs = { original, other };
  const readings = both((side) => {
    const texts = segments[side].map(({ text }) => text);
    const monthFirst = inputs[side].lang.toLowerCase() === 'en-us' || putsMonthFirst(texts);
    return texts.map((text) => readText(text, langs[side], monthFirst));
  });
  const passageBasis: PassageBasis = rewrite ? 'shared-words' : translated ? 'back-translation' : 'layout';
  const passagesRun = passageBasis !== 'layout' || [original, other].every(({ blocks }) => blocks.length >= ENOUGH_BLOCKS);
  const aligned = align({
    original: segments.original, other: segments.other,
    originalReadings: readings.original, otherReadings: readings.other,
    ...(english ? { english } : {}),
  });
  // The page gives a language that it does not list as 'und', and such a language may run either way.
  const turned = !rewrite && Object.values(langs).some((lang) => lang === 'und' || textDirection(lang) === 'rtl');
  const matched = (among: Pair[]): Items[] => {
    const items = among.map((pair) => both((side) => itemsOf(pair[side], readings[side])));
    for (const pairItems of items) matchWithin(pairItems, rewrite, turned);
    matchNeighbours(items, among, rewrite);
    return items;
  };
  const asAligned = matched(aligned);
  const rejoined = joinByAmount(aligned, asAligned);
  const { pairs, cutOff } = passagesRun ? joinCutOff(rejoined, segments) : { pairs: rejoined };
  const items = pairs === aligned ? asAligned : matched(pairs);

  const passages = passagesRun ? passageFindings(pairs, segments, readings, items, passageBasis, cutOff) : [];
  // A missing passage takes its facts with it, and one finding covers them all.
  const covered = new Set(passages.map((draft) => draft.pair));

  const lexicons = both((side) => lexiconFor(langs[side]));
  const datesRun = lexicons.original?.months !== undefined && lexicons.other?.months !== undefined;
  const dates: CheckId = datesRun ? 'date' : 'number';
  const context: FactContext = {
    pairs, items, readings, segments, rewrite, dates,
    english: langs.original === 'en' ? 'original' : langs.other === 'en' ? 'other' : undefined,
  };

  const listed = both((side) => lexicons[side]?.negation !== undefined);
  const byRules = listed.original && listed.other ? denialsOf(pairs, segments, readings) : undefined;
  const inEnglish: Sides<Reading[]> | undefined = translated && {
    ...readings, [translated.side]: translated.sentences.map((text) => readText(text, 'en')),
  };
  const byTranslation = inEnglish && denialsOf(pairs, segments, readings, inEnglish);
  const limits = limitFindings(items, pairs.map((_, index) => byRules?.[index] ?? byTranslation?.[index]), rewrite, dates);
  const ruled = byRules ? negationFindings(pairs, byRules, 'rules', rewrite, limits.explained) : [];
  const negations = byTranslation
    ? mergeReadings(ruled, negationFindings(pairs, byTranslation, 'back-translation', true, limits.explained))
    : ruled;
  const denied = new Set(negations.filter(({ strength }) => strength === 'strong').map(({ pair }) => pair));
  const obligations = rewrite ? obligationFindings(pairs, readings, denied) : [];

  const changes = pairs.flatMap((_, index) => factFindings(index, context));
  const facts = [
    ...changes, ...limits.drafts.filter((limit) => !changes.some((change) => overlap(limit, change))),
    ...weekdayFindings(context), ...linkFindings(pairs, readings),
  ].filter((draft) => !covered.has(draft.pair));

  const strengthFirst = (draft: Draft): number => (draft.strength === 'strong' ? 0 : 1);
  const place = (draft: Draft): number => draft.original[0]?.start ?? draft.other[0]?.start ?? 0;
  const findings = [...facts, ...negations, ...obligations, ...passages]
    .sort((a, b) => a.pair - b.pair || strengthFirst(a) - strengthFirst(b) || place(a) - place(b))
    .map((draft, index): Finding => ({ id: `${draft.check}-${index + 1}`, ...draft }));

  const negationsRun = byRules !== undefined || byTranslation !== undefined;
  const checks: CheckRun[] = [
    { check: 'number', ran: true, basis: 'rules' },
    datesRun ? { check: 'date', ran: true, basis: 'rules' } : { check: 'date', ran: false, reason: 'no-word-list' },
    { check: 'time', ran: true, basis: 'rules' },
    { check: 'link', ran: true, basis: 'rules' },
    negationsRun
      ? { check: 'negation', ran: true, basis: translated ? 'back-translation' : 'rules' }
      : { check: 'negation', ran: false, reason: 'no-word-list' },
    rewrite ? { check: 'obligation', ran: true, basis: 'rules' } : { check: 'obligation', ran: false, reason: 'rewrite-only' },
    passagesRun
      ? { check: 'passage', ran: true, basis: translated ? 'back-translation' : 'rules' }
      : { check: 'passage', ran: false, reason: 'needs-translation' },
  ];
  const warnings = warningsFor(pairs, segments, readings, passageBasis, cutOff);
  // An English text given as its own translation would lack every Spanish 'no'.
  const same = warnings.some(({ kind }) => kind === 'identical');
  return { mode, original: segments.original, other: segments.other, pairs, findings: same ? [] : findings, checks, warnings };
}
