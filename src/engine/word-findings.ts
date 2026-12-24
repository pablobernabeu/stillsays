/** Findings about words: limits, negations and, between English texts, obligations. */
import type { Change, CheckId, Fact, Finding, FindingNote, Pair, Segment, Span, Strength } from './types.ts';
import { CHECK_OF, oneSided, span } from './drafts.ts';
import type { Draft } from './drafts.ts';
import type { DutyFact, Polarity, Reading } from './facts.ts';
import type { Duty } from './lexicon/types.ts';
import { agree, neighboursOf, opposite } from './matching.ts';
import type { Item, Items, SideName } from './matching.ts';

type Sides<T> = Record<SideName, T>;

// Negation -------------------------------------------------------------------

/** Some negative words of one side of a pair and where the reader finds them. */
interface Shown {
  count: number;
  spans: Span[];
  text: string | undefined;
}

export interface Denial {
  words: Shown;
  mild: Shown;
  without: number;
  alike: number;
  soft: string[];
  capped: number;
}

/**
 * Negations of one side of a pair. `read` is the text that is searched, which
 * may be the English version, and `own` is the text that the reader sees.
 */
export function denialOf(
  ids: number[],
  read: (Polarity | undefined)[],
  own: (Polarity | undefined)[],
  segments: Segment[],
): Denial {
  const total = (of: (polarity: Polarity) => number): number =>
    ids.reduce((sum, id) => sum + (read[id] ? of(read[id]) : 0), 0);
  const shown = (kind: 'words' | 'mild'): Shown => {
    const count = total((polarity) => polarity[kind].length);
    if (count === 0) return { count, spans: [], text: undefined };
    const words = ids.flatMap((id) => (own[id]?.[kind] ?? []).map((word): [number, Fact] => [id, word]));
    if (words.length > 0) {
      return { count, spans: words.map(([id, word]) => span(id, word)), text: words.map(([, word]) => word.text).join(', ') };
    }
    // Only the English version shows the negation, so the passage stands for it.
    return { count, spans: ids.map((id) => span(id, { start: 0, end: segments[id]!.text.length })), text: undefined };
  };
  return {
    words: shown('words'), mild: shown('mild'),
    without: total(({ without }) => without), alike: total(({ alike }) => alike),
    soft: ids.flatMap((id) => read[id]?.soft ?? []), capped: total(({ capped }) => capped),
  };
}

/** Where the sides differ in how often they deny, and which of them denies less. */
function gapOf(denial: Sides<Denial>, of: (side: Denial) => number = ({ words }) => words.count): { gap: number; fewer: SideName } {
  const [original, other] = [of(denial.original), of(denial.other)];
  return { gap: Math.abs(original - other), fewer: original < other ? 'original' : 'other' };
}

/**
 * Differences in negation. `bothEnglish` says that both sides were read in
 * English, where even the loss of 'unless' or 'not just' is worth a look.
 * `explained` holds the pairs in which a limit accounts for one negation:
 * 'no more than 4' and 'do not take more than 4'.
 */
export function negationFindings(
  pairs: Pair[],
  denials: Sides<Denial>[],
  basis: Finding['basis'],
  bothEnglish: boolean,
  explained: ReadonlySet<number>,
): Draft[] {
  const drafts: Draft[] = [];
  denials.forEach((denial, index) => {
    const pair = pairs[index]!;
    if (pair.original.length === 0 || pair.other.length === 0) return;
    const report = (kind: 'words' | 'mild', change: Change, strength: Strength, note?: FindingNote): void => {
      const [original, other] = [denial.original[kind], denial.other[kind]];
      drafts.push({
        check: 'negation', change, strength, basis, pair: index, original: original.spans, other: other.spans,
        ...(original.text === undefined ? {} : { originalValue: original.text }),
        ...(other.text === undefined ? {} : { otherValue: other.text }),
        ...(note ? { note } : {}),
      });
    };
    const changeFor = (side: SideName): Change => (side === 'other' ? 'missing' : 'added');
    const words = gapOf(denial);
    const gap = words.gap - (explained.has(index) ? 1 : 0);
    if (gap <= 0) {
      const { fewer } = gapOf(denial, ({ mild }) => mild.count);
      const unmatched = denial[fewer].mild.count === 0 && denial[opposite(fewer)].mild.count > 0;
      const silent = denial[fewer].words.count === 0 && (bothEnglish || denial[fewer].alike + denial[fewer].soft.length === 0);
      if (words.gap === 0 && unmatched && silent) report('mild', changeFor(fewer), 'weak');
      return;
    }
    const { fewer } = words;
    const more = opposite(fewer);
    // 'Unless' on both sides explains nothing, but on one side it may be the missing negation.
    if (denial[fewer].alike - denial[more].alike >= gap) return;
    // The figures were read in the text itself, so a limit that only the
    // English version has is not among those that `explained` knows of.
    if (basis === 'back-translation' && denial[fewer].capped - denial[more].capped >= gap) return;
    // The sentence before or after may hold the negation that is missing here,
    // if nothing on the other side of that sentence already answers it.
    const moved = neighboursOf(index, pairs).some((near) => {
      const next = denials[near]!;
      const surplus = next[fewer].words.count - next[more].words.count;
      return surplus >= gap && next[more].alike + next[more].soft.length === 0;
    });
    // 'It is free' may stand for 'you do not have to pay', but not when both
    // sides say 'free meals'. Between two languages nobody can tell whether
    // the words are the same, so there any such word weakens the finding.
    const softened = denial[fewer].soft.some((word) => !bothEnglish || !denial[more].soft.includes(word));
    if (denial[fewer].words.count === 0) {
      report('words', changeFor(fewer), softened || moved ? 'weak' : 'strong');
      return;
    }
    // 'Nobody without a ticket' for 'nobody with a ticket' turns the sentence round.
    const lost = denial[more].without - denial[fewer].without === words.gap && denial[fewer].without === 0;
    report('words', 'changed', lost && !softened && !moved ? 'strong' : 'weak', 'count-differs');
  });
  return drafts;
}

