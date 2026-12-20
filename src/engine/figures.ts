/** Reading one written number: marks, grouping, fractions and Roman numerals. */

export interface Figure {
  /** Every value that the writing allows, the likeliest first. */
  values: number[];
  /** The same characters read as separate numbers, as in '2,1968' or '38:17'. */
  split: number[];
}

/** Marks that divide thousands, besides the full stop and the comma. */
const THIN = "'\\u00A0\\u202F\\u2009";

/**
 * One number in digits. Space counts as a thousands mark only before exactly
 * three digits, and then both readings are kept.
 */
export const FIGURE = new RegExp(
  [
    '\\d{1,2}(?:,\\d{2})+,\\d{3}(?!\\d)(?:\\.\\d+)?',
    `\\d{1,3}(?:([.,${THIN} ])\\d{3})(?:\\1\\d{3})*(?!\\d)(?:[.,]\\d+(?!\\d|[.,]\\d))?`,
    '\\d+(?:[.,]\\d+)*',
  ].join('|'),
  'uy',
);

const FRACTIONS: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅕': 1 / 5 };

export function fractionValue(sign: string): number | undefined {
  return FRACTIONS[sign];
}

/** '1/2' or '3/4', with the 1 of '1 1/2' in front of it. Other figures around a slash are dates and scores. */
const SLASHED = /^(?:([1-9]\d?) )?([1-7])\/([2-8])(?![\d/]|[.,]\d)/;

export interface SlashedFraction {
  length: number;
  value: number;
  /** The same characters read as separate numbers. */
  split: number[];
}

export function slashedFraction(text: string): SlashedFraction | undefined {
  const match = SLASHED.exec(text);
  if (!match) return undefined;
  const [whole, part, parts] = [Number(match[1] ?? 0), Number(match[2]), Number(match[3])];
  if (part >= parts) return undefined;
  return { length: match[0].length, value: whole + part / parts, split: [...(whole > 0 ? [whole] : []), part, parts] };
}

export const FRACTION_SIGNS = Object.keys(FRACTIONS).join('');

/** Longest run of digits that a number can hold exactly. */
const EXACT_DIGITS = 15;

function toNumber(digits: string, decimals = ''): number {
  return Number(decimals === '' ? digits : `${digits}.${decimals}`);
}

/**
 * Reads a token matched by FIGURE. `decimal` is the decimal mark of the
 * language, or undefined when it is not known. `strict` drops the less likely
 * reading of '1.234' or '1,234', which is right for English.
 */
export function readFigure(token: string, decimal: '.' | ',' | undefined, strict: boolean): Figure {
  const spaced = /[\s]/.test(token) ? token.split(/\s+/).map((part) => toNumber(part.replace(/[.,'].*$/, ''))) : [];
  const compact = token.replace(new RegExp(`[${THIN}\\s]`, 'gu'), '');
  const marks = compact.replace(/\d/g, '');
  const parts = compact.split(/[.,]/);
  const all = parts.map((part) => toNumber(part));
  if (compact.length > EXACT_DIGITS && marks === '') {
    // An account number, compared in parts so that every digit counts.
    return { values: [], split: (compact.match(new RegExp(`\\d{1,${EXACT_DIGITS}}`, 'g')) ?? []).map((part) => toNumber(part)) };
  }
  if (marks === '') return { values: [toNumber(compact)], split: spaced };
  const last = parts[parts.length - 1] ?? '';
  const head = parts.slice(0, -1).join('');
  const groupsOfThree = parts.slice(1).every((part) => part.length === 3) && (parts[0] ?? '').length <= 3;

  if (marks.length === 1) {
    const asDecimal = toNumber(head, last);
    if (!groupsOfThree || head === '0') {
      // A comma before two or more digits is no decimal in English, so
      // '2,1968' is a date with a missing space.
      const commaInEnglish = marks === ',' && decimal === '.' && strict;
      return commaInEnglish ? { values: [asDecimal], split: all } : { values: [asDecimal], split: last.length > 2 ? all : [] };
    }
    const asThousands = toNumber(head + last);
    const thousandsFirst = decimal === undefined ? marks === ',' : marks !== decimal;
    const values = thousandsFirst ? [asThousands, asDecimal] : [asDecimal, asThousands];
    return { values: strict ? values.slice(0, 1) : values, split: [] };
  }

  const lastMark = marks[marks.length - 1];
  const others = marks.slice(0, -1);
  if (!others.includes(lastMark ?? '')) return { values: [toNumber(head, last)], split: [] };
  const uniform = new Set(marks).size === 1;
  if (uniform && groupsOfThree) return { values: [toNumber(compact.replace(/[.,]/g, ''))], split: [] };
  const indian = uniform && marks[0] === ',' && last.length === 3 && parts.slice(1, -1).every((part) => part.length === 2);
  if (indian) return { values: [toNumber(compact.replace(/,/g, ''))], split: [] };
  // Lists and version numbers: '1,2,3' or '3.5.2'.
  return { values: [], split: all };
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };

/** Value of a Roman numeral up to 399, or undefined. */
export function romanValue(text: string): number | undefined {
  if (!/^(?:C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/.test(text) || text === '') return undefined;
  let total = 0;
  for (let i = 0; i < text.length; i += 1) {
    const value = ROMAN[text[i] ?? ''] ?? 0;
    const next = ROMAN[text[i + 1] ?? ''] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
}

/** Plain decimal text without rounding noise: 2.8 million is '2800000'. */
export function figureText(value: number): string {
  return String(Number(value.toPrecision(12)));
}

/** Allows for the rounding of a product, but not for a reference number that is off by one. */
export function sameValue(a: number, b: number): boolean {
  return Math.abs(a - b) <= 8 * Number.EPSILON * Math.max(1, Math.abs(a));
}
