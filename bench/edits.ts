/**
 * Changes one fact in one sentence. Each edit returns the new sentence and
 * what was changed, or nothing when the sentence holds no such fact.
 */

import type { LangCode } from '../src/engine/types.ts';
import { digitValue } from './corpora.ts';
import { negationCues, type CueRule } from './negation-cues.ts';
import type { Random } from './random.ts';

export interface Edit {
  text: string;
  from: string;
  to: string;
}

/**
 * What the other version says at that place: the same sentence in a
 * translation, or the whole other text where the sentences are numbered
 * apart. The edits added for 0.2.0 use it to make sure that the fact they
 * change stands on both sides, so that the change is a real disagreement.
 */
export interface Partner {
  text: string;
  lang: LangCode;
}

export type SentenceEdit = (text: string, lang: LangCode, random: Random, partner?: Partner) => Edit | undefined;

function replaceAt(text: string, start: number, from: string, to: string): Edit | undefined {
  return from === to ? undefined : { text: text.slice(0, start) + to + text.slice(start + from.length), from, to };
}

/** Replaces one match, chosen at random, unless `accept` turns it down. */
function replaceOne(
  text: string,
  pattern: RegExp,
  random: Random,
  change: (match: RegExpMatchArray) => string | undefined,
): Edit | undefined {
  for (const match of random.sample([...text.matchAll(pattern)], Infinity)) {
    const to = change(match);
    const edit = to === undefined ? undefined : replaceAt(text, match.index!, match[0], to);
    if (edit) return edit;
  }
  return undefined;
}

// Figures ---------------------------------------------------------------------

/** A place that looks like a web or email address. */
const ADDRESS = /\S*(?:www\.|https?:|@)\S*|\b[\w-]+\.(?:com|org|net|uk|gov|eu)\b\S*/gi;

interface Figure {
  start: number;
  digits: number[];
  text: string;
  /** False for a part of a longer figure such as 1,500 or 2.5. */
  alone: boolean;
}

/**
 * Digits that stand for an amount. Names such as COVID-19 or H1N1, clock
 * times, addresses and years are left to the other edits.
 */
function figuresIn(text: string): Figure[] {
  const addresses = [...text.matchAll(ADDRESS)].map((match) => [match.index, match.index + match[0].length] as const);
  return [...text.matchAll(/\p{Nd}+/gu)].flatMap((match) => {
    const [start, end] = [match.index, match.index + match[0].length];
    const [before, after] = [text.slice(0, start), text.slice(end)];
    if (addresses.some(([from, to]) => start < to && end > from)) return [];
    if (/[A-Za-z_][-–‑]?$|\p{Nd}:$/u.test(before) || /^(?:[A-Za-z]|:\p{Nd})/u.test(after)) return [];
    const digits = Array.from(match[0], digitValue);
    const alone = !/\p{Nd}[.,٫٬'’\s]$/u.test(before) && !/^[.,٫٬'’\s]\p{Nd}/u.test(after);
    const value = Number(digits.join(''));
    if (alone && digits.length === 4 && value >= 1500 && value <= 2100) return [];
    return [{ start, digits, text: match[0], alone }];
  });
}

/** Writes digits in the script of `model`, such as ۵ beside ۴. */
function inScriptOf(model: string, digits: number[]): string {
  const first = Array.from(model)[0]!;
  const zero = first.codePointAt(0)! - digitValue(first);
  return digits.map((digit) => String.fromCodePoint(zero + digit)).join('');
}

function changeFigure(
  text: string,
  random: Random,
  change: (figure: Figure) => number[] | undefined,
): Edit | undefined {
  for (const figure of random.sample(figuresIn(text), Infinity)) {
    const digits = change(figure);
    if (digits) return replaceAt(text, figure.start, figure.text, inScriptOf(figure.text, digits));
  }
  return undefined;
}

const otherDigit = (digit: number, lowest: number, random: Random): number =>
  random.pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((value) => value >= lowest && value !== digit));