/**
 * Joins what the word lists of two languages say with what the translation
 * into English says. The translation knows more words but makes mistakes, so
 * where both point the same way the stronger of the two counts, and what only
 * the lists report is kept as a hint.
 */
export function mergeReadings(byRules: Draft[], byTranslation: Draft[]): Draft[] {
  const translated = new Map(byTranslation.map((draft) => [draft.pair, draft]));
  const kept = byRules.flatMap((draft): Draft[] => {
    const other = translated.get(draft.pair);
    if (!other) return draft.strength === 'strong' ? [{ ...draft, strength: 'weak' }] : [];
    if (draft.strength === 'weak' || other.strength === 'strong' || draft.change !== other.change) return [];
    translated.delete(draft.pair);
    return [draft];
  });
  return [...kept, ...translated.values()];
}

// Limits ---------------------------------------------------------------------

export interface LimitFindings {
  drafts: Draft[];
  /** Pairs in which a limit accounts for a difference of one negation. */
  explained: Set<number>;
}

/**
 * Figures that are an upper limit on one side and a lower one on the other.
 * Where one side also denies once more, the two say the same: 'at most 4' is
 * 'not more than 4'.
 */
export function limitFindings(items: Items[], denials: (Sides<Denial> | undefined)[], rewrite: boolean, dates: CheckId): LimitFindings {
  const drafts: Draft[] = [];
  const explained = new Set<number>();
  items.forEach(({ original, other }, index) => {
    const used = new Set<Item>();
    const limited = (list: Item[]): Item[] => list.filter((item, at) => item.mention.limit !== undefined && list.findIndex((one) => one.mention === item.mention) === at);
    for (const a of limited(original)) {
      const partners = other.filter((b) => agree(a, b, rewrite) === 'matched');
      if (partners.some((b) => b.mention.limit === a.mention.limit)) continue;
      const b = limited(partners).find((item) => !used.has(item));
      // Another mention of the same figure may hold the limit that this one lost.
      if (!b || original.some((item) => item.mention.limit === b.mention.limit && agree(item, b, rewrite) === 'matched')) continue;
      used.add(b);
      const denial = denials[index];
      const gap = denial ? gapOf(denial).gap : 0;
      if (gap % 2 === 1) {
        explained.add(index);
        continue;
      }
      const [from, to] = [a.mention, b.mention].map((mention) => mention.limited ?? mention) as [Fact, Fact];
      const check = a.mention.kind === 'date' ? dates : CHECK_OF[a.mention.kind];
      // One 'not' may govern two limits: 'not more than 20 or 40 minutes'.
      const shared = (denial?.original.words.count ?? 0) > 0 && limited(original).length > 1;
      const mirrored = a.mention.mirrored ?? b.mention.mirrored;
      drafts.push({
        check, change: 'changed', strength: denial && gap === 0 && !shared && !mirrored ? 'strong' : 'weak', basis: 'rules', pair: index, note: 'limit-differs',
        original: [span(a.segment, from)], other: [span(b.segment, to)], originalValue: from.text, otherValue: to.text,
      });
    }
  });
  return { drafts, explained };
}

// Obligation -----------------------------------------------------------------

/** 'May' and 'can' change places freely in plain English. */
const classOf = (duty: Duty): Duty => (duty === 'can' ? 'may' : duty);

/** Pairs of duties that say the same in practice: 'We will not consider it' and 'We cannot consider it'. */
const EQUIVALENT: [Duty, Duty][] = [['may not', 'must not'], ['will not', 'must not'], ['will not', 'may not'], ['will not', 'need not']];

const isEither = (a: Duty, b: Duty, [x, y]: [Duty, Duty]): boolean => (a === x && b === y) || (a === y && b === x);

