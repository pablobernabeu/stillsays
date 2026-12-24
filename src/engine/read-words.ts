/** Reads negations, limits and, in English, what the reader must or may do. */
import type { Fact, LangCode } from './types.ts';
import type { Extractor } from './extractor.ts';
import { conditionWords, dutyWords, instructionPattern, plain } from './lexicon/index.ts';
import type { Beside, Hit, LimitSide, WordFinder } from './lexicon/index.ts';
import type { Duty, ObligationValue } from './lexicon/types.ts';
import { textDirection } from './text.ts';

// Limits ---------------------------------------------------------------------

const CLAUSE_END = /[.,;:!?،؛।۔]/u;

/** '4 tablets or more than that' sets no limit of its own. */
const RUNS_ON = /^\s*(?:than\b|\d)/iu;

/** '>38', '≤ 5' and '<=5' right before a figure. '->' and '>>' are arrows and quotation marks. */
const SIGN = /(?<![-=<>])([<>≤≥])=?\s?-?$/u;

type Stretch = Pick<Hit, 'start' | 'end'>;

function limitBeside(text: string, side: Beside<LimitSide> | undefined): (Stretch & { limit: LimitSide }) | undefined {
  const match = side?.pattern.exec(text);
  const limit = match ? side?.finder.meaning(plain(match[1] ?? '')) : undefined;
  return match && limit ? { limit, start: match.index, end: match.index + match[0].length } : undefined;
}

/**
 * True when the limit begins with the second half of a negation, as in French
 * 'ne prenez pas plus de 8'. That negation is counted on its own, so the
 * figure then belongs to 'plus de' and not to 'pas plus de'.
 */
function endsNegation(x: Extractor, start: number): boolean {
  const { strong, concord } = x.lexicon?.negation ?? {};
  const clause = x.before(start, 40).split(CLAUSE_END).at(-1) ?? '';
  return concord?.find(x.after(start, 12)).some((hit) => hit.start === 0) === true && strong !== undefined && strong.find(clause).length > 0;
}

/**
 * Marks the figures, dates and times that set a limit. Returns the phrases
 * that do so, since the 'no' of 'no more than' is not read as a negation.
 */
export function readLimits(x: Extractor): Stretch[] {
  const limits = x.lexicon?.limits;
  const mirrored = textDirection(x.lang) === 'rtl';
  const phrases: Stretch[] = [];
  for (const mention of x.mentions) {
    if (mention.atoms.length === 0 || mention.kind === 'phone' || mention.label) continue;
    const isMoment = mention.kind === 'date' || mention.kind === 'time';
    // The signs need no word list, so they are read in every language. In '9am > 5pm' the sign is an arrow.
    const sign = isMoment ? null : SIGN.exec(x.before(mention.from, 6));
    if (sign) {
      const limit = /[<≤]/.test(sign[1]!) ? 'most' : 'least';
      Object.assign(mention, { limit, limited: x.quote(mention.from - sign[0].length, mention.to), ...(mirrored ? { mirrored } : {}) });
      continue;
    }
    if (!limits) continue;
    const { before, after } = isMoment ? limits.moment : limits.figure;
    const lead = x.before(mention.from, 40);
    const ahead = limitBeside(lead, before);
    if (ahead) {
      const start = mention.from - lead.length + ahead.start;
      const limit = endsNegation(x, start) ? (ahead.limit === 'most' ? 'least' : 'most') : ahead.limit;
      Object.assign(mention, { limit, limited: x.quote(start, mention.to) });
      phrases.push({ start, end: mention.from });
      continue;
    }
    const to = Math.max(mention.to, mention.unitEnd ?? 0);
    const rest = x.after(to, 40);
    const behind = limitBeside(rest, after);
    if (!behind || RUNS_ON.test(rest.slice(behind.end))) continue;
    Object.assign(mention, { limit: behind.limit, limited: x.quote(mention.from, to + behind.end) });
    phrases.push({ start: to, end: to + behind.end });
  }
  return phrases;
}

// Negation -------------------------------------------------------------------

export interface Polarity {
  /** Negative words, one for each negation. */
  words: Fact[];
  /** Words that are themselves negative, such as 'unless', and phrases such as 'not just'. */
  mild: Fact[];
  /** How many of `words` are a form of 'without'. */
  without: number;
  /** Words that another language may put as a plain negation, such as 'unless' and 'unsafe'. */
  alike: number;
  /** Words that may stand in for a negation, such as 'avoid'. */
  soft: string[];
  /** Figures that are an upper limit: 'no more than 4' says what 'do not take more than 4' says. */
  capped: number;
}

const within = (hit: Stretch, others: Stretch[]): boolean =>
  others.some((other) => hit.start >= other.start && hit.end <= other.end);

function negationValue(word: string, lang: LangCode): string {
  if (lang !== 'en') return word;
  return word === 'cannot' || word.endsWith("n't") || /^(?:is|are|was|were|do|does|did|has|have|had|ca|wo|could|should|would)nt$/.test(word) ? 'not' : word;
}

