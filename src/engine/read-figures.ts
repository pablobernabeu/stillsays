/** Reads figures with their units, number words and Roman numerals. */
import type { FactKind, LangCode } from './types.ts';
import { atom } from './extractor.ts';
import type { Extractor, Mention } from './extractor.ts';
import { FIGURE, FRACTION_SIGNS, figureText, fractionValue, readFigure, romanValue, slashedFraction } from './figures.ts';
import { plain } from './lexicon/index.ts';
import type { Hit, NumberWord } from './lexicon/index.ts';
import { wordPattern, WORD_END } from './text.ts';
import { currencyOf, isTemperature, symbolAt } from './units.ts';
import type { Unit } from './units.ts';

const CURRENCY_BEFORE = /(?:(?:(?<!\p{L})\p{L}{1,2})?\$|[£€₹¥₨₺₴]|(?<!\p{L})(?:Rs\.?|PKR|GBP|EUR|USD|INR|CHF|zł))\s?$/iu;
const CURRENCY_AFTER = /^\s?(?:[£€$₹¥₺₴]|(?:GBP|EUR|USD|INR|PKR)(?![\p{L}]))/iu;

// Units ----------------------------------------------------------------------

/** The unit that stands right after a position, as a word or as a sign. */
function unitAt(x: Extractor, at: number): { units: Unit[]; end: number } | undefined {
  const words = x.lexicon?.unitAfter;
  const match = words?.pattern.exec(x.after(at, 40));
  const word = match ? { units: words?.finder.meaning(plain(match[1] ?? '')) ?? [], end: at + match[0].length } : undefined;
  const symbol = symbolAt(x.text, at);
  if (!word || !symbol) return word ?? symbol;
  return symbol.end > word.end ? symbol : word;
}

/** A small word or a dash that joins the two ends of a range. */
const RANGE = /^\s?(?:[-–—]|\p{L}{1,3})\s?$/u;

/** '3 to 5 days' gives the unit of its first figure with the second. */
function shareUnits(x: Extractor, mentions: Mention[]): void {
  for (let i = mentions.length - 2; i >= 0; i -= 1) {
    const [here, next] = [mentions[i]!, mentions[i + 1]!];
    const [own, after] = [here.atoms[0], next.atoms[0]];
    if (!own || !after || own.units.length > 0 || after.units.length === 0 || own.code !== undefined) continue;
    if (RANGE.test(x.text.slice(here.to, next.from))) own.units = after.units;
  }
}