const sameDuty = (a: Duty, b: Duty): boolean => classOf(a) === classOf(b) || EQUIVALENT.some((pair) => isEither(classOf(a), classOf(b), pair));

/** Losing 'will' is only a change of tense, but losing 'must' may free the reader. */
const WEIGHTY = new Set<Duty>(['must', 'should', 'need not']);

/** Duties between which a change matters. 'Will' and 'will not' mostly tell what happens. */
const BINDING = new Set<Duty>(['must', 'should', 'may', 'need not', 'must not', 'should not']);

const DENIED: Partial<Record<Duty, Duty>> = { 'must not': 'must', 'should not': 'should', 'may not': 'may', 'will not': 'will' };
/** The duty without its 'not'. 'Cannot' denies 'can'. */
const affirmed = (duty: Duty): Duty => DENIED[duty] ?? duty;

interface Told extends DutyFact {
  segment: number;
}

function strengthOf(from: Told, to: Told): Strength {
  const [a, b] = [classOf(from.duty), classOf(to.duty)];
  if (isEither(a, b, ['need not', 'may'])) return 'weak';
  // 'Nobody may enter without a ticket' is also 'You can only enter with a ticket'.
  if (from.bounded && to.bounded && (isEither(a, b, ['must not', 'may']) || isEither(a, b, ['may not', 'may']))) return 'weak';
  // 'May' and 'might' for 'will' turn a promise into a chance, while 'can' does not.
  if (a === 'will' && b === 'may') return to.fact.value === 'may' ? 'strong' : 'weak';
  return BINDING.has(a) && BINDING.has(b) ? 'strong' : 'weak';
}

/** `denied` holds the pairs for which a lost or added negation is a main finding already. */
export function obligationFindings(pairs: Pair[], readings: Sides<Reading[]>, denied: ReadonlySet<number>): Draft[] {
  const drafts: Draft[] = [];
  const toldIn = (side: SideName, ids: number[]): Told[] =>
    ids.flatMap((id) => readings[side][id]!.duties.map((told) => ({ ...told, segment: id })));
  const instructionsIn = (side: SideName, ids: number[]): { plain: number; negative: number } =>
    ids.reduce((sum, id) => {
      const { plain, negative } = readings[side][id]!.instructions;
      return { plain: sum.plain + plain, negative: sum.negative + negative };
    }, { plain: 0, negative: 0 });
  const byClass = (told: Told[]): Told[][] =>
    [...new Set(told.map(({ duty }) => classOf(duty)))].map((duty) => told.filter((one) => classOf(one.duty) === duty));
  const spansOf = (told: Told[]): Span[] => told.map(({ segment, fact }) => span(segment, fact));

  pairs.forEach((pair, index) => {
    if (pair.original.length === 0 || pair.other.length === 0) return;
    const told = { original: toldIn('original', pair.original), other: toldIn('other', pair.other) };
    const orders = { original: instructionsIn('original', pair.original), other: instructionsIn('other', pair.other) };
    const unanswered = (side: SideName): Told[][] => {
      const [mine, theirs] = [orders[side], orders[opposite(side)]];
      return byClass(told[side].filter(({ duty }) => {
        if (told[opposite(side)].some((other) => sameDuty(duty, other.duty))) return false;
        // 'Keep the hall clear' and 'Do not smoke' oblige without a modal verb.
        if (duty === 'must') return theirs.plain <= mine.plain;
        return duty !== 'must not' || theirs.negative <= mine.negative;
      }));
    };
    const [lost, gained] = [unanswered('original'), unanswered('other')];
    const left = new Set(gained);
    const alone: Told[][] = [];
    const partnerOf = (from: Told[]): Told[] | undefined => [...left].find(([first]) => strengthOf(from[0]!, first!) === 'strong');
    // 'You'll need to apply' holds two duties, of which 'should' replaces the stricter one.
    for (const from of [...lost].sort((a, b) => Number(!partnerOf(a)) - Number(!partnerOf(b)))) {
      const to = partnerOf(from) ?? [...left][0];
      if (!to) {
        alone.push(from);
        continue;
      }
      left.delete(to);
      const [a, b] = [from[0]!, to[0]!];
      // 'Must' for 'must not' is a lost negative, which is reported as such.
      if (denied.has(index) && affirmed(a.duty) === affirmed(b.duty)) continue;
      drafts.push({
        check: 'obligation', change: 'changed', strength: strengthOf(a, b), basis: 'rules', pair: index,
        original: spansOf(from), other: spansOf(to), originalValue: a.fact.text, otherValue: b.fact.text,
      });
    }
    for (const [side, groups] of [['original', alone], ['other', [...left]]] as const) {
      for (const group of groups) {
        if (WEIGHTY.has(group[0]!.duty)) drafts.push(oneSided('obligation', side, index, spansOf(group), group[0]!.fact.text));
      }
    }
  });
  return drafts;
}
