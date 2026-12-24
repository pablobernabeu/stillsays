import type { LangCode } from '../types.ts';
import { normalise, wordPattern, WORD_END, WORD_START } from '../text.ts';
import type { Unit } from '../units.ts';
import type { DayParts, Duty, Half, Lexicon, LimitWords, NegationWords } from './types.ts';
import { ar } from './ar.ts';
import { bn } from './bn.ts';
import { en, englishModals } from './en.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { hi } from './hi.ts';
import { it } from './it.ts';
import { pa, so } from './partial.ts';
import { pl } from './pl.ts';
import { pt } from './pt.ts';
import { ro } from './ro.ts';
import { tr } from './tr.ts';
import { uk } from './uk.ts';
import { ur } from './ur.ts';

const LEXICONS: Record<LangCode, Lexicon> = { ar, bn, en, es, fr, hi, it, pa, pl, pt, ro, so, tr, uk, ur };

export interface NumberWord {
  values: number[];
  /** True for cardinals, false for words with a second meaning. */
  known: boolean;
  /** The multiplier, for words such as 'thousand'. */
  scale?: number;
}

export interface Hit {
  start: number;
  end: number;
  /** The word without any joined prefix, in lower case. */
  word: string;
  /** The joined prefix, or an empty string. */
  prefix: string;
}

/** Signs that writers of other scripts keep in amounts such as '£125m'. */
const LATIN_SYMBOLS = { 1e3: 'k', 1e6: 'mn|m', 1e9: 'bn' };

/** Finds the words of one list and says what each stands for. */
export class WordFinder<T> {
  readonly #pattern: RegExp;
  readonly #exact = new Map<string, T>();
  readonly #open: [pattern: RegExp, meaning: T, length: number][] = [];