function hasMinus(x: Extractor, start: number, units: Unit[]): boolean {
  const { minusBefore, limits } = x.lexicon ?? {};
  // French 'moins 18 degrés' is a frost, and 'au moins 18 degrés' a limit.
  if ((isTemperature(units) || /\bminus\s+$/i.test(x.before(start, 8))) && minusBefore?.test(x.before(start)) && !limits?.figure.before?.pattern.test(x.before(start))) return true;
  const lead = x.before(start, 3);
  // A dash that opens a list item or joins two figures is no minus.
  if (!/(?:^|[\s(:])[-–]$/u.test(lead) || /\d\s?[-–]$/u.test(lead)) return false;
  return start > 1 || isTemperature(units);
}

// Figures --------------------------------------------------------------------

interface PendingFigure {
  mention: Mention;
  start: number;
  end: number;
  scale: number;
}

interface Scaled {
  scale: number;
  word: string;
  end: number;
}

function scaleAt(x: Extractor, at: number): Scaled | undefined {
  const pattern = x.lexicon?.scaleAfter;
  if (!pattern) return undefined;
  pattern.lastIndex = at;
  const match = pattern.exec(x.text);
  const scale = match?.[1] === undefined ? undefined : x.lexicon?.scaleOf(match[1]);
  if (!match || scale === undefined || !x.free(at, at + match[0].length)) return undefined;
  return { scale, word: match[1] ?? '', end: at + match[0].length };
}

/** 'lakh', 'mil millones' or 'lakh crore' after a figure. */
function scalesAt(x: Extractor, at: number): Scaled | undefined {
  const first = scaleAt(x, at);
  if (!first) return undefined;
  const second = scaleAt(x, first.end);
  return second && second.scale > first.scale ? { ...second, scale: first.scale * second.scale } : first;
}

/** 'm' is also the sign for metres, and 'Mill' begins many a street. Only money settles it. */
function isDoubtful(x: Extractor, { word }: Scaled): boolean {
  return x.lexicon?.isShortScale(word) === true && (word.length === 1 || word === 'mi' || /^\p{Lu}/u.test(word));
}

function tokenAt(x: Extractor, at: number): string {
  FIGURE.lastIndex = at;
  return FIGURE.exec(x.text)?.[0] ?? '';
}

/** Finds a ')' after a figure that closes nothing: '2)' before an item, which another language may write as 'ii)'. */
function itemLabels(x: Extractor): (start: number, end: number) => boolean {
  let [scanned, depth] = [0, 0];
  return (start, end) => {
    for (; scanned < start; scanned += 1) {
      if (x.text[scanned] === '(') depth += 1;
      else if (x.text[scanned] === ')') depth -= 1;
    }
    return x.text[end] === ')' && /(?:^|\s)$/.test(x.before(start, 1)) && depth <= 0;
  };
}

/** '1.1 The tenant', '2. Pay the fee' and 'Step 3: Sign the form'. */
const CLAUSE = /^\s*(?:\(?\d{1,2}(?:\.\d{1,2}){0,3}[.)]|\d{1,2}(?:\.\d{1,2}){1,3})(?=\s+["'“‘«¿¡(]?[\p{Lu}\p{Lo}])/u;
const STEP = /^\s*(?:step|part|section|stage|question|chapter|annex|appendix|clause|rule|point|item)\s\d{1,2}(?=\s?[:.–-]\s)/iu;

function labelEnd(x: Extractor): number {
  const match = CLAUSE.exec(x.text) ?? (x.lang === 'en' ? STEP.exec(x.text) : null);
  return match ? match[0].length : 0;
}

interface Marks {
  percentAfter: RegExp;
  percentBefore: RegExp;
  moneyAfter: RegExp | undefined;
}

const marksOf = new Map<LangCode, Marks>();

/** Patterns for per cent and money, kept for each language. */
function marksFor(x: Extractor): Marks {
  const known = marksOf.get(x.lang);
  if (known) return known;
  const { percent, currencies } = x.lexicon?.lexicon ?? {};
  const marks: Marks = {
    percentAfter: new RegExp(`^\\s?(?:%|‰${percent ? `|-?(?:${wordPattern(percent, x.lang)})${WORD_END}` : ''})`, 'iu'),
    percentBefore: new RegExp(`(?:%${x.lang === 'tr' && percent ? `|(?:${wordPattern(percent, x.lang)})` : ''})\\s?$`, 'iu'),
    moneyAfter: currencies ? new RegExp(`^[\\s-]{0,2}(?:de\\s+)?(?:${wordPattern(currencies, x.lang)})${WORD_END}`, 'iu') : undefined,
  };
  marksOf.set(x.lang, marks);
  return marks;
}

const FRACTION_AT = new RegExp(`^\\s?([${FRACTION_SIGNS}])`, 'u');
const FIGURE_START = new RegExp(`(?<!\\d)\\d|[${FRACTION_SIGNS}]`, 'gu');

const mayShareScale = (gap: string): boolean => gap.length <= 12 && /^[\s–—-]*(?:[\p{L}\p{M}]+\s*)?[£€$₹]?\s*$/u.test(gap);

const withScale = (values: number[], scale: number): number[] => [...values, ...values.map((value) => value * scale)];

export function readFigures(x: Extractor): void {
  const decimal = x.lexicon?.lexicon.decimal;
  const strict = x.lang === 'en';
  const { percentAfter, percentBefore, moneyAfter } = marksFor(x);
  const isItemLabel = itemLabels(x);
  const numbered = labelEnd(x);
  const figures: PendingFigure[] = [];
  const moneyAt = (at: number): RegExpExecArray | undefined => {
    const rest = x.after(at, 24);
    return CURRENCY_AFTER.exec(rest) ?? moneyAfter?.exec(rest) ?? undefined;
  };

  let passed = 0;
  for (const match of x.text.matchAll(FIGURE_START)) {
    const at = match.index;
    if (at < passed || !x.free(at, at + 1)) continue;
    const token = /\d/.test(match[0]) ? tokenAt(x, at) : '';
    let { values, split } = token === '' ? { values: [] as number[], split: [] as number[] } : readFigure(token, decimal, strict);
    let end = at + token.length;
    const fraction = FRACTION_AT.exec(x.after(end, 2));
    const slashed = token === '' ? undefined : slashedFraction(x.after(at, 12));
    if (fraction) {
      // A part may stand for a percentage, since 'half' is also 50 per cent.
      const part = fractionValue(fraction[1] ?? '') ?? 0;
      values = token === '' ? [part, part * 100] : values.map((value) => value + part);
      end += fraction[0].length;
    } else if (slashed && x.free(at, at + slashed.length)) {
      values = slashed.value < 1 ? [slashed.value, slashed.value * 100] : [slashed.value];
      split = slashed.split;
      end = at + slashed.length;
    }
    if (!x.free(at, end)) continue;

    // '25 m2' is written with a raised 2 as well.
    if (/^[23]$/.test(token) && /(?<!\p{L})[ckm]?m$/u.test(x.before(at, 4))) continue;

    const unscaled = values;
    const scaled = scalesAt(x, end);
    const moneyBefore = CURRENCY_BEFORE.exec(x.before(at));
    let scale = 1;
    if (scaled && values.length > 0) {
      scale = scaled.scale;
      const full = values.map((value) => value * scaled.scale);
      const doubtful = isDoubtful(x, scaled) && !moneyBefore && !moneyAt(scaled.end);
      values = doubtful ? [...values, ...full] : full;
      if (!doubtful) end = scaled.end;
      // '14 crore 20 lakh' is one amount.
      while (!doubtful) {
        const gap = /^\s+(?=\d)/.exec(x.after(end, 3));
        const next = gap ? tokenAt(x, end + gap[0].length) : '';
        const more = gap && next !== '' ? scalesAt(x, end + gap[0].length + next.length) : undefined;
        if (!gap || !more || more.scale >= scale || isDoubtful(x, more)) break;
        const extra = readFigure(next, decimal, strict).values[0] ?? 0;
        values = values.map((value) => value + extra * more.scale);
        scale = more.scale;
        end = more.end;
      }
    }

    let start = at;
    let kind: FactKind = 'number';
    let value = values[0] === undefined ? token : figureText(values[0]);
    let units: Unit[] = [];
    let unitEnd: number | undefined;
    const rest = x.after(end, 24);
    const percentMatch = percentAfter.exec(rest);
    const moneyMatch = moneyAt(end);
    const lead = percentBefore.exec(x.before(at));
    const pence = strict ? /^p(?![\p{L}\d])/u.exec(rest) : null;
    const suffix = strict ? /^(?:st|nd|rd|th)(?![\p{L}\d])/iu.exec(rest) : /^[ºª]/u.exec(rest);
    const decade = /^'?s(?![\p{L}\d])/u.exec(rest);
    const code = /(?<![\p{L}\p{N}])[A-Za-z]{1,5}$/u.exec(x.before(at, 8));
    if (percentMatch || lead) {
      kind = 'percentage';
      units = ['percent'];
      value += '%';
      end += percentMatch?.[0].length ?? 0;
      if (!percentMatch && lead) start -= lead[0].length;
    } else if (moneyBefore || moneyMatch) {
      kind = 'money';
      units = currencyOf((moneyBefore ?? moneyMatch)![0]);
      if (units.length === 0) units = unitAt(x, end)?.units ?? [];
      if (moneyBefore) start -= moneyBefore[0].length;
      if (moneyMatch) end += moneyMatch[0].length;
    } else if (pence && scale === 1) {
      kind = 'money';
      units = ['penny'];
      values = [...values, ...values.map((pennies) => pennies / 100)];
      value = figureText((values[0] ?? 0) / 100);
      end += 1;
    } else if (decade && strict) {
      const year = values[0] ?? 0;
      values = year < 100 ? [year, 1900 + year, 2000 + year] : [year, year % 100];
      value += 's';
      end += decade[0].length;
    } else if (suffix) {
      end += suffix[0].length;
    } else if (code && x.free(at - code[0].length, at)) {
      // Names such as 'Covid19', whose small letters may change with the language.
      start -= code[0].length;
      const tail = /^(?:[A-Za-z]{1,3}\d+)+(?![\p{L}\p{N}])/u.exec(x.after(end, 12));
      if (tail) {
        split = [...values, ...(tail[0].match(/\d+/g) ?? []).map(Number)];
        values = [];
        end += tail[0].length;
      }
      value = x.text.slice(start, end).toUpperCase();
    } else {
      const unit = unitAt(x, end);
      if (unit) ({ units, end: unitEnd } = unit);
    }
    if (!x.free(start, end)) start = at;

    const parts = split.length > 0 ? split : /^\d{1,2}[.]\d{2}$/.test(token) ? token.split('.').map(Number) : [];
    const label = end <= numbered && units.length === 0 && scale === 1;
    const firm = !label && (token.length > 2 || !isItemLabel(start, end));
    const single = atom('figure', values, {
      split: parts, unscaled: scale === 1 ? [] : unscaled, firm, units, minus: start === at || kind === 'money' ? hasMinus(x, start, units) : false,
    });
    const clock = /^([01]?\d|2[0-3])[.,]([0-5]\d)$/.exec(token);
    if (clock) single.clock = Number(clock[1]) * 60 + Number(clock[2]);
    const short = /(?:^|[\s(])'$/u.test(x.before(at)) || /(?:19|20)\d{2}\s?[/–-]\s?$/u.test(x.before(at));
    if (short && /^\d{2}$/.test(token)) single.values = [...values, 1900 + Number(token), 2000 + Number(token)];
    const atoms = values.length > 0 ? [single] : split.map((part) => atom('figure', [part], { firm }));
    const mention = x.add(kind, start, end, value, atoms);
    if (unitEnd !== undefined) x.measure(mention, unitEnd);
    if (label) mention.label = true;
    figures.push({ mention, start: at, end, scale });
    passed = end;
  }

  shareUnits(x, figures.map(({ mention }) => mention));
  // '3 to 5 million' gives its first figure without the multiplier.
  figures.forEach((figure, index) => {
    const next = figures[index + 1];
    const first = figure.mention.atoms[0];
    if (!next || !first || figure.scale !== 1 || next.scale === 1) return;
    if (mayShareScale(x.text.slice(figure.end, next.start))) first.values = withScale(first.values, next.scale);
  });
}

// Number words ---------------------------------------------------------------

function placeOf(value: number, lang: LangCode): number {
  if (value >= 1000) return 1000;
  if (value % 100 === 0) return 100;
  // Turkish says 'ten two' for twelve.
  if (value > 10 || lang === 'tr') return value % 10 === 0 ? 10 : 1;
  return 1;
}

/** Joins 'two', 'hundred', 'and', 'six' into 206. */
class NumberPhrase {
  start: number;
  end: number;
  known = false;
  /** The multiplier that closes the phrase, such as a million, or 1. */
  scale = 1;
  #total = 0;
  #current = 0;
  #place = Number.POSITIVE_INFINITY;
  /** Values of a word that stands alone and has several meanings. */
  #alone: number[] | undefined;
  readonly #lang: LangCode;

  constructor(hit: Hit, word: NumberWord, lang: LangCode) {
    this.#lang = lang;
    this.start = hit.start;
    this.end = hit.end;
    this.#take(hit, word);
    this.#alone = word.values;
  }

  get value(): number {
    return this.#total + this.#current;
  }

  get values(): number[] {
    return this.#alone ?? [this.value];
  }

  /** Adds the next word, or returns false when it begins another number. */
  extend(hit: Hit, word: NumberWord): boolean {
    const half = this.#alone?.includes(50) === true && !this.known && word.scale !== undefined && word.scale >= 1000;
    if (half) {
      this.#current = 0.5;
    } else if (!this.#fits(hit, word)) {
      return false;
    }
    this.#alone = undefined;
    this.#take(hit, word);
    this.end = hit.end;
    return true;
  }

  #fits(hit: Hit, word: NumberWord): boolean {
    if (this.#alone && this.#alone.length > 1) return false;
    if (word.scale !== undefined) return word.scale === 100 ? this.#current > 0 && this.#current < 100 : this.#current > 0;
    const [value] = word.values;
    if (value === undefined || word.values.length > 1 || value === 0 || !Number.isInteger(value)) return false;
    if (value < this.#place) return true;
    // Arabic says 'five and twenty'.
    return hit.prefix.startsWith('و') && this.#current < 10 && value >= 20 && value <= 90;
  }

  #take(hit: Hit, word: NumberWord): void {
    this.known ||= word.known;
    this.end = hit.end;
    this.scale = word.scale !== undefined && word.scale >= 1000 ? word.scale : 1;
    if (word.scale === 100) {
      this.#current = (this.#current === 0 ? 1 : this.#current) * 100;
      this.#place = 100;
    } else if (word.scale !== undefined) {
      this.#total += (this.#current === 0 ? 1 : this.#current) * word.scale;
      this.#current = 0;
      this.#place = word.scale;
    } else {
      const value = word.values[0] ?? 0;
      this.#current += value;
      this.#place = placeOf(value, this.#lang);
    }
  }
}

function numberPhrases(x: Extractor): NumberPhrase[] {
  const finder = x.lexicon?.numbers;
  if (!finder) return [];
  const joiner = x.lexicon?.lexicon.numberJoiner;
  const gapPattern = new RegExp(`^[\\s-]*(?:(?:${joiner === undefined ? 'a' : `a|${wordPattern(joiner, x.lang)}`})[\\s-]+)?$`, 'iu');
  const phrases: NumberPhrase[] = [];
  for (const hit of finder.find(x.text)) {
    const word = finder.meaning(hit.word);
    // Polish 'piątek' is Friday, though it begins like 'fifth'.
    if (!word || !x.free(hit.start, hit.end) || x.lexicon?.weekdays?.meaning(hit.word)?.sure) continue;
    const phrase = phrases.at(-1);
    const follows = phrase !== undefined && gapPattern.test(x.text.slice(phrase.end, hit.start - hit.prefix.length));
    if (!follows || !phrase.extend(hit, word)) phrases.push(new NumberPhrase(hit, word, x.lang));
  }
  return phrases;
}

export function readNumberWords(x: Extractor): void {
  const smallest = x.lexicon?.lexicon.smallestRaised ?? 3;
  const { groupAfter } = x.lexicon ?? {};
  const { percentAfter } = marksFor(x);
  const phrases = numberPhrases(x);
  const mentions = phrases.map(({ start, end, values, known, scale }, index) => {
    const first = values[0] ?? 0;
    const sure = known && first >= smallest;
    const percent = percentAfter.test(x.after(end, 24));
    const unit = percent ? undefined : unitAt(x, end);
    const units: Unit[] = percent ? ['percent'] : (unit?.units ?? []);
    const part = atom('figure', [...values], { digits: false, firm: sure, known, units, minus: hasMinus(x, start, units) });
    if (!known && (first === 50 || first === 30) && x.lexicon?.half?.test(x.text.slice(start, end))) part.half = true;
    const group = groupAfter?.pattern.exec(x.after(end));
    const size = group ? groupAfter?.finder.meaning(plain(group[1] ?? '')) : undefined;
    if (size !== undefined) part.values.push(first * size);
    // 'Two to three million' gives its first number without the multiplier.
    const next = phrases[index + 1];
    if (next && scale === 1 && next.scale > 1 && first < 1000 && mayShareScale(x.text.slice(end, next.start))) {
      part.values = withScale(part.values, next.scale);
    }
    const mention = x.note('number', start, end, figureText(first), [part]);
    if (unit) x.measure(mention, unit.end);
    return mention;
  });
  shareUnits(x, mentions);
  if (x.lang === 'en') readArticles(x);
}

const PER = /(?:once|twice|times|minutes|hours|days|weeks|months)\s$/i;

/** 'A week' can stand for '7 days', though the article alone says nothing. */
function readArticles(x: Extractor): void {
  for (const match of x.text.matchAll(/(?<![\p{L}\p{N}])an?(?=\s)/giu)) {
    const end = match.index + match[0].length;
    const unit = unitAt(x, end);
    // In '38 weeks a year' and '£100 a week' it means 'in each'.
    if (!unit || PER.test(x.before(match.index)) || x.mentions.some((mention) => (mention.unitEnd ?? mention.to) === match.index - 1)) continue;
    x.measure(x.note('number', match.index, end, '1', [atom('figure', [1], { digits: false, firm: false, known: false, units: unit.units })]), unit.end);
  }
}

/** Centuries and monarchs: 'siglo XXI' for 'the 21st century'. */
export function readRomanNumerals(x: Extractor): void {
  for (const match of x.text.matchAll(/(?<![\p{L}\p{M}\p{N}.])([IVXLC]{2,}|[VX])(?:e|ème|er)?(?![\p{L}\p{M}\p{N}])/gu)) {
    const value = romanValue(match[1] ?? '');
    const end = match.index + (match[1] ?? '').length;
    if (value === undefined || !x.free(match.index, end)) continue;
    x.note('number', match.index, end, String(value), [atom('figure', [value], { digits: false, firm: false, known: false })]);
  }
}