export const changeDigit: SentenceEdit = (text, _, random) =>
  changeFigure(text, random, ({ digits }) => {
    const at = random.below(digits.length);
    return digits.with(at, otherDigit(digits[at]!, at === 0 ? 1 : 0, random));
  });

export const swapDigits: SentenceEdit = (text, _, random) =>
  changeFigure(text, random, ({ digits }) => {
    const places = digits.flatMap((digit, at) => {
      const next = digits[at + 1];
      return next === undefined || next === digit || (at === 0 && next === 0) ? [] : [at];
    });
    if (places.length === 0) return undefined;
    const at = random.pick(places);
    return digits.with(at, digits[at + 1]!).with(at + 1, digits[at]!);
  });

/** Adds a nought, or takes one away where the figure ends in one. */
export const shiftByTen: SentenceEdit = (text, _, random) =>
  changeFigure(text, random, ({ digits, alone }) => {
    if (!alone || digits[0] === 0) return undefined;
    const shorter = digits.length > 1 && digits.at(-1) === 0 && random.below(2) === 0;
    return shorter ? digits.slice(0, -1) : [...digits, 0];
  });

/** Puts another number of the same length in its place. */
export const replaceNumber: SentenceEdit = (text, _, random) =>
  changeFigure(text, random, ({ digits, alone }) => {
    if (!alone) return undefined;
    const others = digits.map((digit, at) => otherDigit(digit, at === 0 ? 1 : 0, random));
    return others;
  });

const NUMBER_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fifteen', 'twenty', 'thirty', 'forty', 'fifty'];

const likeCase = (model: string, word: string): string =>
  /^\p{Lu}/u.test(model) ? word[0]!.toUpperCase() + word.slice(1) : word;

/** English only: 'three days' to 'five days', but not 'two-thirds' or 'one'. */
export const replaceNumberWord: SentenceEdit = (text, _, random) =>
  replaceOne(text, new RegExp(`(?<![\\w-])(?:${NUMBER_WORDS.join('|')})(?![\\w-])`, 'gi'), random, ([word]) => {
    const small = NUMBER_WORDS.indexOf(word.toLowerCase()) < 11;
    return likeCase(word, random.pick(NUMBER_WORDS.filter((other, at) => other !== word.toLowerCase() && at < 11 === small)));
  });

// Dates and times, English only -----------------------------------------------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH = MONTHS.join('|');
const DAY_BEFORE = `(?<![\\w.,:–-])(\\d{1,2})(?=(?:st|nd|rd|th)? (?:of )?(?:${MONTH})\\b)`;
const DAY_AFTER = `(?<=\\b(?:${MONTH}) )(\\d{1,2})(?![\\d:–-])`;

export const changeDay: SentenceEdit = (text, _, random) =>
  replaceOne(text, new RegExp(`${DAY_BEFORE}|${DAY_AFTER}`, 'g'), random, ([day]) => {
    const others = Array.from({ length: 28 }, (_unused, index) => String(index + 1));
    return random.pick(others.filter((other) => other !== day && !new RegExp(`\\b${other}\\b`).test(text)));
  });

/** A month stands beside a figure or after a small word. April, May and June are also names. */
const BEFORE_MONTH = /(?:\d(?:st|nd|rd|th)?|\b(?:in|since|until|till|by|from|to|and|of|between|late|early|last|next|this|mid))[ -]$/i;

export const changeMonth: SentenceEdit = (text, _, random) =>
  replaceOne(text, new RegExp(`\\b(?:${MONTH})\\b(?! Day\\b)`, 'g'), random, (match) => {
    const after = text.slice(match.index! + match[0].length);
    if (!BEFORE_MONTH.test(text.slice(0, match.index)) && !/^,? \d/.test(after)) return undefined;
    return random.pick(MONTHS.filter((other) => other !== 'March' && other !== 'May' && !text.includes(other)));
  });

export const changeYear: SentenceEdit = (text, _, random) =>
  replaceOne(text, /(?<![\w.,£$€–-])(?:1[5-9]|20)\d\d(?![\w–-]|[.,]\d| (?:people|metres|kilometres|miles|feet|years))/g, random, ([year]) => {
    const shift = random.pick([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]);
    const other = String(Number(year) + shift);
    return text.includes(other) ? undefined : other;
  });

