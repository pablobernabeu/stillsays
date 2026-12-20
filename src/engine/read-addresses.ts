/** Reads links, email addresses, telephone numbers, postcodes and reference numbers. */
import { atom } from './extractor.ts';
import type { Extractor } from './extractor.ts';

// Links ----------------------------------------------------------------------

const EMAIL = /[A-Za-z0-9._%+-]*[A-Za-z0-9]@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const ADDRESS = new RegExp(
  [
    // A damaged start such as 'htps://' or 'https:/' belongs to the address,
    // so that it counts as a change.
    '(?:(?<![A-Za-z])[a-z]{2,6}:\\/{1,2}(?=[A-Za-z0-9])|www\\.)[!#-;=?-~]+',
    // Without 'www', a full stop inside a word is only trusted as a web
    // address before a well-known ending or a path.
    '(?<![\\w@.-])(?:[A-Za-z0-9-]+\\.)+(?:com|org|net|gov|edu|int|info|eu|uk|io|ie|co|health|scot|wales|cymru)(?![\\w-]|\\.\\w)(?:\\/[!#-;=?-~]*)?',
    '(?<![\\w@.-])(?:[A-Za-z0-9-]{3,}\\.)+(?:fr|es|de|pt|pl|ro|ua|tr|pk|bd|ch|nl|se|dk|fi|gr|cz|hu|bg|ca|au|nz|jp|cn|br|mx|cl)(?![\\w-]|\\.\\w)(?:\\/[!#-;=?-~]*)?',
    '(?<![\\w@.-])(?:[A-Za-z0-9-]{2,}\\.)+[a-z]{2,6}\\/[!#-;=?-~]+',
  ].join('|'),
  'gi',
);