export function readPolarity(x: Extractor, limited: Stretch[]): Polarity | undefined {
  const lists = x.lexicon?.negation;
  if (!lists) return undefined;
  const find = (finder: WordFinder<true> | undefined): Hit[] => finder?.find(x.text) ?? [];
  const neutral = find(lists.neutral);
  const closing = find(lists.closing).filter((hit) => /^\s*(?:[.,;:!?)؟،؛।۔»”]|$)/u.test(x.after(hit.end, 4)));
  const limits = find(lists.limits);
  const idioms = [...find(lists.idioms), ...closing, ...limits];
  // 'No 5' and 'No. 5' are addresses and item numbers.
  const isLabel = (hit: Hit): boolean => /^(?:no|non|n|nu)$/.test(hit.word) && /^\.?\s?\d/.test(x.after(hit.end, 4)) && x.lang !== 'es';
  const denies = (hit: Hit): boolean =>
    x.free(hit.start, hit.end) && !within(hit, idioms) && !within(hit, neutral) && !within(hit, limited) && !isLabel(hit);
  const verbal = find(lists.strong).filter(denies);
  const without = find(lists.without).filter(denies);
  // 'No vino nadie' denies once, and so does 'sin que nadie lo sepa'. Only
  // where no other word denies does the pronoun do the work.
  const answers = (hit: Hit): boolean =>
    without.some((other) => other.end <= hit.start && !CLAUSE_END.test(x.text.slice(other.end, hit.start)));
  const alone = verbal.length > 0 ? [] : find(lists.concord).filter((hit) => denies(hit) && !answers(hit)).slice(0, 1);
  const counted = [...verbal, ...alone, ...without].sort((a, b) => a.start - b.start);
  const others = (finder: WordFinder<true> | undefined): Hit[] =>
    find(finder).filter((hit) => x.free(hit.start, hit.end) && !within(hit, counted) && !within(hit, neutral));
  const facts = (hits: Hit[]): Fact[] =>
    hits.map((hit) => x.fact('negation', hit.start, hit.end, negationValue(hit.word, x.lang)));
  const alike = others(lists.alike);
  return {
    words: facts(counted),
    mild: facts([...alike, ...limits]),
    without: without.length,
    alike: alike.length + others(lists.opposites).length,
    soft: [...others(lists.soft), ...idioms].map(({ word }) => word),
    capped: x.mentions.filter(({ limit }) => limit === 'most').length,
  };
}

// Obligation -----------------------------------------------------------------

export interface DutyFact {
  duty: Duty;
  fact: Fact;
  /** True of 'can only enter with' and of 'must not enter without', which may say the same. */
  bounded: boolean;
}

const ONLY = /^\s+only\b|^[^.;:!?]*\bonly\s+(?:if|when|with|after|once|where)\b/i;
const UNLESS = /^[^.;:!?]*\b(?:unless|until|without|except|before)\b/i;

/** 'Cannot' denies a permission and 'must not' is an order, though both forbid. */
function valueOf(duty: Duty, word: string): ObligationValue {
  switch (duty) {
    case 'must not': return /^(?:must|shall|shan)/.test(word) ? 'must' : 'can';
    case 'should not': return 'should';
    case 'may not': return 'may';
    case 'will not': return 'will';
    default: return duty;
  }
}

export function readDuties(x: Extractor): DutyFact[] {
  if (x.lang !== 'en') return [];
  const finder = dutyWords();
  const dates = x.mentions.filter((mention) => mention.kind === 'date' && mention.firm);
  const duties: DutyFact[] = [];
  for (const hit of finder.find(x.text)) {
    const duty = finder.meaning(hit.word);
    if (!duty || dates.some((date) => hit.start < date.to && hit.end > date.from)) continue;
    const [before, after] = [x.before(hit.start), x.after(hit.end, 12)];
    const capital = /^\p{Lu}/u.test(x.text.slice(hit.start, hit.start + 1));
    // 'May' with a capital is a verb only when it opens a question or a wish.
    if (hit.word === 'may' && capital && !/^\s+(?:I|we|you|they|he|she|it|the)\b/.test(after)) continue;
    // 'Should you disagree' only means 'if'.
    if (hit.word === 'should' && capital && !x.text.trimEnd().endsWith('?')) continue;
    // 'We need to see your passport' asks more than it obliges.
    if (/^needs? to$/.test(hit.word) && /\bwe\s+(?:\p{L}+\s+)?$/iu.test(before)) continue;
    // 'the will of the people', 'a can of soup'.
    if (/^(?:will|can)$/.test(hit.word) && /\b(?:the|a|an|his|her|their|free|last)\s+$/i.test(before)) continue;
    // 'As soon as you can' gives no permission.
    if (hit.word === 'can' && /\bas\s+\p{L}+(?:\s+\p{L}+)?\s+as\s+(?:\p{L}+\s+)?$/iu.test(before)) continue;
    const bounded = (/ not$/.test(duty) ? UNLESS : ONLY).test(x.after(hit.end, 80));
    duties.push({ duty, bounded, fact: x.fact('obligation', hit.start, hit.end, valueOf(duty, hit.word)) });
  }
  return duties;
}

/** How many instructions stand without a modal verb. */
export interface Instructions {
  /** 'Send us the form', but not 'Please send us the form', which may only ask. */
  plain: number;
  /** 'Do not smoke' and 'Never leave a child alone'. */
  negative: number;
}

const PROHIBITION = /(?:^|[.;:,!?•–—]\s+|\b(?:and|or|but|then|also|so)\s+)(?:please\s+)?(?:do not|don't|never)\s+\p{L}/giu;

export function countInstructions(x: Extractor): Instructions {
  if (x.lang !== 'en') return { plain: 0, negative: 0 };
  return { plain: [...x.text.matchAll(instructionPattern())].length, negative: [...x.text.matchAll(PROHIBITION)].length };
}

export function readConditions(x: Extractor): Fact[] {
  if (x.lang !== 'en') return [];
  const finder = conditionWords();
  return finder.find(x.text).map((hit) => x.fact('condition', hit.start, hit.end, finder.meaning(hit.word) ?? hit.word));
}