const CLOCK = /(?<![\d:.,])(\d{1,2})([:.])(\d{2})(?![\d:]|\.\d)(\s?(?:am|pm|a\.m\.|p\.m\.))?/gi;

const isClock = ([, hour, mark, minutes, half]: RegExpMatchArray): boolean =>
  Number(hour) < 24 && Number(minutes) < 60 && (mark === ':' || half !== undefined);

export const changeHour: SentenceEdit = (text, _, random) =>
  replaceOne(text, CLOCK, random, (match) => {
    if (!isClock(match)) return undefined;
    const [, hour, mark, minutes, half = ''] = match;
    const hours = Array.from({ length: 11 }, (_unused, index) => index + 1 + (Number(hour) > 12 ? 11 : 0));
    const other = String(random.pick(hours.filter((value) => value !== Number(hour)))).padStart(hour!.startsWith('0') ? 2 : 1, '0');
    return `${other}${mark}${minutes}${half}`;
  });

export const changeMinutes: SentenceEdit = (text, _, random) =>
  replaceOne(text, CLOCK, random, (match) => {
    if (!isClock(match)) return undefined;
    const [, hour, mark, minutes, half = ''] = match;
    return `${hour}${mark}${random.pick(['00', '15', '30', '45', '10', '50'].filter((value) => value !== minutes))}${half}`;
  });

// Addresses -------------------------------------------------------------------

const ADDRESSES = [
  'www.gov.uk/council-tax', 'https://www.gov.uk/benefit-cap', 'www.nhs.uk/conditions/flu', 'https://www.gov.uk/guidance/rates-2026',
  'www.example.org/help', 'https://forms.example.org/appeal', 'www.gov.uk/pip/how-to-claim', 'https://www.example.org/letters/4821',
];
const EMAILS = [
  'enquiries@example.org', 'housing.team@example.org', 'appeals2026@example.org', 'front.desk@clinic.example.org', 'help-line@example.org',
];

/** Puts an address in brackets before the full stop. The corpora hold almost none of their own. */
export function withAddress(text: string, address: string): string {
  const end = /[.!?…։।॥۔؟。！？]?["'”’»)\]]*$/u.exec(text)!.index;
  return `${text.slice(0, end)} (${address})${text.slice(end)}`;
}

export const pickAddress = (random: Random): string => random.pick(random.below(2) === 0 ? ADDRESSES : EMAILS);

/** Drops, doubles or swaps one character after the first part of the address. */
function misspell(address: string, random: Random): string {
  const places = Array.from(address.matchAll(/[a-z0-9](?=[a-z0-9])/g), (match) => match.index);
  const at = random.pick(places.filter((place) => place > 8 || address.includes('@')));
  const [first, second] = [address[at]!, address[at + 1]!];
  const changed = first === second ? first : random.pick([second, first + first + second, second + first]);
  return address.slice(0, at) + changed + address.slice(at + 2);
}

export const changeLink: SentenceEdit = (text, _, random) =>
  replaceOne(text, /(?<=\()(?:https?:\/\/|www\.)[^\s)]+(?=\))/g, random, ([address]) => misspell(address, random));

export const changeEmail: SentenceEdit = (text, _, random) =>
  replaceOne(text, /(?<=\()[^\s()@]+@[^\s)]+(?=\))/g, random, ([address]) => misspell(address, random));

/** An address can be misspelt where it has two letters or figures in a row after its first part. */
const canMisspell = (address: string): boolean =>
  Array.from(address.matchAll(/[a-z0-9](?=[a-z0-9])/g), (match) => match.index).some((place) => place > 8 || address.includes('@'));

/** The same for addresses that stand anywhere in the text, as in the letters, and not only in the brackets that the benchmark adds. */
export const changeAnyLink: SentenceEdit = (text, _, random) =>
  replaceOne(text, /(?:https?:\/\/|www\.)[^\s()<>]*[^\s()<>.,;:!?]/g, random, ([address]) => (canMisspell(address) ? misspell(address, random) : undefined));