/** Cuts sentence punctuation that follows an address, but keeps balanced brackets. */
function trimAddress(address: string): string {
  let end = address.length;
  for (;;) {
    const last = address[end - 1] ?? '';
    const body = address.slice(0, end);
    const open = { ')': '(', ']': '[', '}': '{' }[last];
    const unbalanced = open !== undefined && body.split(last).length > body.split(open).length;
    if (/[.,;:!?'"*_~|>-]/.test(last) || unbalanced) end -= 1;
    else return body;
  }
}

function linkValue(address: string): string {
  const bare = address.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  const slash = bare.search(/[/?#]/);
  return slash < 0 ? bare.toLowerCase() : bare.slice(0, slash).toLowerCase() + bare.slice(slash);
}

export function readLinks(x: Extractor): void {
  for (const match of x.text.matchAll(EMAIL)) {
    const address = trimAddress(match[0]);
    x.add('email', match.index, match.index + address.length, address.toLowerCase(), []);
  }
  for (const match of x.text.matchAll(ADDRESS)) {
    const address = trimAddress(match[0]);
    const end = match.index + address.length;
    if (address.includes('.') && x.free(match.index, end)) x.add('link', match.index, end, linkValue(address), []);
  }
}

// Telephone numbers ----------------------------------------------------------

const PHONE = new RegExp(
  [
    '(?:\\+|00)\\d{1,3}(?:[ \\u00A0.\\-]?(?:\\(\\d+\\)|\\d+)){1,6}',
    '\\(?0\\d{2,}\\)?(?:[ \\u00A0.\\-]?(?:\\(\\d+\\)|\\d+)){0,6}',
    '0\\d(?:[ \\u00A0.\\-]?\\d{2}){4}',
    '0\\d(?:[ \\u00A0.\\-]?\\d{3,4}){2}',
    '(?:1[ \\-])?(?:\\(\\d{3}\\)\\s?|\\d{3}[ .\\-])\\d{3}[ .\\-]\\d{4}',
  ]
    .map((form) => `(?<![\\p{L}\\p{N}+.,:/-])(?:${form})(?![\\p{L}\\p{N}]|[.,:/-]\\d)`)
    .join('|'),
  'gu',
);

export function readPhones(x: Extractor): void {
  for (const match of x.text.matchAll(PHONE)) {
    const digits = match[0].replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) continue;
    const end = match.index + match[0].length;
    if (!x.free(match.index, end)) continue;
    x.add('phone', match.index, end, (match[0].startsWith('+') ? '+' : '') + digits, [
      atom('figure', [Number(digits)], { split: (match[0].match(/\d+/g) ?? []).map(Number) }),
    ]);
  }
}

/** Digits of a telephone number without the sign for the country, the 0 that leads at home, or a '(0)'. */
function coreOf(written: string): { digits: string; abroad: boolean } {
  const abroad = /^\s*(?:\+|00)/.test(written);
  return { digits: (abroad ? written.replace(/\(0\)/, '') : written).replace(/\D/g, '').replace(/^0+/, ''), abroad };
}

/** The longest code of a country, as in +353. */
const COUNTRY = 3;

/** True when both reach the same telephone: '+44 20 7946 0958' and '020 7946 0958'. */
export function samePhone(a: string, b: string): boolean {
  const [x, y] = [coreOf(a), coreOf(b)];
  if (x.digits === y.digits) return true;
  if (x.abroad === y.abroad) return false;
  const [long, short] = x.abroad ? [x.digits, y.digits] : [y.digits, x.digits];
  return short.length >= 8 && long.length - short.length <= COUNTRY && long.endsWith(short);
}

// Postcodes and references ------------------------------------------------------

/** A British postcode, or the number of National Insurance, where every letter counts. */
const FIXED_FORM = /(?<![\p{L}\p{N}])(?:[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|[A-Z]{2} ?\d{2} ?\d{2} ?\d{2} ?[A-D])(?![\p{L}\p{N}])/gu;

/** Capitals and digits that make up one sign: 'SA100', '12A', 'HB/7731/K', 'H1N1'. */
const REFERENCE =
  /(?<![\p{L}\p{N}.,:/'£$€]|[\p{L}\p{N}]-)(?=[A-Za-z0-9/-]*\d)(?=[A-Za-z0-9/-]*[A-Za-z])(?:[A-Z]{1,5}|\d+|\d+[a-df](?![A-Za-z]))(?:[/-]?(?:[A-Z]{1,5}|\d+))*(?![\p{L}\p{M}\p{N}]|[.,:]\d)/gu;

/** '5M', '10K', '2ND' and '3RD' are amounts and ordinals. */
const AMOUNT = /^\d+(?:K|M|BN|MN|TN|ST|ND|RD|TH|MG|KG|G|ML|L|MM|CM|KM|AM|PM|H|P)$/;

/** '1a' is 'first' in these languages, and a house number elsewhere. */
const ORDINAL_A = new Set(['es', 'pt', 'it', 'ca', 'gl']);

/** Long numbers that begin with 0, where a lost 0 leads to another file. */
const ZERO_LED = /(?<![\p{L}\p{N}.,:/£$€-]|\d\s)0+[1-9]\d*(?<=\d{3})(?![\p{L}\p{N}]|[.,:/-]\d)/gu;

const numbersIn = (text: string): number[] => (text.match(/\d{1,15}/g) ?? []).map(Number);

export function readReferences(x: Extractor): void {
  const add = (written: string, start: number): void => {
    const end = start + written.length;
    if (!x.free(start, end)) return;
    const numbers = numbersIn(written);
    const values = numbers.length === 1 ? [...numbers, ...shortYear(written)] : [];
    x.add('number', start, end, written.toUpperCase(), [
      atom('figure', values, { split: numbers.length === 1 ? [] : numbers, code: written.toUpperCase().replace(/[\s/-]/g, '') }),
    ]);
  };
  for (const match of x.text.matchAll(FIXED_FORM)) add(match[0], match.index);
  for (const match of x.text.matchAll(REFERENCE)) {
    // '12-week' begins with a plain number and 'COVID' without one is a word.
    if (/\d/.test(match[0]) && /[A-Za-z]/.test(match[0]) && !AMOUNT.test(match[0]) && !(/^\d+a$/.test(match[0]) && ORDINAL_A.has(x.lang))) add(match[0], match.index);
  }
  for (const match of x.text.matchAll(ZERO_LED)) add(match[0], match.index);
}

/** 'SS19' and 'FY25' shorten a year. */
export function shortYear(code: string): number[] {
  const digits = /^[A-Za-z]+(\d{2})$/.exec(code)?.[1];
  return digits === undefined ? [] : [2000 + Number(digits)];
}

/** 'Q1' is 'T1' in several languages, for a quarter of a year. */
const QUARTER = /^[QT]([1-4])$/;

/** Whether two references are the same, differ, or may differ only because an acronym was translated. */
export function compareCodes(a: string, b: string, rewrite: boolean): 'same' | 'doubt' | 'different' {
  if (a === b || (QUARTER.test(a) && QUARTER.test(b) && a.slice(1) === b.slice(1))) return 'same';
  if (rewrite) return 'different';
  // 'EU27' becomes 'UE27' and 'HIV1' becomes 'VIH1', but a long number has no acronym before it.
  const [x, y] = [a, b].map((code) => /^([A-Z]{2,10})(\d{1,2})$/.exec(code));
  return x && y && x[2] === y[2] ? 'doubt' : 'different';
}