  constructor(entries: [list: string, meaning: T][], lang: LangCode, prefix = '') {
    const lists = entries.map(([list]) => list).filter((list) => list !== '');
    const body = wordPattern(lists.join('|'), lang);
    const lead = prefix === '' ? '()' : `(${prefix})`;
    this.#pattern = new RegExp(`${WORD_START}${lead}(${body})${WORD_END}`, 'giu');
    for (const [list, meaning] of entries) {
      for (const entry of list.split('|')) {
        if (/[*_~]/.test(entry)) {
          this.#open.push([new RegExp(`^(?:${wordPattern(entry, lang)})$`, 'iu'), meaning, entry.length]);
        } else if (entry !== '') {
          const key = plain(normalise(entry, lang).text);
          if (!this.#exact.has(key)) this.#exact.set(key, meaning);
        }
      }
    }
    // 'dwudziest*' must win over 'dwu*'.
    this.#open.sort((a, b) => b[2] - a[2]);
  }

  find(text: string): Hit[] {
    return Array.from(text.matchAll(this.#pattern), (match) => {
      const prefix = match[1] ?? '';
      return {
        start: match.index + prefix.length,
        end: match.index + match[0].length,
        word: plain(match[2] ?? ''),
        prefix,
      };
    });
  }

  meaning(word: string): T | undefined {
    const known = this.#exact.get(word);
    if (known !== undefined) return known;
    return this.#open.find(([pattern]) => pattern.test(word))?.[1];
  }
}

/** The form in which the finders know a word or a phrase. */
export function plain(word: string): string {
  return word.toLowerCase().replace(/[\s-]+/g, ' ');
}

/** Reads a phrase that has to stand right beside a figure. */
export interface Beside<T> {
  /** Tried on the text that ends, or begins, at the figure. */
  pattern: RegExp;
  finder: WordFinder<T>;
}

export type LimitSide = 'most' | 'least';

export interface CompiledHalf extends Omit<Half, 'before' | 'after'> {
  before?: RegExp;
  after?: RegExp;
}

type PolarityList = Exclude<keyof NegationWords, 'strong'>;

export interface CompiledLexicon {
  lexicon: Lexicon;
  numbers?: WordFinder<NumberWord>;
  /** Matches a multiplier directly after a figure. */
  scaleAfter?: RegExp;
  scaleOf: (word: string) => number | undefined;
  /** True for a short form such as 'm' or 'mill', which may also be a unit or the start of a name. */
  isShortScale: (word: string) => boolean;
  /** Matches the start of a word for a half, also where another word is joined to it, as in Ukrainian 'півтаблетки'. */
  half?: RegExp;
  /** Words for a group of so many, directly after a number. */
  groupAfter?: Beside<number>;
  months?: WordFinder<{ month: number; short: boolean }>;
  weekdays?: WordFinder<{ day: number; sure: boolean }>;
  unitAfter?: Beside<Unit[]>;
  /** Limits beside any figure, and those that count only beside a date or a time. */
  limits?: Record<'figure' | 'moment', { before?: Beside<LimitSide>; after?: Beside<LimitSide> }>;
  minusBefore?: RegExp;
  belowZero?: RegExp;
  halves: CompiledHalf[];
  /** True for a text that may hold one of the halves, which most do not. */
  mayHaveHalf?: RegExp;
  dayParts?: Partial<Record<'morning' | 'afternoon' | 'night', RegExp>> & { place: DayParts['place']; clock?: RegExp };
  negation?: { strong: WordFinder<true> } & Partial<Record<PolarityList, WordFinder<true>>>;
}

function compileNumbers(lexicon: Lexicon): WordFinder<NumberWord> | undefined {
  const words = new Map<string, NumberWord>();
  const add = (list: string, value: number, known: boolean, scale?: number): void => {
    for (const entry of list.split('|')) {
      const entered = words.get(entry);
      if (entered === undefined) words.set(entry, { values: [value], known, ...(scale === undefined ? {} : { scale }) });
      else if (!entered.values.includes(value)) entered.values.push(value);
    }
  };
  for (const [value, list] of Object.entries(lexicon.numbers ?? {})) add(list, Number(value), true);
  for (const [value, list] of Object.entries(lexicon.scales ?? {})) add(list, Number(value), false, Number(value));
  for (const [value, list] of Object.entries(lexicon.looseNumbers ?? {})) add(list, Number(value), false);
  if (words.size === 0) return undefined;
  return new WordFinder([...words], lexicon.lang, lexicon.joinedPrefix);
}

/** The lists keep the words for a half under 50, beside words such as 'fiftieth', which begin as 'fifty' does. */
function compileHalf({ lang, numbers, looseNumbers, joinedPrefix = '' }: Lexicon): RegExp | undefined {
  const words = looseNumbers?.[50]?.split('|') ?? [];
  const fifty = (numbers?.[50] ?? words[0] ?? '').slice(0, 3);
  const halves = words.filter((word) => !word.startsWith(fifty)).join('|');
  return halves === '' ? undefined : new RegExp(`${WORD_START}(?:${joinedPrefix})(?:${wordPattern(halves, lang)})`, 'iu');
}

/** Units by word, since 'pounds' is both money and weight. */
function compileUnits({ lang, units, joinedPrefix = '' }: Lexicon): Beside<Unit[]> | undefined {
  if (!units) return undefined;
  const words = new Map<string, Unit[]>();
  for (const [unit, list] of Object.entries(units) as [Unit, string][]) {
    for (const entry of list.split('|')) words.set(entry, [...(words.get(entry) ?? []), unit]);
  }
  // Romanian and Spanish put 'de' before some units: '20 de minute'.
  const body = wordPattern([...words.keys()].join('|'), lang);
  return {
    pattern: new RegExp(`^[\\s-]{0,2}(?:de\\s+)?(?:${joinedPrefix})(${body})${WORD_END}`, 'iu'),
    finder: new WordFinder([...words], lang),
  };
}

/** Small words that may stand between a limit and its figure: 'no later than the 5th'. */
const SMALL_WORDS = "(?:[\\s-]+[\\p{L}\\p{M}']{1,5}){0,2}[\\s-]*";
/** A noun or two may stand between a figure and the limit after it: '4 tablets or more'. */
const FEW_WORDS = "(?:[\\s-]+[\\p{L}\\p{M}']+){0,3}?[\\s-]+";

function compileLimits(lexicon: Lexicon, limits: LimitWords): CompiledLexicon['limits'] {
  const { lang, joinedPrefix = '' } = lexicon;
  const beside = (place: 'before' | 'after', lists: [string | undefined, LimitSide][], between: string): Beside<LimitSide> | undefined => {
    const given = lists.filter((entry): entry is [string, LimitSide] => entry[0] !== undefined);
    if (given.length === 0) return undefined;
    const body = wordPattern(given.map(([list]) => list).join('|'), lang);
    const pattern = place === 'before'
      ? `${WORD_START}(?:${joinedPrefix})(${body})(?:(?<=')|${WORD_END})${between}$`
      : `^${between}(${body})${WORD_END}`;
    return { pattern: new RegExp(pattern, 'iu'), finder: new WordFinder(given, lang) };
  };
  const both = (before: Beside<LimitSide> | undefined, after: Beside<LimitSide> | undefined) => ({
    ...(before ? { before } : {}), ...(after ? { after } : {}),
  });
  const { most, least, mostAfter, leastAfter, until, since, untilAfter, sinceAfter } = limits;
  const closely = '[\\s-]*';
  return {
    figure: both(
      beside('before', [[most, 'most'], [least, 'least']], SMALL_WORDS),
      beside('after', [[mostAfter, 'most'], [leastAfter, 'least']], FEW_WORDS),
    ),
    moment: both(
      beside('before', [[until, 'most'], [since, 'least'], [most, 'most'], [least, 'least']], SMALL_WORDS),
      beside('after', [[untilAfter, 'most'], [sinceAfter, 'least'], [mostAfter, 'most'], [leastAfter, 'least']], closely),
    ),
  };
}

function compileTimes(lexicon: Lexicon): Pick<CompiledLexicon, 'halves' | 'mayHaveHalf' | 'dayParts'> {
  const { lang, halves = [], dayParts } = lexicon;
  const before = (list: string): RegExp => new RegExp(`${WORD_START}(?:${wordPattern(list, lang)})[\\s-]+$`, 'iu');
  const after = (list: string): RegExp => new RegExp(`^[\\s-]+(?:${wordPattern(list, lang)})${WORD_END}`, 'iu');
  const all = halves.map((half) => half.before ?? half.after).join('|');
  const part = (list: string): RegExp =>
    dayParts?.place === 'before'
      ? new RegExp(`${WORD_START}(?:${wordPattern(list, lang)})(?:\\s+[\\p{L}\\p{M}]{1,5})?\\s+$`, 'iu')
      : new RegExp(`^,?\\s+(?:${wordPattern(list, lang)})${WORD_END}`, 'iu');
  return {
    halves: halves.map((half) => ({
      adds: half.adds, ...(half.clock ? { clock: true } : {}),
      ...(half.before === undefined ? {} : { before: before(half.before) }),
      ...(half.after === undefined ? {} : { after: after(half.after) }),
    })),
    ...(all === '' ? {} : { mayHaveHalf: new RegExp(`${WORD_START}(?:${wordPattern(all, lang)})`, 'iu') }),
    ...(dayParts
      ? {
          dayParts: {
            place: dayParts.place, morning: part(dayParts.morning), afternoon: part(dayParts.afternoon),
            ...(dayParts.night === undefined ? {} : { night: part(dayParts.night) }),
            ...(dayParts.clock === undefined ? {} : { clock: new RegExp(`(?:^|\\s)(?:${wordPattern(dayParts.clock, lang)})(?:\\s|$)`, 'iu') }),
          },
        }
      : {}),
  };
}

function compileNegation({ lang, negation, joinedPrefix }: Lexicon): CompiledLexicon['negation'] {
  if (!negation) return undefined;
  const finder = (list: string): WordFinder<true> => new WordFinder([[list, true]], lang, joinedPrefix);
  const compiled: CompiledLexicon['negation'] = { strong: finder(negation.strong) };
  for (const [name, list] of Object.entries(negation) as [keyof NegationWords, string][]) compiled[name] = finder(list);
  return compiled;
}

function compile(lexicon: Lexicon): CompiledLexicon {
  const { lang, joinedPrefix, months, weekdays, looseWeekdays = [], groups, limits, minus, belowZero } = lexicon;
  const scales = [...Object.entries(lexicon.scales ?? {}), ...Object.entries(lexicon.scaleSymbols ?? LATIN_SYMBOLS)];
  const shortScales = new Set(Object.values(lexicon.scaleSymbols ?? LATIN_SYMBOLS).flatMap((list) => list.split('|')));
  const compiled: CompiledLexicon = {
    lexicon, scaleOf: () => undefined, isShortScale: (word) => shortScales.has(plain(word)), ...compileTimes(lexicon),
  };
  const numbers = compileNumbers(lexicon);
  if (numbers) compiled.numbers = numbers;
  const half = compileHalf(lexicon);
  if (half) compiled.half = half;
  if (lexicon.scales || lexicon.scaleSymbols) {
    const finder = new WordFinder(
      scales.map(([value, list]): [string, number] => [list, Number(value)]),
      lang,
    );
    compiled.scaleOf = (word) => finder.meaning(plain(word));
    const body = wordPattern(scales.map(([, list]) => list).join('|'), lang);
    compiled.scaleAfter = new RegExp(`[\\s-]*(?:de\\s+)?(${body})(?!\\p{L}|\\p{M})`, 'iuy');
  }
  if (groups) {
    const entries = Object.entries(groups).map(([size, list]): [string, number] => [list, Number(size)]);
    const body = wordPattern(entries.map(([list]) => list).join('|'), lang);
    compiled.groupAfter = {
      pattern: new RegExp(`^[\\s-]+(?:de\\s+)?(?:${joinedPrefix ?? ''})(${body})${WORD_END}`, 'iu'), finder: new WordFinder(entries, lang),
    };
  }
  if (months) {
    const entries = months.flatMap((list, index) =>
      list.split('|').map((name, position): [string, { month: number; short: boolean }] => [
        name,
        { month: index + 1, short: position > 0 && name.length <= 4 },
      ]),
    );
    compiled.months = new WordFinder(entries, lang, joinedPrefix);
  }
  if (weekdays) {
    const entries = [weekdays, looseWeekdays].flatMap((days, position) =>
      days.map((list, index): [string, { day: number; sure: boolean }] => [list, { day: index + 1, sure: position === 0 }]),
    );
    compiled.weekdays = new WordFinder(entries, lang, joinedPrefix);
  }
  const unitAfter = compileUnits(lexicon);
  if (unitAfter) compiled.unitAfter = unitAfter;
  if (limits) compiled.limits = compileLimits(lexicon, limits);
  if (minus) compiled.minusBefore = new RegExp(`${WORD_START}(?:${wordPattern(minus, lang)})\\s+$`, 'iu');
  if (belowZero) compiled.belowZero = new RegExp(`${WORD_START}(?:${wordPattern(belowZero, lang)})${WORD_END}`, 'iu');
  const negation = compileNegation(lexicon);
  if (negation) compiled.negation = negation;
  return compiled;
}

/**
 * Month names that the browser or Node knows for a language without a word
 * list of its own. They let a date such as '3. Mai 2027' be read as one, and
 * each counts only beside a day or a year.
 */
export function knownMonths(lang: LangCode): string[] | undefined {
  try {
    // Persian and Thai would otherwise follow their own calendars.
    const locale = `${lang}-u-ca-gregory-nu-latn`;
    if (Intl.DateTimeFormat.supportedLocalesOf(locale).length === 0) return undefined;
    const alone = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    const dated = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', timeZone: 'UTC' });
    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(Date.UTC(2026, index, 15));
      const within = dated.formatToParts(date).find((part) => part.type === 'month')?.value ?? '';
      return [...new Set([alone.format(date), within])].filter((name) => /^[\p{L}\p{M}' ]{3,}$/u.test(name)).join('|');
    });
    return months.every((names) => names !== '') ? months : undefined;
  } catch {
    // A malformed language code should not stop the comparison.
    return undefined;
  }
}

const EVERY_MONTH = Array.from({ length: 12 }, (_, index) => index + 1);

function monthsOnly(lang: LangCode): CompiledLexicon | undefined {
  const months = knownMonths(lang);
  return months && compile({ lang, months, ambiguousMonths: EVERY_MONTH });
}

const compiledLexicons = new Map<LangCode, CompiledLexicon | undefined>();

/** Base language of a code such as 'pt-BR'. */
export function baseLanguage(lang: LangCode): LangCode {
  return lang.toLowerCase().split(/[-_]/)[0] ?? lang;
}

/** The tested word lists of a language. */
export function lexiconFor(lang: LangCode): CompiledLexicon | undefined {
  const code = baseLanguage(lang);
  return LEXICONS[code] ? anyLexiconFor(code) : undefined;
}

/** The same, or no more than the names of the months for a language without tested lists. */
export function anyLexiconFor(lang: LangCode): CompiledLexicon | undefined {
  const code = baseLanguage(lang);
  if (compiledLexicons.has(code)) return compiledLexicons.get(code);
  const lexicon = LEXICONS[code];
  const compiled = lexicon ? compile(lexicon) : monthsOnly(code);
  compiledLexicons.set(code, compiled);
  return compiled;
}

let duties: WordFinder<Duty> | undefined;
let conditions: WordFinder<string> | undefined;
let instruction: RegExp | undefined;

/** English phrases that oblige, allow or forbid, such as 'must' and 'do not have to'. */
export function dutyWords(): WordFinder<Duty> {
  duties ??= new WordFinder(
    Object.entries(englishModals.duties).map(([value, list]): [string, Duty] => [list, value as Duty]),
    'en',
  );
  return duties;
}

/** A verb that opens a sentence or a clause: 'Send us the form', 'If you feel ill, stay at home'. */
export function instructionPattern(): RegExp {
  const lead = String.raw`(?:^|[.;:,!?•–—]\s+|(?<!please[^.;:]*)\b(?:and|or|but|then|also|so)\s+)(?:(?:then|also|always|just|instead|only)\s+)?`;
  // 'Contact details' and 'Work starts on Monday' open with a noun.
  const noun = String.raw`\s+(?:is|are|was|were|has|will|can|may|must|should|starts?|begins?|ends?|details|days?|hours?|results?|times?|numbers?)\b`;
  instruction ??= new RegExp(`${lead}(?:${englishModals.instructions})(?=\\s|[.,;:!]|$)(?!${noun})`, 'giu');
  return instruction;
}

/** English words that set a condition or a limit, such as 'unless'. */
export function conditionWords(): WordFinder<string> {
  conditions ??= new WordFinder(
    Object.entries(englishModals.conditions).map(([value, list]): [string, string] => [list, value]),
    'en',
  );
  return conditions;
}

export interface LexiconSupport {
  lang: LangCode;
  /** Cardinal number words, from three upwards. */
  numberWords: boolean;
  months: boolean;
  negation: boolean;
  obligation: boolean;
}

export function lexiconLanguages(): LexiconSupport[] {
  return Object.values(LEXICONS).map((lexicon) => ({
    lang: lexicon.lang,
    numberWords: lexicon.numbers !== undefined,
    months: lexicon.months !== undefined,
    negation: lexicon.negation !== undefined,
    obligation: lexicon.lang === 'en',
  }));
}