export const changeAnyEmail: SentenceEdit = (text, _, random) =>
  replaceOne(text, /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, random, ([address]) => (canMisspell(address) ? misspell(address, random) : undefined));

// Negation --------------------------------------------------------------------

function applyCue(text: string, rules: CueRule[], random: Random): Edit | undefined {
  const matches = rules.flatMap(({ pattern, replacement }) =>
    [...text.matchAll(pattern)].map((match) => ({ match, to: replacement.replace('$1', match[1] ?? '') })),
  );
  if (matches.length === 0) return undefined;
  const { match, to } = random.pick(matches);
  const edit = replaceAt(text, match.index, match[0], to);
  if (!edit || !/^\p{Lu}/u.test(text)) return edit;
  // A sentence that lost its first word still opens with a capital.
  return { ...edit, text: edit.text.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()) };
}

/** Leaves questions alone, where taking out 'not' changes little. */
const isQuestion = (text: string): boolean => /[?؟？]/.test(text);

export const removeNegation: SentenceEdit = (text, lang, random) => {
  const cues = negationCues(lang);
  if (!cues || isQuestion(text)) return undefined;
  const edit = applyCue(text, cues.remove, random);
  return edit && !cues.leave.test(edit.text) ? edit : undefined;
};

export const addNegation: SentenceEdit = (text, lang, random) => {
  const cues = negationCues(lang);
  if (!cues || isQuestion(text) || cues.present.test(text)) return undefined;
  return applyCue(text, cues.add, random);
};

// Obligation, rewrites only ---------------------------------------------------

const weaken = (from: RegExp, to: string): SentenceEdit => (text, _, random) => replaceOne(text, from, random, ([word]) => likeCase(word, to));

export const mustToShould = weaken(/\bmust\b(?!['’])/g, 'should');
export const mustToMay = weaken(/\bmust\b(?! not\b|['’])/g, 'may');
export const willToMay = weaken(/\bwill\b(?! not\b|['’])(?= [a-z])/g, 'may');

// Units, limits, weekdays and exchanged values, planted since 0.2.0 ------------

/** Digits of any script as ASCII digits, so that '۵' and '5' compare. */
const ascii = (text: string): string => text.replace(/\p{Nd}/gu, (digit) => String(digitValue(digit)));

/** Whole numbers of a text without their thousand marks: '1,500' and '1 500' give '1500', and '2.5' gives '2' and '5'. */
export function numbersOf(text: string): string[] {
  return Array.from(ascii(text).matchAll(/\d+(?:[.,'’   ]\d{3}(?!\d))*/g), ([number]) => number.replace(/\D/g, ''));
}

/** True when the other version holds every number of `figure`. Without a partner nothing can be checked. */
function partnerHolds(partner: Partner | undefined, figure: string): boolean {
  if (partner === undefined) return false;
  const theirs = numbersOf(partner.text);
  const ours = numbersOf(figure);
  return ours.length > 0 && ours.every((number) => theirs.includes(number));
}

const FIGURE_BODY = String.raw`\p{Nd}+(?:[.,]\p{Nd}+)*`;
const FIGURE = String.raw`(?<![\p{L}\p{N}.,])` + FIGURE_BODY;

/**
 * Units of one kind, any of which may stand for another. British and
 * American spellings stay apart, and so do the singular and the plural.
 */
const UNIT_WORDS: string[][][] = [
  [['second', 'minute', 'hour', 'day', 'week', 'month', 'year']],
  [['millimetre', 'centimetre', 'metre', 'kilometre'], ['millimeter', 'centimeter', 'meter', 'kilometer']],
  [['milligram', 'gram', 'kilogram']],
  [['millilitre', 'litre'], ['milliliter', 'liter']],
  [['euro', 'dollar']],
];
/** 'm' is left out, because it also stands for a million. */
const UNIT_SIGNS: string[][] = [['mg', 'g', 'kg'], ['ml', 'l'], ['mm', 'cm', 'km'], ['°C', '°F']];
/** Signs before or after an amount. A sign joined to letters, as in 'US$' or 'R$', is left alone. */
const MONEY_SIGNS = ['£', '€', '$'];

const escapedText = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface UnitPlace {
  start: number;
  /** The unit as written, and what may replace it. */
  from: string;
  others: string[];
  figure: string;
}

function unitPlaces(text: string): UnitPlace[] {
  const places: UnitPlace[] = [];
  for (const group of UNIT_WORDS) {
    for (const spelling of group) {
      for (const plural of ['', 's']) {
        const words = spelling.map((word) => word + plural);
        const pattern = new RegExp(`(${FIGURE})([ -])(${words.join('|')})(?![\\p{L}-])`, 'giu');
        for (const match of text.matchAll(pattern)) {
          const [, figure = '', gap = '', unit = ''] = match;
          const index = words.indexOf(unit.toLowerCase());
          // '24 hours a day' and 'the 1990s' are not amounts that a unit could change.
          if (index < 0 || /^(?:1[5-9]|20)\d\d$/.test(figure)) continue;
          places.push({
            start: match.index + figure.length + gap.length, from: unit, figure,
            others: words.filter((_, at) => at !== index).map((word) => likeCase(unit, word)),
          });
        }
      }
    }
  }
  for (const signs of UNIT_SIGNS) {
    const pattern = new RegExp(`(${FIGURE})( ?)(${signs.map(escapedText).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    for (const match of text.matchAll(pattern)) {
      const [, figure = '', gap = '', unit = ''] = match;
      places.push({ start: match.index + figure.length + gap.length, from: unit, figure, others: signs.filter((sign) => sign !== unit) });
    }
  }
  const sign = `[${MONEY_SIGNS.map(escapedText).join('')}]`;
  for (const match of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(${sign}) ?(${FIGURE_BODY})`, 'gu'))) {
    const [, unit = '', figure = ''] = match;
    places.push({ start: match.index, from: unit, figure, others: MONEY_SIGNS.filter((other) => other !== unit) });
  }
  for (const match of text.matchAll(new RegExp(`(${FIGURE}) ?(${sign})(?![\\p{L}\\p{N}])`, 'gu'))) {
    const [whole, figure = '', unit = ''] = match;
    places.push({ start: match.index + whole.length - unit.length, from: unit, figure, others: MONEY_SIGNS.filter((other) => other !== unit) });
  }
  return places;
}

/** '5 mg' to '5 g', '£50' to '€50' or '28 days' to '28 weeks', where the other version has the same figure. */
export const changeUnit: SentenceEdit = (text, _, random, partner) => {
  for (const place of random.sample(unitPlaces(text), Infinity)) {
    if (!partnerHolds(partner, place.figure)) continue;
    const edit = replaceAt(text, place.start, place.from, random.pick(place.others));
    if (edit) return edit;
  }
  return undefined;
};

const MONTH_AHEAD = `(?:${MONTHS.join('|')})`;
/** A date or a time: '5 June', 'June 2026', '2026', '10:30' or '9 am'. */
const MOMENT = String.raw`\s+(?:the\s+)?(?:\p{Nd}{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH_AHEAD}|${MONTH_AHEAD}\s+\p{Nd}|(?:1[5-9]|20)\d\d(?![\p{Nd}:.,])|\p{Nd}{1,2}[:.]\p{Nd}{2}|\p{Nd}{1,2}\s?(?:am|pm|a\.m\.|p\.m\.))`;
const MOMENT_AHEAD = `(?=${MOMENT})`;
/** What a limit of an amount may stand before: a figure, perhaps with a sign or 'the' in between, that is not a date. */
const AMOUNT_AHEAD = String.raw`(?=\s+(?:the\s+|about\s+|around\s+|some\s+)?(?:[£€$]\s?)?\p{Nd})(?!` + MOMENT + ')';
/** 'Over 3 years' may mean 'during 3 years', which no limit turns round. */
const NOT_A_SPAN = String.raw`(?!\s+\p{Nd}+(?:[.,]\p{Nd}+)?\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|decades?|centuries)\b)`;

/** Each phrase with what turns it round. The longer phrase wins where two overlap. */
const LIMITS: [phrase: string, turned: string, ahead: string][] = [
  ['no more than', 'more than', AMOUNT_AHEAD], ['not more than', 'more than', AMOUNT_AHEAD],
  ['no less than', 'less than', AMOUNT_AHEAD], ['not less than', 'less than', AMOUNT_AHEAD], ['no fewer than', 'fewer than', AMOUNT_AHEAD],
  ['more than', 'less than', AMOUNT_AHEAD], ['less than', 'more than', AMOUNT_AHEAD], ['fewer than', 'more than', AMOUNT_AHEAD],
  ['at least', 'at most', AMOUNT_AHEAD], ['at most', 'at least', AMOUNT_AHEAD], ['up to', 'at least', AMOUNT_AHEAD], ['up to', 'from', MOMENT_AHEAD],
  ['a maximum of', 'a minimum of', AMOUNT_AHEAD], ['a minimum of', 'a maximum of', AMOUNT_AHEAD],
  ['over', 'under', AMOUNT_AHEAD + NOT_A_SPAN], ['under', 'over', AMOUNT_AHEAD], ['above', 'below', AMOUNT_AHEAD], ['below', 'above', AMOUNT_AHEAD],
  ['no later than', 'no earlier than', MOMENT_AHEAD], ['before', 'after', MOMENT_AHEAD], ['after', 'before', MOMENT_AHEAD],
  ['until', 'from', MOMENT_AHEAD], ['since', 'until', MOMENT_AHEAD],
];
/** Limits that follow the figure: '18 or over', '5 or more'. */
const LIMITS_AFTER: [phrase: string, turned: string][] = [
  ['or more', 'or less'], ['or less', 'or more'], ['or fewer', 'or more'], ['or over', 'or under'], ['or under', 'or over'], ['or above', 'or below'],
];

interface LimitPlace {
  start: number;
  from: string;
  to: string;
  /** The figure or the date that the limit applies to. */
  figure: string;
}

function limitPlaces(text: string): LimitPlace[] {
  const found: LimitPlace[] = [];
  for (const [phrase, turned, ahead] of LIMITS) {
    // 'No more than' is one limit, and its 'more than' is not another.
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}'’-])(?<!\\b(?:no|not) )${phrase.replaceAll(' ', '\\s+')}(?![\\p{L}\\p{N}'’-])${ahead}`, 'giu');
    for (const match of text.matchAll(pattern)) {
      const figure = /^\s+(?:the\s+|about\s+|around\s+|some\s+)?(?:[£€$]\s?)?(\p{Nd}+(?:[.,]\p{Nd}+)*)/u.exec(text.slice(match.index + match[0].length))
        ?? /^\s+(?:the\s+)?\D{0,20}?(\p{Nd}+)/u.exec(text.slice(match.index + match[0].length));
      found.push({ start: match.index, from: match[0], to: likeCase(match[0], turned), figure: figure?.[1] ?? '' });
    }
  }
  for (const [phrase, turned] of LIMITS_AFTER) {
    const pattern = new RegExp(`(${FIGURE})\\s+(?:[\\p{L}]+\\s+)?(${phrase.replace(' ', '\\s+')})(?![\\p{L}\\p{N}'’-])`, 'giu');
    for (const match of text.matchAll(pattern)) {
      const [whole, figure = '', said = ''] = match;
      found.push({ start: match.index + whole.length - said.length, from: said, to: turned, figure });
    }
  }
  // A shorter phrase inside a longer one, such as 'more than' in 'no more than', is the same limit.
  return found.filter((place) => !found.some((other) => other !== place && other.start <= place.start &&
    place.start + place.from.length <= other.start + other.from.length && other.from.length > place.from.length));
}

/** 'No more than 4' to 'more than 4', 'at least' to 'at most', 'before 5 June' to 'after 5 June'. English only. */
export const reverseLimit: SentenceEdit = (text, _, random, partner) => {
  for (const place of random.sample(limitPlaces(text), Infinity)) {
    if (place.figure === '' || !partnerHolds(partner, place.figure)) continue;
    const edit = replaceAt(text, place.start, place.from, place.to);
    if (edit) return edit;
  }
  return undefined;
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Days that are part of a name: 'Good Friday', 'the Sunday Times'. */
const NAMED_DAY = /(?:Good|Black|Ash|Holy|Maundy|Easter|Palm|Super|Cyber|Bloody|Shrove|Low|Whit|Man|Girl|Mothering|Remembrance|Giving)\s$/;
const NAMED_AFTER = /^s?\s(?:Times|Telegraph|Mirror|Express|Post|Herald|Independent|Mail|People|Sport|Night\sFootball|School|Service)\b/;

/** Alef with a hamza or a madda is often written plain. */
const folded = (text: string): string => text.toLowerCase().normalize('NFC').replace(/[إأآ]/gu, 'ا');

/**
 * The name of a weekday in a language, as the runtime knows it, cut to a
 * stem that survives declension: 'poniedział' also finds 'poniedziałku'.
 * The names do not come from the word lists of the engine.
 */
function weekdayStem(lang: LangCode, day: number): string | undefined {
  try {
    // 5 January 2026 was a Monday.
    const date = new Date(Date.UTC(2026, 0, 5 + day, 12));
    const name = folded(new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(date));
    return lang === 'en' ? name : name.slice(0, Math.max(4, Math.min(6, name.length - 2)));
  } catch {
    return undefined;
  }
}

/** Puts another day of the week in place of one, where the other version names the same day. English only. */
export const changeWeekday: SentenceEdit = (text, _, random, partner) => {
  if (partner === undefined) return undefined;
  const pattern = new RegExp(`(?<![\\p{L}-])(?:${WEEKDAYS.join('|')})(?=s?(?![\\p{L}-]))`, 'gu');
  return replaceOne(text, pattern, random, (match) => {
    const [before, after] = [text.slice(0, match.index), text.slice(match.index! + match[0].length)];
    if (NAMED_DAY.test(before) || NAMED_AFTER.test(after)) return undefined;
    const stem = weekdayStem(partner.lang, WEEKDAYS.indexOf(match[0]));
    if (stem === undefined || !folded(partner.text).includes(stem)) return undefined;
    return random.pick(WEEKDAYS.filter((other) => other !== match[0] && !text.includes(other)));
  });
};

/** What a figure counts, read from English words beside it. */
type Sort = 'amount' | 'share' | 'money' | 'other';

/** A figure that is part of a name or a code, as in 'COVID-19' or 'கோவிட்-19', in any script. */
const NAMED = /(?:\p{L}[-–‑]|[A-Za-z])$/u;

/**
 * The sort of a value as it stands in an English text: a share, a sum of
 * money or a plain amount. Days of a date, ordinals and the numbers of tables
 * or pages are 'other', since nobody would exchange them with an amount.
 */
function sortIn(english: string, value: string): Sort | undefined {
  const sorts = Array.from(english.matchAll(/(?<![\p{L}\p{N}.,])\p{Nd}+(?:[.,]\p{Nd}{3})*(?:\.\p{Nd}+)?/gu)).flatMap((match): Sort[] => {
    if (String(Number(numbersOf(match[0]).join(''))) !== value) return [];
    const [before, after] = [english.slice(Math.max(0, match.index - 24), match.index), english.slice(match.index + match[0].length, match.index + match[0].length + 24)];
    if (new RegExp(`(?:${MONTHS.join('|')})\\s*$`).test(before) || new RegExp(`^(?:st|nd|rd|th)?\\s*(?:of\\s+)?(?:${MONTHS.join('|')})`).test(after)) return ['other'];
    // A name or a code such as 'COVID-19', an ordinal, or a time such as '7 a.m.'.
    if (NAMED.test(before)) return ['other'];
    if (/^(?:st|nd|rd|th)\b|^[:.]\d|^\s*(?:am|pm|a\.m\.|p\.m\.|o['’]clock)(?![\p{L}])/iu.test(after) || /\b(?:tables?|figures?|figs?\.|box(?:es)?|chapters?|sections?|articles?|pages?|no\.|numbers?|steps?|parts?|minutes?|rounds?|games?|weeks?|codes?|rules?|items?|questions?|annex)\s*$/i.test(before)) return ['other'];
    // A list label such as '(4)', and one end of a range or a score such as '1-3%' or '5&4'.
    if ((/(?:^|\n)\s*\(?$/.test(before) && /^[.)]/.test(after)) || (/\($/.test(before) && /^\)/.test(after)) || /^\s?(?:[-–&/]|to\s)\s?\d/.test(after) || /\d\s?(?:[-–&/]|\sto)\s?$/.test(before)) return ['other'];
    if (/^\s?(?:%|per\s?cent|percent)/i.test(after)) return ['share'];
    if (/[£€$]\s?$/.test(before) || /^\s?(?:million|billion|bn|m)?\s?(?:pounds|euros|dollars|pence|p\b)/i.test(after)) return ['money'];
    return ['amount'];
  });
  return sorts.length === 1 ? sorts[0] : undefined;
}

/**
 * Two neighbouring sentences exchange a figure each: '5 beds ... 12 nurses'
 * becomes '12 beds ... 5 nurses'. Both are amounts, shares or sums of money
 * of the same sort, and each stands once in the two sentences. Where the
 * partners are two sentences, each has the value of its own sentence and not
 * the other; where it is one whole text, it has both. `lang` is the language
 * of the two sentences that are changed.
 */
export function exchangeValues(
  first: string,
  second: string,
  lang: LangCode,
  random: Random,
  partners: { first?: Partner; second?: Partner },
): [Edit, Edit] | undefined {
  const value = ({ digits }: Figure): string => String(Number(digits.join('')));
  const known = (partner: Partner | undefined): string[] => (partner ? numbersOf(partner.text).map((number) => String(Number(number))) : []);
  const [here, there] = [known(partners.first), known(partners.second)];
  const whole = partners.first === partners.second;
  const [ours, theirs] = [numbersOf(first).map((number) => String(Number(number))), numbersOf(second).map((number) => String(Number(number)))];
  // The sort is read in English: in the sentences themselves, or else in their partners.
  const englishOf = (own: string, partner: Partner | undefined): string => (lang === 'en' ? own : partner?.lang === 'en' ? partner.text : '');
  // A figure that ends or opens a range, such as '1-3', is left alone in the sentences themselves too.
  const free = (text: string): Figure[] =>
    figuresIn(text).filter(({ alone, start, text: figure }) =>
      alone && !NAMED.test(text.slice(0, start)) && !/\p{Nd}\s?[-–—‑/]\s?$/u.test(text.slice(0, start)) && !/^\s?[-–—‑/]\s?\p{Nd}/u.test(text.slice(start + figure.length)));
  for (const a of random.sample(free(first), Infinity)) {
    for (const b of random.sample(free(second), Infinity)) {
      const [x, y] = [value(a), value(b)];
      if (x === y || theirs.includes(x) || ours.includes(y) || ours.filter((one) => one === x).length > 1 || theirs.filter((one) => one === y).length > 1) continue;
      const sound = whole ? here.includes(x) && here.includes(y) : here.includes(x) && !here.includes(y) && there.includes(y) && !there.includes(x);
      if (!sound) continue;
      const [sortOfA, sortOfB] = [sortIn(englishOf(first, partners.first), x), sortIn(englishOf(second, partners.second), y)];
      if (sortOfA === undefined || sortOfA === 'other' || sortOfA !== sortOfB) continue;
      const one = replaceAt(first, a.start, a.text, inScriptOf(a.text, b.digits));
      const two = replaceAt(second, b.start, b.text, inScriptOf(b.text, a.digits));
      if (one && two) return [one, two];
    }
  }
  return undefined;
}
